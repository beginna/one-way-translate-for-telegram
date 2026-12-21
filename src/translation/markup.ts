/**
 * A tiny markup format used to send formatted message text to translation
 * services without losing links, mentions, emojis or formatting.
 *
 *   Hello <b i=1>world</b>, see <x i=2/>!
 *
 * - Plain text is HTML-escaped.
 * - `<b i=N>…</b>` wraps formatted text (bold, italic, links…): its content is
 *   translated, the element itself stays where it is.
 * - `<x i=N/>` stands for something that must not be translated (a mention,
 *   hashtag, emoji, line break, code…).
 * The number `i` tells us which original DOM element a tag belongs to.
 */

export const WRAPPER_TAG = 'b';
export const ATOMIC_TAG = 'x';

export interface MarkupElement {
  id: number;
  tag: string;
  children: MarkupNode[];
}

export type MarkupNode = string | MarkupElement;

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

export function unescapeHtml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const isHex = entity[1] === 'x' || entity[1] === 'X';
      const codePoint = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isFinite(codePoint) && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

const TAG_PATTERN = /<\s*(\/)?\s*([a-z]+)([^<>]*?)(\/)?\s*>/gi;
const ID_PATTERN = /\bi\s*=\s*["']?(\d+)/i;

/**
 * Parses translated markup back into a tree.
 * Returns null if the markup is broken (unknown tags, missing ids, wrong
 * nesting); the caller then uses a simpler fallback.
 */
export function parseMarkup(input: string): MarkupNode[] | null {
  const root: MarkupNode[] = [];
  const stack: Array<{ tag: string; children: MarkupNode[] }> = [{ tag: '', children: root }];

  const pushText = (raw: string) => {
    if (!raw) return;
    const text = unescapeHtml(raw);
    const children = stack[stack.length - 1]!.children;
    const last = children[children.length - 1];
    if (typeof last === 'string') children[children.length - 1] = last + text;
    else children.push(text);
  };

  let position = 0;
  for (const match of input.matchAll(TAG_PATTERN)) {
    pushText(input.slice(position, match.index));
    position = match.index + match[0].length;

    const isClosing = Boolean(match[1]);
    const tag = (match[2] ?? '').toLowerCase();
    if (tag !== WRAPPER_TAG && tag !== ATOMIC_TAG) return null;

    if (isClosing) {
      if (tag === ATOMIC_TAG) continue; // "<x i=1></x>" is the same as "<x i=1/>"
      const top = stack[stack.length - 1]!;
      if (stack.length === 1 || top.tag !== tag) return null;
      stack.pop();
      continue;
    }

    const idMatch = ID_PATTERN.exec(match[3] ?? '');
    if (!idMatch) return null;
    const element: MarkupElement = { id: Number(idMatch[1]), tag, children: [] };
    stack[stack.length - 1]!.children.push(element);
    if (tag === WRAPPER_TAG && !match[4]) stack.push({ tag, children: element.children });
  }
  pushText(input.slice(position));

  return stack.length === 1 ? root : null;
}

/** Removes all tags and returns plain text (used for language detection). */
export function markupToPlainText(markup: string): string {
  return unescapeHtml(markup.replace(TAG_PATTERN, ' ')).replace(/[ \t]+/g, ' ').trim();
}

/** True if the text contains at least one letter (anything worth translating). */
export function hasLetters(text: string): boolean {
  return /\p{L}/u.test(text);
}

/**
 * For services that only translate plain text: translates the text pieces
 * between the tags one by one and puts the tags back in the same places.
 * `translatePieces` gets all pieces of all texts at once (one batch).
 */
export async function translateTextPieces(
  texts: readonly string[],
  translatePieces: (pieces: string[]) => Promise<string[]>,
): Promise<string[]> {
  const split = texts.map((markup) => {
    const parts: Array<{ tag: string } | { text: string; index: number }> = [];
    let position = 0;
    for (const match of markup.matchAll(TAG_PATTERN)) {
      const before = markup.slice(position, match.index);
      if (before) parts.push({ text: unescapeHtml(before), index: -1 });
      parts.push({ tag: match[0] });
      position = match.index + match[0].length;
    }
    const rest = markup.slice(position);
    if (rest) parts.push({ text: unescapeHtml(rest), index: -1 });
    return parts;
  });

  const pieces: string[] = [];
  for (const parts of split) {
    for (const part of parts) {
      if ('text' in part && hasLetters(part.text)) {
        part.index = pieces.length;
        pieces.push(part.text);
      }
    }
  }
  const translated = pieces.length > 0 ? await translatePieces(pieces) : [];
  if (translated.length !== pieces.length) throw new Error('Unexpected number of translated pieces');

  return split.map((parts) =>
    parts
      .map((part) => {
        if ('tag' in part) return part.tag;
        if (part.index < 0) return escapeHtml(part.text);
        // Keep the spaces around the piece, the service may remove them.
        const original = part.text;
        const result = translated[part.index]!.trim();
        const leading = /^\s*/.exec(original)?.[0] ?? '';
        const trailing = /\s*$/.exec(original)?.[0] ?? '';
        return escapeHtml(leading + result + trailing);
      })
      .join(''),
  );
}
