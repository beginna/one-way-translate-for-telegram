import type { PingResponse } from '@/utils/messages';
import { detectTelegramClient } from '@/utils/telegram-client';

/**
 * Content script: runs inside the Telegram Web page.
 * Later it will find messages, send them to the background script for
 * translation and replace the text. For milestone 1 it only checks that it
 * runs and that the background script answers.
 */
export default defineContentScript({
  matches: ['https://web.telegram.org/*'],
  runAt: 'document_idle',
  async main() {
    const client = detectTelegramClient(location.pathname);
    try {
      const response = (await browser.runtime.sendMessage({
        type: 'ping',
        client,
      })) as PingResponse;
      console.info(
        `[TG Onlytranslate] active (client: ${client ?? 'unknown'}, version ${response.version})`,
      );
    } catch (error) {
      console.warn('[TG Onlytranslate] background script not reachable', error);
    }
  },
});
