import './style.css';
import { webAAdapter } from '@/content/adapters/web-a';
import { webKAdapter } from '@/content/adapters/web-k';
import type { TelegramAdapter } from '@/content/adapters/types';
import { TranslationController } from '@/content/controller';
import type { ChatInfoResponse, ContentMessage } from '@/utils/messages';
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
      console.info(`[TG Onlytranslate] Telegram client "${client ?? 'unknown'}" is not supported yet`);
      return;
    }
    // The settings page asks which chat is open, to show the "translate this chat" switch.
    browser.runtime.onMessage.addListener((message: ContentMessage) => {
      if (message?.type !== 'get-chat') return undefined;
      const response: ChatInfoResponse = {
        chatId: adapter.getCurrentChatId(),
        chatName: adapter.getCurrentChatName(),
      };
      return Promise.resolve(response);
    });
    await new TranslationController(adapter).start();
    console.info(`[TG Onlytranslate] active (client: ${client})`);
  },
});
