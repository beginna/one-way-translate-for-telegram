import './style.css';
import { webAAdapter } from '@/content/adapters/web-a';
import { webKAdapter } from '@/content/adapters/web-k';
import type { TelegramAdapter } from '@/content/adapters/types';
import { TranslationController } from '@/content/controller';
import { isBrowserTranslatorSupported, translateWithBrowser } from '@/content/browser-translator';
import type {
  BrowserTranslateResponse,
  BrowserTranslatorStatusResponse,
  ChatInfoResponse,
  ContentMessage,
} from '@/utils/messages';
import { detectTelegramClient, type TelegramClient } from '@/utils/telegram-client';

/**
 * Content script: runs inside the Telegram Web page.
 * It picks the adapter for the open Telegram client and starts the
 * controller that finds and translates messages.
 */
const ADAPTERS: Partial<Record<TelegramClient, TelegramAdapter>> = {
  a: webAAdapter,
  k: webKAdapter,
};

export default defineContentScript({
  matches: ['https://web.telegram.org/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'manifest',
  async main() {
    const client = detectTelegramClient(location.pathname);
    const adapter = client ? ADAPTERS[client] : undefined;
    if (!adapter) {
      console.info(`[One-Way Translate for Telegram] Telegram client "${client ?? 'unknown'}" is not supported yet`);
      return;
    }
    browser.runtime.onMessage.addListener((message: ContentMessage) => {
      switch (message?.type) {
        // The settings page asks which chat is open, to show the "translate this chat" switch.
        case 'get-chat': {
          const response: ChatInfoResponse = {
            chatId: adapter.getCurrentChatId(),
            chatName: adapter.getCurrentChatName(),
          };
          return Promise.resolve(response);
        }
        // The background script asks for the browser's own translator (only works inside a page).
        case 'browser-translate':
          return translateWithBrowser(message.texts, message.targetLanguage).then(
            (results): BrowserTranslateResponse => ({ ok: true, results }),
            (error): BrowserTranslateResponse => ({
              ok: false,
              message: error instanceof Error ? error.message : String(error),
            }),
          );
        case 'browser-translator-status': {
          const response: BrowserTranslatorStatusResponse = { supported: isBrowserTranslatorSupported() };
          return Promise.resolve(response);
        }
        default:
          return undefined;
      }
    });
    await new TranslationController(adapter).start();
    console.info(`[One-Way Translate for Telegram] active (client: ${client})`);
  },
});
