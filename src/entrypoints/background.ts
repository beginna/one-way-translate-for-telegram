import { createBrowserCacheStore } from '@/translation/cache-store';
import { createProviders } from '@/translation/registry';
import { TranslationService, type DetectionResult } from '@/translation/service';
import { languageFromBrowser } from '@/utils/languages';
import type {
  BrowserTranslateResponse,
  ContentMessage,
  ExtensionMessage,
  PingResponse,
  TranslateResponse,
} from '@/utils/messages';
import { getSettings } from '@/utils/settings';

/**
 * Background script: runs once per browser, independent of any tab.
 * It receives texts from the content script, detects their language and
 * sends them to the translation services (all network requests happen here).
 */

/** Local language detection built into Chrome and Firefox (no network). */
async function detectLanguage(text: string): Promise<DetectionResult | null> {
  const result = await browser.i18n.detectLanguage(text);
  const top = result.languages[0];
  if (!top || top.language === 'und') return null;
  return { language: top.language, reliable: result.isReliable && top.percentage >= 80 };
}

export default defineBackground(() => {
  // The browser's own translator only works inside a page: ask the Telegram tab.
  const askTab = async (tabId: number, texts: string[], targetLanguage: string) => {
    const message: ContentMessage = { type: 'browser-translate', texts, targetLanguage };
    const response = (await browser.tabs.sendMessage(tabId, message)) as BrowserTranslateResponse | undefined;
    if (!response) throw new Error('no answer from the tab');
    if (!response.ok) throw new Error(response.message);
    return response.results;
  };
  const service = new TranslationService(createProviders(askTab), detectLanguage, {
    store: createBrowserCacheStore(),
  });

  // After the installation, open the settings page so the user can read the notice and agree.
  browser.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') void browser.runtime.openOptionsPage();
  });

  browser.runtime.onMessage.addListener((message: ExtensionMessage, sender) => {
    switch (message?.type) {
      case 'clear-cache':
        return service.clearCache().then(() => ({ ok: true }));
      case 'ping': {
        const response: PingResponse = { ok: true, version: browser.runtime.getManifest().version };
        return Promise.resolve(response);
      }
      case 'translate':
        return (async (): Promise<TranslateResponse> => {
          const settings = await getSettings();
          if (!settings.enabled || !settings.consent) {
            return { results: message.items.map(() => ({ status: 'skipped', reason: 'disabled' })) };
          }
          const results = await service.translateBatch(message.items, {
            targetLanguage: settings.targetLanguage || languageFromBrowser(browser.i18n.getUILanguage()),
            neverTranslate: settings.neverTranslate,
            providerOrder: settings.providers.filter((p) => p.enabled).map((p) => p.id),
            tabId: sender.tab?.id,
          });
          return { results };
        })();
      default:
        return undefined;
    }
  });
});
