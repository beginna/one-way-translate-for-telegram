import type { TranslateItem, TranslateItemResult } from '@/utils/messages';
import { isLanguageInList, isSameLanguage, normalizeLanguage } from '@/utils/languages';
import type { ProviderId } from '@/utils/settings';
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
}

type CacheEntry =
  | { status: 'translated'; markup: string; detectedLanguage?: string; provider: string }
  | { status: 'skipped'; reason: 'target-language' | 'never-translate' | 'unchanged' };

/**
 * Decides what to translate and with which provider:
 *  1. skip texts without letters,
 *  2. detect the language locally and skip target/"never translate" languages,
 *  3. answer from the cache if possible,
 *  4. send the rest to the providers, trying the next one if a provider fails.
 */
export class TranslationService {
  private readonly cache = new LruCache<string, CacheEntry>(3000);

  constructor(
    private readonly providers: ReadonlyMap<ProviderId, TranslationProvider>,
    private readonly detectLanguage: LanguageDetector,
  ) {}

  clearCache(): void {
    this.cache.clear();
  }

  async translateBatch(
    items: readonly TranslateItem[],
    settings: TranslationRequestSettings,
  ): Promise<TranslateItemResult[]> {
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
      translated = await this.translateWithFallback(texts, target, settings.providerOrder);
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
    return results;
  }

  /** Tries the providers in order until one succeeds. */
  private async translateWithFallback(
    texts: string[],
    target: string,
    order: readonly ProviderId[],
  ): Promise<{ provider: ProviderId; results: ProviderResult[] }> {
    const errors: string[] = [];
    for (const id of order) {
      const provider = this.providers.get(id);
      if (!provider) continue;
      try {
        if (!(await provider.isAvailable())) {
          errors.push(`${id}: not available`);
          continue;
        }
        const results = await provider.translate(texts, { targetLanguage: target, format: 'html' });
        return { provider: id, results };
      } catch (error) {
        const message = error instanceof ProviderError || error instanceof Error ? error.message : String(error);
        errors.push(message);
        console.warn(`[TG Onlytranslate] provider ${id} failed, trying next`, error);
      }
    }
    throw new Error(errors.join('; ') || 'No translation provider enabled');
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
