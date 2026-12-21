/**
 * Telegram Web has two different web clients with different DOM layouts:
 *  - "a": https://web.telegram.org/a/  (Telegram Web A)
 *  - "k": https://web.telegram.org/k/  (Telegram Web K)
 * Each one gets its own adapter module (milestones 2 and 3).
 */
export type TelegramClient = 'a' | 'k';

/** Returns which Telegram web client a URL path belongs to, or null if unknown. */
export function detectTelegramClient(pathname: string): TelegramClient | null {
  const match = /^\/([ak])(?:\/|$)/i.exec(pathname);
  const letter = match?.[1];
  return letter ? (letter.toLowerCase() as TelegramClient) : null;
}
