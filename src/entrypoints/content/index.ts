import './style.css';
import { webAAdapter } from '@/content/adapters/web-a';
import { webKAdapter } from '@/content/adapters/web-k';
import type { TelegramAdapter } from '@/content/adapters/types';
import { TranslationController } from '@/content/controller';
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
    await new TranslationController(adapter).start();
    console.info(`[TG Onlytranslate] active (client: ${client})`);
  },
});
