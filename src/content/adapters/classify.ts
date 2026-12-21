import type { NodeRole } from '../dom-text';

/** Our own elements (toggle icon). */
export const OWN_UI_SELECTOR = '[data-tgot-ui]';

/**
 * Telegram marks text formatting with data-entity-type. Only these contain
 * normal text that should be translated; all others (mentions, hashtags,
 * URLs, code, custom emojis…) are kept as they are.
 */
export const TRANSLATABLE_ENTITY_TYPES = new Set([
  'MessageEntityBold',
  'MessageEntityItalic',
  'MessageEntityUnderline',
  'MessageEntityStrike',
  'MessageEntitySpoiler',
  'MessageEntityTextUrl',
  'MessageEntityBlockquote',
]);

/** Elements that never contain translatable text. */
export const ATOMIC_TAGS = new Set([
  'BR', 'IMG', 'CODE', 'PRE', 'SVG', 'CANVAS', 'VIDEO', 'AUDIO', 'BUTTON', 'INPUT', 'I', 'KBD', 'SAMP',
]);

/** Shared rules for both Telegram clients. Returns null if undecided. */
export function classifyCommon(element: Element): NodeRole | null {
  if (element.matches(OWN_UI_SELECTOR)) return 'skip';
  if (ATOMIC_TAGS.has(element.tagName.toUpperCase())) return 'atomic';
  if (element.classList.contains('emoji') || element.classList.contains('custom-emoji')) return 'atomic';
  const entityType = element.getAttribute('data-entity-type');
  if (entityType) return TRANSLATABLE_ENTITY_TYPES.has(entityType) ? 'wrapper' : 'atomic';
  return null;
}
