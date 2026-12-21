import type { BrowserTranslation } from '@/content/browser-translator';
import { translateTextPieces } from '../markup';
import { ProviderError, type ProviderResult, type TranslateOptions, type TranslationProvider } from './types';

/**
 * The browser's own translator. It runs inside the Telegram page (the
 * Translator API does not exist in the background script), so this provider
 * asks the content script of the tab where the request came from.
 */
export type AskTab = (tabId: number, texts: string[], targetLanguage: string) => Promise<BrowserTranslation[]>;

export class BrowserProvider implements TranslationProvider {
  readonly id = 'browser' as const;

  constructor(private readonly askTab: AskTab) {}

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async translate(texts: string[], options: TranslateOptions): Promise<ProviderResult[]> {
    if (options.tabId === undefined) throw new ProviderError('unavailable', 'Browser translator: no tab');
    const tabId = options.tabId;
    // The API translates plain text: translate the pieces between the tags and keep the tags.
    const markups = await translateTextPieces(texts, async (pieces) => {
      let results: BrowserTranslation[];
      try {
        results = await this.askTab(tabId, pieces, options.targetLanguage);
      } catch (error) {
        throw new ProviderError('unavailable', `Browser translator: ${error instanceof Error ? error.message : String(error)}`);
      }
      if (results.length !== pieces.length) throw new ProviderError('bad-response', 'Browser translator: wrong result count');
      return results.map((result) => result.text);
    });
    return markups.map((text) => ({ text }));
  }
}
