import type { TranslateItem, TranslateItemResult } from '@/utils/messages';
import { isLanguageInList, isSameLanguage, normalizeLanguage } from '@/utils/languages';
import type { ProviderId } from '@/utils/settings';
import type { CacheStore } from './cache-store';
import { LruCache } from './lru-cache';
import { hasLetters, markupToPlainText } from './markup';
import { ProviderError, type ProviderResult, type TranslationProvider } from './providers/types';

/** Result of a local language detection (e.g. browser.i18n.detectLanguage). */
export interface DetectionResult {
  language: string;
  reliable: boolean;
}

export type LanguageDetector = (text: string) => Promise<DetectionResult | null>;

export interface TranslationRequestSettings {
  targetLanguage: string;
  neverTranslate: string[];
  /** Providers in fallback order (only enabled ones). */
  providerOrder: ProviderId[];
  /** Browser tab the request comes from (for providers that run inside the page). */
  tabId?: number;
}

type CacheEntry =
  | { status: 'translated'; markup: string; detectedLanguage?: string; provider: string }
  | { status: 'skipped'; reason: 'target-language' | 'never-translate' | 'unchanged' };

/** Tuning values; tests can override them. */
export interface ServiceOptions {
  /** Where the cache is kept between sessions (omit for a memory-only cache). */
  store?: CacheStore<[string, CacheEntry]>;
  /** Minimum time between two requests to the same provider (ms). */
  minRequestGapMs?: number;
  /** First pause after a provider failed (ms); doubles with every failure in a row. */
  basePauseMs?: number;
  maxPauseMs?: number;
  /** Waits before the cache is saved after a change (ms). */
  saveDelayMs?: number;
  maxCacheEntries?: number;
  /** Maximum size of the cache in characters (keeps it well below the storage limit). */
  maxCacheChars?: number;
  now?: () => number;
}

interface ProviderHealth {
  failures: number;
  pausedUntil: number;
  /** End of the last request, to keep a gap between requests. */
  chain: Promise<unknown>;
}

export type { CacheEntry };

/**
 * Decides what to translate and with which provider:
 *  1. skip texts without letters,
 *  2. detect the language locally and skip target/"never translate" languages,
 *  3. answer from the cache if possible,
 *  4. send the rest to the providers, trying the next one if a provider fails.
 */
export class TranslationService {
  private readonly cache: LruCache<string, CacheEntry>;
  private readonly health = new Map<ProviderId, ProviderHealth>();
  private readonly options: Required<Omit<ServiceOptions, 'store'>>;
  private readonly store?: CacheStore<[string, CacheEntry]>;
  private loaded?: Promise<void>;
  private saveTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly providers: ReadonlyMap<ProviderId, TranslationProvider>,
    private readonly detectLanguage: LanguageDetector,
    options: ServiceOptions = {},
  ) {
    this.store = options.store;
    this.options = {
      minRequestGapMs: options.minRequestGapMs ?? 150,
      basePauseMs: options.basePauseMs ?? 5_000,
      maxPauseMs: options.maxPauseMs ?? 5 * 60_000,
      saveDelayMs: options.saveDelayMs ?? 3_000,
      maxCacheEntries: options.maxCacheEntries ?? 3000,
      maxCacheChars: options.maxCacheChars ?? 1_500_000,
      now: options.now ?? Date.now,
    };
    this.cache = new LruCache<string, CacheEntry>(
      this.options.maxCacheEntries,
      this.options.maxCacheChars,
      (key, entry) => key.length + (entry.status === 'translated' ? entry.markup.length : 0),
    );
  }

  /** Clears the memory cache and the saved copy. */
  async clearCache(): Promise<void> {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    this.cache.clear();
    this.loaded = Promise.resolve();
    await this.store?.clear();
  }

  /** Saves the cache right away (instead of after the delay). */
  async flushCache(): Promise<void> {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.store) return;
    // Only real translations are kept; "skipped" entries are cheap to recompute.
    const entries = this.cache.entries().filter(([, entry]) => entry.status === 'translated');
    await this.store.save(entries);
  }

  private ensureLoaded(): Promise<void> {
    if (!this.loaded) {
      this.loaded = (async () => {
        try {
          const saved = (await this.store?.load()) ?? [];
          this.cache.load(saved.filter((e) => Array.isArray(e) && typeof e[0] === 'string' && e[1]?.status === 'translated'));
        } catch (error) {
          console.warn('[One-Way Translate for Telegram] could not load the saved cache', error);
        }
      })();
    }
    return this.loaded;
  }

  private scheduleSave(): void {
    if (!this.store || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = undefined;
      this.flushCache().catch((error) => console.warn('[One-Way Translate for Telegram] could not save the cache', error));
    }, this.options.saveDelayMs);
  }

  async translateBatch(
    items: readonly TranslateItem[],
    settings: TranslationRequestSettings,
  ): Promise<TranslateItemResult[]> {
    await this.ensureLoaded();
    const target = normalizeLanguage(settings.targetLanguage) || 'en';
    const results: TranslateItemResult[] = new Array(items.length);
    const pending: number[] = [];

    await Promise.all(
      items.map(async (item, index) => {
        const plain = markupToPlainText(item.markup);
        if (!hasLetters(plain)) {
          results[index] = { status: 'skipped', reason: 'no-text' };
          return;
        }
        const detected = await this.detectLanguage(plain).catch(() => null);
        if (detected?.reliable) {
          const reason = this.skipReason(detected.language, target, settings.neverTranslate);
          if (reason) {
            results[index] = { status: 'skipped', reason };
            return;
          }
        }
        const cached = this.cache.get(cacheKey(target, item.markup));
        if (cached) {
          results[index] = cached;
          return;
        }
        pending.push(index);
      }),
    );

    if (pending.length === 0) return results;
    pending.sort((a, b) => a - b);

    const texts = pending.map((index) => items[index]!.markup);
    let translated: { provider: ProviderId; results: ProviderResult[] } | null = null;
    let lastError = 'No translation provider available';
    try {
      translated = await this.translateWithFallback(texts, target, settings.providerOrder, settings.tabId);
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    pending.forEach((index, position) => {
      if (!translated) {
        results[index] = { status: 'error', message: lastError };
        return;
      }
      const original = items[index]!.markup;
      const result = translated.results[position]!;
      const entry = this.toCacheEntry(original, result, translated.provider, target, settings.neverTranslate);
      this.cache.set(cacheKey(target, original), entry);
      results[index] = entry;
    });
    if (translated) this.scheduleSave();
    return results;
  }

  /**
   * Tries the providers in order until one succeeds. A provider that failed is
   * paused for a while (longer after each failure in a row, or as long as the
   * service asked for after "too many requests") and skipped meanwhile.
   */
  private async translateWithFallback(
    texts: string[],
    target: string,
    order: readonly ProviderId[],
    tabId: number | undefined,
  ): Promise<{ provider: ProviderId; results: ProviderResult[] }> {
    const errors: string[] = [];
    for (const id of order) {
      const provider = this.providers.get(id);
      if (!provider) continue;
      const health = this.healthOf(id);
      const waitMs = health.pausedUntil - this.options.now();
      if (waitMs > 0) {
        errors.push(`${id}: paused for ${Math.ceil(waitMs / 1000)} s after errors`);
        continue;
      }
      try {
        if (!(await provider.isAvailable())) {
          errors.push(`${id}: not available`);
          continue;
        }
        const results = await this.schedule(health, () =>
          provider.translate(texts, { targetLanguage: target, format: 'html', tabId }),
        );
        if (results.length !== texts.length) throw new ProviderError('bad-response', `${id}: wrong result count`);
        health.failures = 0;
        return { provider: id, results };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(message);
        this.registerFailure(health, error);
        console.warn(`[One-Way Translate for Telegram] provider ${id} failed, trying next`, error);
      }
    }
    throw new Error(errors.join('; ') || 'No translation provider enabled');
  }

  private healthOf(id: ProviderId): ProviderHealth {
    let health = this.health.get(id);
    if (!health) {
      health = { failures: 0, pausedUntil: 0, chain: Promise.resolve() };
      this.health.set(id, health);
    }
    return health;
  }

  private registerFailure(health: ProviderHealth, error: unknown): void {
    health.failures += 1;
    const backoff = Math.min(this.options.basePauseMs * 2 ** (health.failures - 1), this.options.maxPauseMs);
    const asked = error instanceof ProviderError ? error.retryAfterMs : undefined;
    const pause = asked !== undefined ? Math.min(Math.max(asked, backoff), this.options.maxPauseMs) : backoff;
    health.pausedUntil = this.options.now() + pause;
  }

  /** Runs requests to one provider one after another, with a small gap between them. */
  private schedule<T>(health: ProviderHealth, run: () => Promise<T>): Promise<T> {
    const result = health.chain.then(run);
    const gap = this.options.minRequestGapMs;
    health.chain = result.then(
      () => new Promise((resolve) => setTimeout(resolve, gap)),
      () => new Promise((resolve) => setTimeout(resolve, gap)),
    );
    return result;
  }

  private skipReason(
    language: string,
    target: string,
    neverTranslate: readonly string[],
  ): 'target-language' | 'never-translate' | null {
    if (isSameLanguage(language, target)) return 'target-language';
    if (isLanguageInList(language, neverTranslate)) return 'never-translate';
    return null;
  }

  private toCacheEntry(
    original: string,
    result: ProviderResult,
    provider: ProviderId,
    target: string,
    neverTranslate: readonly string[],
  ): CacheEntry {
    const detectedLanguage = normalizeLanguage(result.detectedLanguage) || undefined;
    if (detectedLanguage) {
      const reason = this.skipReason(detectedLanguage, target, neverTranslate);
      if (reason) return { status: 'skipped', reason };
    }
    if (result.text.trim() === original.trim()) return { status: 'skipped', reason: 'unchanged' };
    return { status: 'translated', markup: result.text, detectedLanguage, provider };
  }
}

function cacheKey(target: string, markup: string): string {
  return `${target}\u0000${markup}`;
}
