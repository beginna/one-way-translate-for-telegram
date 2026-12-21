import type { ClassifyElement } from '../dom-text';
import type { TelegramClient } from '@/utils/telegram-client';

/**
 * Everything that depends on the HTML structure of one Telegram web client.
 * If Telegram changes its layout, only the adapter needs to be fixed.
 */
export interface TelegramAdapter {
  readonly client: TelegramClient;
  /** Finds message text elements in (or equal to) `node`. */
  findMessageTexts(node: Element): Element[];
  /**
   * Finds short texts outside of messages that are translated too: channel and
   * chat names and descriptions. They get no toggle; the original text is shown
   * as a tooltip when the mouse rests on them.
   */
  findLabelTexts?(node: Element): Element[];
  /**
   * Chat names in the header and in the chat list: the original name stays,
   * the translation appears as a tooltip when the mouse rests on it.
   */
  findTooltipTexts?(node: Element): Element[];
  /** True for messages the user sent (not translated in version 1). */
  isOwnMessage(textElement: Element): boolean;
  /** Decides how each element inside a message text is treated. */
  classify: ClassifyElement;
  /** Element the toggle icon is attached to. */
  getToggleHost(textElement: Element): Element | null;
  /** Id of the chat that is currently open, or null. */
  getCurrentChatId(): string | null;
  /** Name of the chat that is currently open (for the settings page), or null. */
  getCurrentChatName(): string | null;
}
