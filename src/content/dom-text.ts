import { ATOMIC_TAG, WRAPPER_TAG, escapeHtml, type MarkupNode } from '@/translation/markup';

/**
 * Turns the text of a message element into markup for translation, and
 * writes the translation back by changing only the text nodes.
 * Elements (links, mentions, emojis, line breaks, bold…) are never moved or
 * replaced, so Telegram's own page code keeps working.
 */

/** How an element inside a message text is treated. */
export type NodeRole =
  /** Not part of the message text (time, reactions, our own icon…): ignored. */
  | 'skip'
  /** Kept as it is, never translated (mention, hashtag, emoji, line break, code…). */
  | 'atomic'
  /** Formatting around text (bold, italic, link text…): its content is translated. */
  | 'wrapper'
  /** Only a container without meaning (e.g. a plain wrapper div): its content counts as if it were in the parent. */
  | 'transparent';

export type ClassifyElement = (element: Element, depth: number) => NodeRole;

export type Segment =
  | { kind: 'text'; node: Text }
  | { kind: 'atomic'; id: number; element: Element }
  | { kind: 'wrapper'; id: number; element: Element; children: Segment[] };

export interface SerializedText {
  markup: string;
  segments: Segment[];
  textNodes: Text[];
}

const FORMATTING_TAGS = new Set(['STRONG', 'B', 'EM', 'I', 'U', 'INS', 'DEL', 'S', 'SUB', 'SUP', 'BLOCKQUOTE']);

/**
 * A simpler view of the same message for a second try: bold, italic and other
 * formatting is not sent to the translation service (only links and elements
 * that stay as they are). Used when the service cannot return the finer markup.
 */
export function coarsen(classify: ClassifyElement): ClassifyElement {
  return (element, depth) => {
    const role = classify(element, depth);
    return role === 'wrapper' && FORMATTING_TAGS.has(element.tagName.toUpperCase()) ? 'transparent' : role;
  };
}

export function serializeText(root: Element, classify: ClassifyElement): SerializedText {
  let nextId = 0;
  const textNodes: Text[] = [];

  const walk = (parent: Node, depth: number): Segment[] => {
    const segments: Segment[] = [];
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === 3 /* TEXT_NODE */) {
        textNodes.push(child as Text);
        segments.push({ kind: 'text', node: child as Text });
      } else if (child.nodeType === 1 /* ELEMENT_NODE */) {
        const element = child as Element;
        const role = classify(element, depth);
        if (role === 'atomic') segments.push({ kind: 'atomic', id: nextId++, element });
        else if (role === 'transparent') segments.push(...walk(element, depth + 1));
        else if (role === 'wrapper') {
          const id = nextId++;
          segments.push({ kind: 'wrapper', id, element, children: walk(element, depth + 1) });
        }
      }
    }
    return segments;
  };

  const segments = walk(root, 0);
  return { markup: toMarkup(segments), segments, textNodes };
}

function toMarkup(segments: Segment[]): string {
  return segments
    .map((segment) => {
      if (segment.kind === 'text') return escapeHtml(segment.node.data);
      if (segment.kind === 'atomic') return `<${ATOMIC_TAG} i=${segment.id}/>`;
      return `<${WRAPPER_TAG} i=${segment.id}>${toMarkup(segment.children)}</${WRAPPER_TAG}>`;
    })
    .join('');
}

/** Planned changes: new values for existing text nodes, plus new text nodes. */
export interface ApplyPlan {
  values: Map<Text, string>;
  inserts: Array<{ parent: Node; before: Node | null; text: string }>;
}

/**
 * Matches the translated markup to the original structure.
 * Returns null if the translation service changed the structure (missing or
 * reordered elements); the caller then falls back to translating each text
 * node on its own.
 */
export function planTranslation(serialized: SerializedText, translated: MarkupNode[]): ApplyPlan | null {
  const plan: ApplyPlan = { values: new Map(), inserts: [] };
  return planContainer(serialized.segments, translated, plan) ? plan : null;
}

function planContainer(segments: Segment[], translated: MarkupNode[], plan: ApplyPlan): boolean {
  // Split the original into "gaps" of text nodes between elements.
  const originalGaps: Text[][] = [[]];
  const originalElements: Array<Exclude<Segment, { kind: 'text' }>> = [];
  for (const segment of segments) {
    if (segment.kind === 'text') originalGaps[originalGaps.length - 1]!.push(segment.node);
    else {
      originalElements.push(segment);
      originalGaps.push([]);
    }
  }

  // Same for the translation.
  const translatedGaps: string[] = [''];
  const translatedElements: Array<Exclude<MarkupNode, string>> = [];
  for (const node of translated) {
    if (typeof node === 'string') translatedGaps[translatedGaps.length - 1] += node;
    else {
      translatedElements.push(node);
      translatedGaps.push('');
    }
  }

  // Elements must be the same, in the same order.
  if (originalElements.length !== translatedElements.length) return false;
  for (let i = 0; i < originalElements.length; i++) {
    const original = originalElements[i]!;
    const translatedElement = translatedElements[i]!;
    if (original.id !== translatedElement.id) return false;
    const expectedTag = original.kind === 'wrapper' ? WRAPPER_TAG : ATOMIC_TAG;
    if (translatedElement.tag !== expectedTag) return false;
  }

  // Assign each translated gap to the text nodes of the original gap.
  for (let gap = 0; gap < originalGaps.length; gap++) {
    const nodes = originalGaps[gap]!;
    const originalText = nodes.map((node) => node.data).join('');
    const value = keepOuterWhitespace(originalText, translatedGaps[gap]!);
    if (nodes.length > 0) {
      nodes.forEach((node, index) => plan.values.set(node, index === 0 ? value : ''));
    } else if (value.trim()) {
      const next = originalElements[gap]; // element after this gap (undefined = end)
      const previous = originalElements[gap - 1];
      const parentNode = (next ?? previous)?.element.parentNode;
      if (!parentNode) return false;
      plan.inserts.push({ parent: parentNode, before: next ? next.element : null, text: value });
    }
  }

  // Recurse into formatted parts.
  for (let i = 0; i < originalElements.length; i++) {
    const original = originalElements[i]!;
    if (original.kind === 'wrapper') {
      if (!planContainer(original.children, translatedElements[i]!.children, plan)) return false;
    }
  }
  return true;
}

/**
 * Translation services often add or remove spaces next to tags. Keep the
 * original leading/trailing whitespace so words do not stick together.
 */
export function keepOuterWhitespace(original: string, translated: string): string {
  const core = translated.trim();
  // No original text here (the service added words next to a tag): keep its spacing.
  if (original === '') return core ? translated.replace(/\s+/g, ' ') : '';
  if (!original.trim()) {
    if (!core) return original;
    return `${original ? ' ' : ''}${core}${original ? ' ' : ''}`;
  }
  // Keep the original spacing; if the original had none, a space the service
  // added is kept (e.g. a word that now follows a link).
  const edge = (text: string, pattern: RegExp) => pattern.exec(text)?.[0] ?? '';
  const leading = edge(original, /^\s+/) || (/^\s/.test(translated) ? ' ' : '');
  const trailing = edge(original, /\s+$/) || (/\s$/.test(translated) ? ' ' : '');
  if (!core) return leading || trailing ? ' ' : '';
  return leading + core + trailing;
}
