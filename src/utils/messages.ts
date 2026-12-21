/**
 * Messages exchanged between the content script and the background script.
 * The content script never talks to translation services directly; it sends
 * text to the background script, which does all network requests.
 */

export interface TranslateItem {
  /** Message text in the markup format (see translation/markup.ts). */
  markup: string;
}

export type TranslateItemResult =
  | { status: 'translated'; markup: string; detectedLanguage?: string; provider: string }
  | { status: 'skipped'; reason: 'target-language' | 'never-translate' | 'unchanged' | 'no-text' | 'disabled' }
  | { status: 'error'; message: string };

export type ExtensionMessage =
  | { type: 'ping'; client: string | null }
  | { type: 'translate'; items: TranslateItem[] }
  | { type: 'clear-cache' };

/** Sent by the settings page to the content script of a Telegram tab. */
export type ContentMessage = { type: 'get-chat' };

/** The chat that is currently open in a Telegram tab. */
export type ChatInfoResponse = { chatId: string | null; chatName: string | null };

export type PingResponse = { ok: true; version: string };

export type TranslateResponse = { results: TranslateItemResult[] };
