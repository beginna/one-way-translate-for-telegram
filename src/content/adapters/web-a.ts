import type { NodeRole } from '../dom-text';
import { classifyCommon } from './classify';
import type { TelegramAdapter } from './types';

/**
 * Adapter for Telegram Web A (https://web.telegram.org/a/).
 * All CSS selectors for this client are collected here.
 */
export const WEB_A_SELECTORS = {
  /** One message bubble. Own messages also have the class "own". */
  message: '.Message',
  ownMessageClass: 'own',
  /** Message text and media captions (direct child, so link previews and replies are excluded). */
  messageText: '.Message .message-content .content-inner > .text-content',
  /** Parts inside the text element that are not message text. */
  notText: '.MessageMeta, .Reactions, .reactions-container, .text-loading, .translation-animation',
  /** Bubble that hosts the toggle icon. */
  toggleHost: '.message-content',
  /** Name in the header above the messages. */
  chatName: '.MiddleHeader .chat-info-wrapper .title',
  /**
   * Chat names that stay original; the translation is the tooltip. Header: verified on
   * the real page. Chat list: from the source code of Web A, not yet verified.
   */
  tooltipLabels: [
    '.MiddleHeader .ChatInfo .fullName',
    '#LeftColumn .Chat .fullName',
    '#RightColumn .ProfileInfo .fullName',
  ].join(', '),
  /**
   * Name and description in the info panel on the right (from the source code of
   * Web A; not yet verified on the real page).
   */
  labels: ['#RightColumn .ChatExtra .multiline-item .title'].join(', '),
} as const;

/** Elements of `node` (or `node` itself) that match the selector. */
export function findAll(node: Element, selector: string): Element[] {
  const found = Array.from(node.querySelectorAll(selector));
  if (node.matches(selector)) found.unshift(node);
  return found;
}

function classify(element: Element, depth: number): NodeRole {
  if (element.matches(WEB_A_SELECTORS.notText)) return 'skip';
  const common = classifyCommon(element);
  if (common) return common;
  // Direct DIV children of the text element are extras like fact checks.
  if (depth === 0 && element.tagName === 'DIV') return 'skip';
  return 'wrapper';
}

/** Chat id from the URL: "#-1001234567", "#-1001234567_42" (thread), "#@username". */
export function chatIdFromHash(hash: string): string | null {
  const value = decodeURIComponent(hash.replace(/^#/, '')).split('?')[0] ?? '';
  const id = value.split('_')[0] ?? '';
  return id || null;
}

export const webAAdapter: TelegramAdapter = {
  client: 'a',
  findMessageTexts(node) {
    const found = Array.from(node.querySelectorAll(WEB_A_SELECTORS.messageText));
    if (node.matches(WEB_A_SELECTORS.messageText)) found.unshift(node);
    return found;
  },
  findLabelTexts(node) {
    return findAll(node, WEB_A_SELECTORS.labels);
  },
  findTooltipTexts(node) {
    return findAll(node, WEB_A_SELECTORS.tooltipLabels);
  },
  isOwnMessage(textElement) {
    return Boolean(textElement.closest(WEB_A_SELECTORS.message)?.classList.contains(WEB_A_SELECTORS.ownMessageClass));
  },
  classify,
  getToggleHost(textElement) {
    return textElement.closest(WEB_A_SELECTORS.toggleHost);
  },
  getCurrentChatId() {
    return chatIdFromHash(location.hash);
  },
  getCurrentChatName() {
    return document.querySelector(WEB_A_SELECTORS.chatName)?.textContent?.trim() || null;
  },
};
