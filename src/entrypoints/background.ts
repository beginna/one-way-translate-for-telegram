import { createProviders } from '@/translation/registry';
import { TranslationService, type DetectionResult } from '@/translation/service';
import { languageFromBrowser } from '@/utils/languages';
import type { ExtensionMessage, PingResponse, TranslateResponse } from '@/utils/messages';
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
  const service = new TranslationService(createProviders(), detectLanguage);

  // A click on the toolbar button / extensions menu entry opens the settings page in a tab.
  browser.action.onClicked.addListener(() => {
    void browser.runtime.openOptionsPage();
  });

  browser.runtime.onMessage.addListener((message: ExtensionMessage) => {
    switch (message?.type) {
      case 'clear-cache':
        service.clearCache();
        return Promise.resolve({ ok: true });
      case 'ping': {
        const response: PingResponse = { ok: true, version: browser.runtime.getManifest().version };
        return Promise.resolve(response);
      }
      case 'translate':
        return (async (): Promise<TranslateResponse> => {
          const settings = await getSettings();
          if (!settings.enabled) {
            return { results: message.items.map(() => ({ status: 'skipped', reason: 'disabled' })) };
          }
          const results = await service.translateBatch(message.items, {
            targetLanguage: settings.targetLanguage || languageFromBrowser(browser.i18n.getUILanguage()),
            neverTranslate: settings.neverTranslate,
            providerOrder: settings.providers.filter((p) => p.enabled).map((p) => p.id),
          });
          return { results };
        })();
      default:
        return undefined;
    }
  });
});
