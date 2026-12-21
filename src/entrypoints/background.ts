import type { ExtensionMessage, PingResponse } from '@/utils/messages';

/**
 * Background script: runs once per browser, independent of any tab.
 * Later it will call the translation services, keep the cache and apply
 * rate limits. For milestone 1 it only answers a "ping" so we can see that
 * content script and background script talk to each other.
 */
export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: ExtensionMessage) => {
    if (message?.type === 'ping') {
      const response: PingResponse = {
        ok: true,
        version: browser.runtime.getManifest().version,
      };
      return Promise.resolve(response);
    }
    return undefined;
  });
});
