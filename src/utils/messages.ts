/**
 * Messages exchanged between the content script and the background script.
 * The content script never talks to translation services directly; it sends
 * text to the background script, which does all network requests.
 */
export type ExtensionMessage = { type: 'ping'; client: string | null };

export type PingResponse = { ok: true; version: string };
