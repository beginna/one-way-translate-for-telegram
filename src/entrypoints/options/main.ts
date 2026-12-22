import { isSameLanguage, languageFromBrowser, normalizeLanguage } from '@/utils/languages';
import { TARGET_LANGUAGES, languageName } from '@/utils/language-list';
import type { ChatInfoResponse, ContentMessage } from '@/utils/messages';
import { getSettings, settingsItem, type ProviderId, type Settings } from '@/utils/settings';

/**
 * Providers that can be used in this browser. The browser's own translator
 * (Translator API) exists in Chrome-based browsers, not in Firefox.
 */
const AVAILABLE_PROVIDERS: ReadonlySet<ProviderId> = new Set<ProviderId>([
  'google',
  ...('Translator' in globalThis && 'LanguageDetector' in globalThis ? (['browser'] as const) : []),
]);
const PROVIDER_NAMES: Record<ProviderId, string> = {
  google: 'Google Translate',
  browser: 'Browser',
};

const t = (key: string, substitutions?: string[]) => browser.i18n.getMessage(key as never, substitutions);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const uiLanguage = browser.i18n.getUILanguage();

// Fill all elements that carry a data-i18n attribute with the translated
// text from _locales/<language>/messages.json (English or German).
for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
  const text = t(element.dataset.i18n!);
  if (text) element.textContent = text;
}
document.documentElement.lang = uiLanguage;
document.title = t('extName');
$('version').textContent = t('popupVersion', [browser.runtime.getManifest().version]);
$<HTMLInputElement>('never-filter').placeholder = t('optNeverFilter');

let settings = await getSettings();

/** Saves a change. The Telegram tabs pick it up immediately. */
async function update(change: Partial<Settings>): Promise<void> {
  settings = { ...(await getSettings()), ...change };
  await settingsItem.setValue(settings);
}

const languageNames = new Map<string, string>(
  TARGET_LANGUAGES.map((code) => [code, languageName(code, uiLanguage)] as const),
);
const sortedLanguages = [...TARGET_LANGUAGES].sort((a, b) =>
  languageNames.get(a)!.localeCompare(languageNames.get(b)!, uiLanguage),
);

// ---- Agreement to send text to the translation service ----
const consentAgree = $<HTMLButtonElement>('consent-agree');
const consentWithdraw = $<HTMLButtonElement>('consent-withdraw');
function renderConsent() {
  consentAgree.hidden = settings.consent;
  consentWithdraw.hidden = !settings.consent;
  $('consent-status').textContent = t(settings.consent ? 'optConsentGiven' : 'optConsentMissing');
  $('consent-card').classList.toggle('pending', !settings.consent);
}
consentAgree.addEventListener('click', () => void update({ consent: true }).then(renderConsent));
consentWithdraw.addEventListener('click', () => void update({ consent: false }).then(renderConsent));
renderConsent();

// ---- On / off ----
const enabledInput = $<HTMLInputElement>('enabled');
enabledInput.checked = settings.enabled;
enabledInput.addEventListener('change', () => void update({ enabled: enabledInput.checked }));

// ---- Target language ----
const targetSelect = $<HTMLSelectElement>('target-language');
function addOption(value: string, label: string) {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  targetSelect.appendChild(option);
}
addOption('', t('optBrowserLanguage', [languageName(languageFromBrowser(uiLanguage), uiLanguage)]));
for (const code of sortedLanguages) addOption(code, languageNames.get(code)!);
targetSelect.value = settings.targetLanguage;
targetSelect.addEventListener('change', () => void update({ targetLanguage: targetSelect.value }));

// ---- Current chat ----
const chatInput = $<HTMLInputElement>('chat-enabled');
const chatName = $('chat-name');
let currentChatId: string | null = null;

async function refreshChat(): Promise<void> {
  let info: ChatInfoResponse | null = null;
  try {
    const tabs = await browser.tabs.query({ url: 'https://web.telegram.org/*' });
    tabs.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0));
    const tab = tabs[0];
    if (tab?.id !== undefined) {
      const message: ContentMessage = { type: 'get-chat' };
      info = (await browser.tabs.sendMessage(tab.id, message)) as ChatInfoResponse | null;
    }
  } catch {
    info = null; // no Telegram tab, or the page has not loaded the extension yet
  }
  currentChatId = info?.chatId ?? null;
  const current = await getSettings();
  chatInput.disabled = !currentChatId;
  chatInput.checked = currentChatId ? !current.disabledChats.includes(currentChatId) : false;
  chatName.textContent = currentChatId
    ? t('optChatCurrent', [info?.chatName || currentChatId])
    : t('optChatNone');
}
chatInput.addEventListener('change', async () => {
  if (!currentChatId) return;
  const others = (await getSettings()).disabledChats.filter((id) => id !== currentChatId);
  await update({ disabledChats: chatInput.checked ? others : [...others, currentChatId] });
});
void refreshChat();
window.addEventListener('focus', () => void refreshChat());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refreshChat();
});

// ---- Never translate ----
const neverChips = $('never-chips');
const neverList = $('never-list');
const neverFilter = $<HTMLInputElement>('never-filter');

function renderNever(): void {
  neverChips.replaceChildren();
  for (const code of settings.neverTranslate) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = `${languageName(code, uiLanguage)} ✕`;
    chip.title = t('optNeverRemove');
    chip.addEventListener('click', () => {
      void update({ neverTranslate: settings.neverTranslate.filter((entry) => !isSameLanguage(entry, code)) }).then(renderNever);
    });
    neverChips.appendChild(chip);
  }

  const filter = neverFilter.value.trim().toLowerCase();
  neverList.replaceChildren();
  for (const code of sortedLanguages) {
    const name = languageNames.get(code)!;
    if (filter && !name.toLowerCase().includes(filter) && !code.toLowerCase().includes(filter)) continue;
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = settings.neverTranslate.some((entry) => isSameLanguage(entry, code));
    box.addEventListener('change', () => {
      const rest = settings.neverTranslate.filter((entry) => !isSameLanguage(entry, code));
      void update({ neverTranslate: box.checked ? [...rest, normalizeLanguage(code)] : rest }).then(renderNever);
    });
    label.append(box, name);
    neverList.appendChild(label);
  }
}
neverFilter.addEventListener('input', renderNever);
renderNever();

// ---- Provider order ----
const providersList = $('providers');

function renderProviders(): void {
  providersList.replaceChildren();
  settings.providers.forEach((provider, index) => {
    const implemented = AVAILABLE_PROVIDERS.has(provider.id);
    const item = document.createElement('li');
    if (!implemented) item.classList.add('soon');

    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = provider.enabled && implemented;
    box.disabled = !implemented;
    box.addEventListener('change', () => {
      const providers = settings.providers.map((p) => (p.id === provider.id ? { ...p, enabled: box.checked } : p));
      void update({ providers }).then(renderProviders);
    });

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = PROVIDER_NAMES[provider.id];
    if (!implemented) {
      const note = document.createElement('small');
      note.textContent = t('optProviderUnavailable');
      name.appendChild(note);
    }

    const move = (delta: number) => {
      const providers = [...settings.providers];
      const [moved] = providers.splice(index, 1);
      providers.splice(index + delta, 0, moved!);
      void update({ providers }).then(renderProviders);
    };
    const up = document.createElement('button');
    up.type = 'button';
    up.textContent = '↑';
    up.title = t('optMoveUp');
    up.disabled = index === 0;
    up.addEventListener('click', () => move(-1));
    const down = document.createElement('button');
    down.type = 'button';
    down.textContent = '↓';
    down.title = t('optMoveDown');
    down.disabled = index === settings.providers.length - 1;
    down.addEventListener('click', () => move(1));

    item.append(box, name, up, down);
    providersList.appendChild(item);
  });
}
renderProviders();

// ---- Clear cache ----
const cacheStatus = $('cache-status');
$('clear-cache').addEventListener('click', async () => {
  try {
    await browser.runtime.sendMessage({ type: 'clear-cache' });
    cacheStatus.textContent = t('optCacheCleared');
  } catch {
    cacheStatus.textContent = t('optCacheFailed');
  }
});

// Keep the page in sync if settings change elsewhere (another tab or browser).
settingsItem.watch(async () => {
  settings = await getSettings();
  enabledInput.checked = settings.enabled;
  renderConsent();
  targetSelect.value = settings.targetLanguage;
  renderNever();
  renderProviders();
  void refreshChat();
});
