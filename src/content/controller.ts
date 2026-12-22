import { escapeHtml, hasLetters, parseMarkup } from '@/translation/markup';
import type { TranslateItem, TranslateItemResult, TranslateResponse } from '@/utils/messages';
import { getSettings, settingsItem, type Settings } from '@/utils/settings';
import type { TelegramAdapter } from './adapters/types';
import { OWN_UI_SELECTOR } from './adapters/classify';
import { coarsen, planTranslation, serializeText, type ApplyPlan, type SerializedText } from './dom-text';
import { createToggle, updateToggle, type ShowMode } from './toggle';

/** One translated text node: its original and translated value. */
interface TextEntry {
  node: Text;
  original: string;
  translated: string;
}

interface MessageState {
  status: 'pending' | 'translated' | 'skipped' | 'error';
  /** Markup when the text was read; used to notice changes. */
  snapshot: string;
  showing: ShowMode;
  entries: TextEntry[];
  /**
   * All text nodes of the message text at the time it was translated, also the
   * ones without letters that were not changed. A text node that is not in
   * this set means Telegram changed the message.
   */
  knownNodes: Set<Text>;
  toggle?: HTMLElement;
  /** For names and descriptions: the tooltip we set (shows the original text). */
  tooltip?: string;
}

const BATCH_SIZE = 15;
const FLUSH_DELAY_MS = 120;
const ERROR_RETRY_MS = 30_000;
/** If a message is re-translated more often than this within the window, something keeps changing it: stop. */
const MAX_RETRANSLATIONS = 4;
const RETRANSLATION_WINDOW_MS = 15_000;

/**
 * Finds message texts on the page, translates the visible ones and keeps
 * them translated when Telegram changes the page.
 */
export class TranslationController {
  private readonly states = new WeakMap<Element, MessageState>();
  /** Elements that currently have a state (to reset everything on settings changes). */
  private readonly active = new Set<Element>();
  private readonly observed = new WeakSet<Element>();
  /** All message texts found so far, so that a settings change can re-check every one of them. */
  private readonly known = new Set<Element>();
  /** Names and descriptions (no toggle icon, the original is shown as a tooltip). */
  private readonly labels = new WeakSet<Element>();
  /** Chat names that stay original; the translation is their tooltip. */
  private readonly tooltipOnly = new WeakSet<Element>();
  /** Start times of recent re-translations per message (protection against endless loops). */
  private readonly retranslations = new WeakMap<Element, number[]>();
  private readonly queue = new Set<Element>();
  private flushTimer: ReturnType<typeof setTimeout> | undefined;
  private inFlight = false;
  private settings: Settings | undefined;
  private unwatchSettings?: () => void;

  private readonly intersection = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) this.enqueue(entry.target);
      }
    },
    { rootMargin: '300px 0px' },
  );

  private readonly mutations = new MutationObserver((records) => this.onMutations(records));

  /** Toggle icons per bubble, so they can follow the text when media above it loads. */
  private readonly toggles = new Map<Element, { text: Element; toggle: HTMLElement }>();
  private readonly resizes = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const placed = this.toggles.get(entry.target);
      if (placed) positionToggle(entry.target, placed.text, placed.toggle);
    }
  });

  constructor(private readonly adapter: TelegramAdapter) {}

  async start(): Promise<void> {
    this.settings = await getSettings();
    this.unwatchSettings = settingsItem.watch(async () => {
      this.settings = await getSettings();
      this.resetAll();
    });
    this.scan(document.body);
    this.mutations.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /** Stops watching the page and the settings (the translations stay as they are). */
  stop(): void {
    this.unwatchSettings?.();
    this.mutations.disconnect();
    this.intersection.disconnect();
    this.resizes.disconnect();
    clearTimeout(this.flushTimer);
    this.queue.clear();
  }

  private isActiveForCurrentChat(): boolean {
    if (!this.settings?.enabled || !this.settings.consent) return false;
    const chatId = this.adapter.getCurrentChatId();
    return !chatId || !this.settings.disabledChats.includes(chatId);
  }

  // ---- Finding messages -------------------------------------------------

  private scan(node: Element): void {
    for (const textElement of this.adapter.findMessageTexts(node)) {
      if (this.observed.has(textElement)) continue;
      if (this.adapter.isOwnMessage(textElement)) continue;
      this.observed.add(textElement);
      this.known.add(textElement);
      this.intersection.observe(textElement);
    }
    const tooltipTexts = this.adapter.findTooltipTexts?.(node) ?? [];
    for (const label of [...(this.adapter.findLabelTexts?.(node) ?? []), ...tooltipTexts]) {
      if (this.observed.has(label) || label.closest(OWN_UI_SELECTOR)) continue;
      this.labels.add(label);
      if (tooltipTexts.includes(label)) this.tooltipOnly.add(label);
      this.observed.add(label);
      this.known.add(label);
      this.intersection.observe(label);
    }
  }

  private onMutations(records: MutationRecord[]): void {
    const changedTexts = new Set<Element>();
    for (const record of records) {
      const target = record.target instanceof Element ? record.target : record.target.parentElement;
      if (!target || target.closest(OWN_UI_SELECTOR)) continue;
      if (record.type === 'childList') {
        for (const added of Array.from(record.addedNodes)) {
          if (added instanceof Element && !added.matches(OWN_UI_SELECTOR)) this.scan(added);
        }
      }
      const owner = this.findOwningText(target);
      if (owner) changedTexts.add(owner);
    }
    for (const textElement of changedTexts) this.checkStillValid(textElement);
  }

  /** The message text element that contains `element`, if it has a state. */
  private findOwningText(element: Element): Element | null {
    let current: Element | null = element;
    for (let depth = 0; current && depth < 12; depth++) {
      if (this.states.has(current)) return current;
      current = current.parentElement;
    }
    return null;
  }

  /** If Telegram changed a message (edit, re-render), translate it again. */
  private checkStillValid(textElement: Element): void {
    const state = this.states.get(textElement);
    if (!state || state.status === 'pending') return;
    if (state.status === 'translated') {
      const current = serializeText(textElement, this.adapter.classify).textNodes;
      const intact =
        state.entries.every(
          (entry) =>
            textElement.contains(entry.node) &&
            entry.node.data === (state.showing === 'translated' ? entry.translated : entry.original),
        ) && current.every((node) => state.knownNodes.has(node));
      if (intact) return;
    } else if (serializeText(textElement, this.adapter.classify).markup === state.snapshot) {
      return;
    }
    this.reset(textElement);
    if (!this.allowRetranslation(textElement)) {
      // Something keeps changing this message. Leave the original and do not try again for this version.
      console.warn('[One-Way Translate for Telegram] a message keeps changing, translation stopped for it');
      const snapshot = serializeText(textElement, this.adapter.classify).markup;
      this.setState(textElement, { status: 'skipped', snapshot, showing: 'original', entries: [], knownNodes: new Set() });
      return;
    }
    this.revisit(textElement);
  }

  /** Counts re-translations; false if there were too many in a short time. */
  private allowRetranslation(textElement: Element): boolean {
    const now = Date.now();
    const recent = (this.retranslations.get(textElement) ?? []).filter((time) => now - time < RETRANSLATION_WINDOW_MS);
    recent.push(now);
    this.retranslations.set(textElement, recent);
    return recent.length <= MAX_RETRANSLATIONS;
  }

  private revisit(textElement: Element): void {
    if (!textElement.isConnected) return;
    // Observing again makes the IntersectionObserver report the current visibility.
    this.intersection.unobserve(textElement);
    this.intersection.observe(textElement);
  }

  // ---- Queue ------------------------------------------------------------

  private enqueue(textElement: Element): void {
    if (this.states.has(textElement) || !this.isActiveForCurrentChat()) return;
    this.queue.add(textElement);
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.flushTimer !== undefined || this.inFlight) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = undefined;
      void this.flush();
    }, FLUSH_DELAY_MS);
  }

  private async flush(): Promise<void> {
    if (this.inFlight) return;
    const batch: Array<{ element: Element; serialized: SerializedText }> = [];
    for (const element of this.queue) {
      this.queue.delete(element);
      if (!element.isConnected || this.states.has(element)) continue;
      const serialized = serializeText(element, this.adapter.classify);
      const hasText = serialized.textNodes.some((node) => hasLetters(node.data));
      this.setState(element, {
        status: hasText ? 'pending' : 'skipped',
        snapshot: serialized.markup,
        showing: 'original',
        entries: [],
        knownNodes: new Set(serialized.textNodes),
      });
      if (hasText) batch.push({ element, serialized });
      if (batch.length >= BATCH_SIZE) break;
    }
    if (batch.length === 0) return;

    this.inFlight = true;
    try {
      const results = await this.requestTranslations(batch.map(({ serialized }) => ({ markup: serialized.markup })));
      for (let i = 0; i < batch.length; i++) {
        await this.handleResult(batch[i]!.element, batch[i]!.serialized, results[i]);
      }
    } catch (error) {
      console.warn('[One-Way Translate for Telegram] translation request failed', error);
      for (const { element } of batch) this.markError(element);
    } finally {
      this.inFlight = false;
      if (this.queue.size > 0) this.scheduleFlush();
    }
  }

  private async requestTranslations(items: TranslateItem[]): Promise<TranslateItemResult[]> {
    const response = (await sendWithRetry({ type: 'translate', items })) as TranslateResponse | undefined;
    if (!response?.results || response.results.length !== items.length) {
      throw new Error('Invalid response from background script');
    }
    return response.results;
  }

  // ---- Applying translations ---------------------------------------------

  private async handleResult(
    element: Element,
    serialized: SerializedText,
    result: TranslateItemResult | undefined,
  ): Promise<void> {
    const state = this.states.get(element);
    if (!state || state.status !== 'pending') return;

    // The message changed while we were waiting: start over.
    if (!element.isConnected || serializeText(element, this.adapter.classify).markup !== serialized.markup) {
      this.reset(element);
      this.revisit(element);
      return;
    }

    if (!result || result.status === 'error') {
      if (result) console.warn('[One-Way Translate for Telegram]', result.message);
      this.markError(element);
      return;
    }
    if (result.status === 'skipped') {
      state.status = 'skipped';
      element.setAttribute('data-tgot-state', 'skipped');
      return;
    }

    const parsed = parseMarkup(result.markup);
    const plan = parsed ? planTranslation(serialized, parsed) : null;
    if (plan) {
      this.applyPlan(element, state, plan);
      return;
    }
    // The service changed the structure: try a simpler version of the text.
    await this.translateCoarse(element, state, serialized);
  }

  /**
   * Second try: send the text without bold/italic markup, so the service has
   * fewer tags to keep in order. Falls back to translating each part alone.
   */
  private async translateCoarse(element: Element, state: MessageState, serialized: SerializedText): Promise<void> {
    try {
      const coarse = serializeText(element, coarsen(this.adapter.classify));
      if (coarse.markup !== serialized.markup) {
        const [result] = await this.requestTranslations([{ markup: coarse.markup }]);
        if (this.states.get(element) !== state || !element.isConnected) return;
        if (result?.status === 'skipped') {
          state.status = 'skipped';
          element.setAttribute('data-tgot-state', 'skipped');
          return;
        }
        if (result?.status === 'translated') {
          const parsed = parseMarkup(result.markup);
          const plan = parsed ? planTranslation(coarse, parsed) : null;
          if (plan) {
            this.applyPlan(element, state, plan);
            return;
          }
        }
      }
    } catch (error) {
      console.warn('[One-Way Translate for Telegram] simplified translation failed', error);
    }
    console.info('[One-Way Translate for Telegram] translated structure differs, translating the parts one by one');
    await this.translateNodesSeparately(element, state, serialized);
  }

  private async translateNodesSeparately(element: Element, state: MessageState, serialized: SerializedText) {
    const nodes = serialized.textNodes.filter((node) => hasLetters(node.data));
    try {
      const results = await this.requestTranslations(nodes.map((node) => ({ markup: escapeHtml(node.data) })));
      const plan: ApplyPlan = { values: new Map(), inserts: [] };
      results.forEach((result, index) => {
        if (result.status !== 'translated') return;
        const parsed = parseMarkup(result.markup);
        const text = parsed?.every((part) => typeof part === 'string') ? parsed.join('') : null;
        const node = nodes[index]!;
        if (text) plan.values.set(node, keepSpaces(node.data, text));
      });
      if (!element.isConnected || state !== this.states.get(element)) return;
      if (plan.values.size === 0) {
        state.status = 'skipped';
        return;
      }
      this.applyPlan(element, state, plan);
    } catch (error) {
      console.warn('[One-Way Translate for Telegram] fallback translation failed', error);
      this.markError(element);
    }
  }

  private applyPlan(element: Element, state: MessageState, plan: ApplyPlan): void {
    const originalText = element.textContent?.trim() ?? '';
    const entries: TextEntry[] = [];
    for (const [node, translated] of plan.values) {
      entries.push({ node, original: node.data, translated });
    }
    for (const insert of plan.inserts) {
      const node = document.createTextNode('');
      insert.parent.insertBefore(node, insert.before);
      entries.push({ node, original: '', translated: insert.text });
      state.knownNodes.add(node);
    }
    state.entries = entries;
    state.status = 'translated';
    this.show(element, state, 'translated');

    if (this.tooltipOnly.has(element)) {
      // Chat names: keep the original, the translation appears as a tooltip.
      const translatedText = element.textContent?.trim() ?? '';
      this.show(element, state, 'original');
      if (translatedText && translatedText !== originalText && !(element as HTMLElement).title) {
        (element as HTMLElement).title = translatedText;
        state.tooltip = translatedText;
      }
      return;
    }
    if (this.labels.has(element)) {
      // Names and descriptions: the original text appears when the mouse rests on them.
      if (originalText && !(element as HTMLElement).title) {
        (element as HTMLElement).title = originalText;
        state.tooltip = originalText;
      }
      return;
    }
    const host = this.adapter.getToggleHost(element);
    if (host) {
      const toggle = createToggle(() => {
        this.show(element, state, state.showing === 'translated' ? 'original' : 'translated');
      });
      host.appendChild(toggle);
      state.toggle = toggle;
      positionToggle(host, element, toggle);
      this.toggles.set(host, { text: element, toggle });
      this.resizes.observe(host);
      updateToggle(toggle, state.showing);
    }
  }

  private show(element: Element, state: MessageState, mode: ShowMode): void {
    state.showing = mode;
    for (const entry of state.entries) {
      const value = mode === 'translated' ? entry.translated : entry.original;
      if (entry.node.data !== value) entry.node.data = value;
    }
    element.setAttribute('data-tgot-state', mode);
    if (state.toggle) updateToggle(state.toggle, mode);
  }

  private markError(element: Element): void {
    const state = this.states.get(element);
    if (!state) return;
    state.status = 'error';
    setTimeout(() => {
      if (this.states.get(element) === state) {
        this.reset(element);
        this.revisit(element);
      }
    }, ERROR_RETRY_MS);
  }

  // ---- Reset ----------------------------------------------------------------

  private setState(element: Element, state: MessageState): void {
    this.states.set(element, state);
    this.active.add(element);
  }

  /** Restores the original text and forgets the state of one message. */
  private reset(element: Element): void {
    const state = this.states.get(element);
    if (state) {
      for (const entry of state.entries) {
        // Only restore nodes that still show our translation.
        if (entry.node.isConnected && entry.node.data === entry.translated) entry.node.data = entry.original;
      }
      if (state.toggle) {
        state.toggle.remove();
        for (const [host, placed] of this.toggles) {
          if (placed.toggle === state.toggle) {
            this.toggles.delete(host);
            this.resizes.unobserve(host);
          }
        }
      }
    }
    if (state?.tooltip !== undefined && (element as HTMLElement).title === state.tooltip) {
      element.removeAttribute('title');
    }
    this.states.delete(element);
    this.active.delete(element);
    element.removeAttribute('data-tgot-state');
  }

  /** Called when settings change: undo everything and translate again. */
  private resetAll(): void {
    this.queue.clear();
    for (const element of Array.from(this.known)) {
      if (!element.isConnected) {
        // Telegram removed the message from the page.
        this.reset(element);
        this.known.delete(element);
        continue;
      }
      this.reset(element);
      this.revisit(element);
    }
  }
}

/** Places the toggle at the height of the first line of the message text (below photos/videos). */
function positionToggle(host: Element, text: Element, toggle: HTMLElement): void {
  if (!toggle.isConnected || !text.isConnected) return;
  // The toggle is positioned relative to its nearest positioned ancestor.
  const reference = toggle.offsetParent ?? host;
  const offset = text.getBoundingClientRect().top - reference.getBoundingClientRect().top;
  toggle.style.top = `${Math.max(0, Math.round(offset))}px`;
}

/**
 * Sends a message to the background script. Right after the browser starts
 * or the extension is reloaded, the background script may not be ready yet
 * ("Receiving end does not exist"), so try a few times.
 */
async function sendWithRetry(message: unknown, attempts = 4): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await browser.runtime.sendMessage(message);
    } catch (error) {
      const notReady = /receiving end does not exist|could not establish connection/i.test(String(error));
      if (!notReady || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
    }
  }
}

function keepSpaces(original: string, translated: string): string {
  const leading = /^\s*/.exec(original)?.[0] ?? '';
  const trailing = /\s*$/.exec(original)?.[0] ?? '';
  return leading + translated.trim() + trailing;
}
