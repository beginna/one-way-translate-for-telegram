import type { NodeRole } from '../dom-text';
import { OWN_UI_SELECTOR, ATOMIC_TAGS } from './classify';
import type { TelegramAdapter } from './types';
import { chatIdFromHash, findAll } from './web-a';

/**
 * Adapter for Telegram Web K (https://web.telegram.org/k/).
 * All CSS selectors for this client are collected here.
 *
 * Web K builds a message like this:
 *   .bubble (.is-in / .is-out)
 *     .bubble-content-wrapper > .bubble-content
 *       .attachment            media (photo, video …)
 *       .message               text or caption
 *         <text, inline elements>   (newer versions: wrapped in one extra div/span)
 *         .time                     time and read marks
 *         .reactions, .reply …      other parts, not translated
 */
export const WEB_K_SELECTORS = {
  /** Message text and media captions. Date separators and service messages are excluded below. */
  messageText: '.bubble:not(.is-date):not(.service):not(.is-sponsored) .message',
  /**
   * Chat names that stay original; the translation is the tooltip. Header: verified on the
   * real page. Chat list: from the source code of Web K, not yet verified.
   */
  tooltipLabels: ['.chat-info .peer-title', '.chatlist-chat .peer-title'].join(', '),
  /** Name and description in the info panel (verified on the real page). */
  labels: [
    '.profile-container .profile-name .peer-title',
    '.profile-container .sidebar-header__title .peer-title',
    '.profile-container .row-title.pre-wrap',
  ].join(', '),
  /** Bubbles of the user's own messages. */
  ownBubble: '.bubble.is-out',
  /** Parts inside .message that are not message text. */
  notText: [
    '.time',
    '.time-inner',
    '.reactions',
    '.reactions-block',
    '.clearfix',
    '.reply',
    '.reply-markup',
    '.web',
    '.webpage',
    '.document-container',
    '.attachment',
    '.bubble-beside-button',
    '.translation-header',
    '.text-loading-placeholder',
  ].join(', '),
  /** Bubble content that hosts the toggle icon. */
  toggleHost: '.bubble-content',
  /** Name in the header above the messages. */
  chatName: '.chat-info .peer-title',
} as const;

/** Entities rendered as links, mentions, hashtags, commands… are kept as they are. */
const ATOMIC_CLASSES = [
  'emoji',
  'custom-emoji',
  'custom-emoji-placeholder',
  'anchor-hashtag',
  'mention',
  'follow',
  'timestamp',
  'bank-card',
  'phone-url',
  'ton-address',
  'monospace-text',
  'custom-emoji-renderer',
  'media-sticker-wrapper',
  'bluff-spoiler',
  'spoiler',
  'code',
  'input-something',
];

/** Classes of formatting that wraps normal text. */
const WRAPPER_TAGS = new Set(['STRONG', 'EM', 'DEL', 'U', 'BLOCKQUOTE', 'SUB', 'SUP', 'B', 'S']);

/** "example.com/path" or "https://…": a bare link, not text. */
export function looksLikeUrl(text: string): boolean {
  const value = text.trim();
  if (!value || /\s/.test(value)) return false;
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) || /^[^\s@]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(value);
}

function classify(element: Element, depth: number): NodeRole {
  if (element.matches(OWN_UI_SELECTOR) || element.matches(WEB_K_SELECTORS.notText)) return 'skip';
  // Web K's own elements (<custom-emoji-element>, <reaction-element> …) are never text.
  if (element.tagName.includes('-')) return 'atomic';
  // Newer Web K marks the message text container and its inner wrappers.
  if (element.hasAttribute('data-message-text-source') || element.hasAttribute('data-source-revision')) {
    return 'transparent';
  }
  if (ATOMIC_CLASSES.some((name) => element.classList.contains(name))) return 'atomic';
  const tag = element.tagName.toUpperCase();
  if (ATOMIC_TAGS.has(tag) && tag !== 'I') return 'atomic';
  if (tag === 'I') return element.classList.contains('text-highlight') ? 'wrapper' : 'atomic';
  if (WRAPPER_TAGS.has(tag) || element.classList.contains('quote')) return 'wrapper';
  if (tag === 'A') {
    // Links with their own text ("read the guide") are translated, bare URLs are not.
    return looksLikeUrl(element.textContent ?? '') ? 'atomic' : 'wrapper';
  }
  // Other direct divs (polls, contacts, locations …) are not message text.
  if (tag === 'DIV' && depth === 0) return 'skip';
  // A plain <span> without a class carries no formatting (Web K wraps the text in one).
  if (tag === 'SPAN' && element.classList.length === 0 && element.attributes.length === 0) return 'transparent';
  return 'wrapper';
}

export const webKAdapter: TelegramAdapter = {
  client: 'k',
  findMessageTexts(node) {
    const found = Array.from(node.querySelectorAll(WEB_K_SELECTORS.messageText));
    if (node.matches(WEB_K_SELECTORS.messageText)) found.unshift(node);
    return found;
  },
  findLabelTexts(node) {
    return findAll(node, WEB_K_SELECTORS.labels);
  },
  findTooltipTexts(node) {
    return findAll(node, WEB_K_SELECTORS.tooltipLabels);
  },
  isOwnMessage(textElement) {
    return Boolean(textElement.closest(WEB_K_SELECTORS.ownBubble));
  },
  classify,
  getToggleHost(textElement) {
    return textElement.closest(WEB_K_SELECTORS.toggleHost);
  },
  getCurrentChatId() {
    return chatIdFromHash(location.hash);
  },
  getCurrentChatName() {
    return document.querySelector(WEB_K_SELECTORS.chatName)?.textContent?.trim() || null;
  },
};
