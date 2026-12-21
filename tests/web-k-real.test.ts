// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { webKAdapter } from '@/content/adapters/web-k';
import { coarsen, planTranslation, serializeText } from '@/content/dom-text';
import { parseMarkup } from '@/translation/markup';

/**
 * A channel post in the markup of Telegram Web K, with invented texts (custom emoji, bold parts, link preview, reactions).
 * (In the link preview the nested <a> was replaced by a <span>, because HTML parsers cannot nest links;
 * Telegram builds its page with createElement, where nested links exist.)
 */
const html = readFileSync(join(__dirname, 'fixtures/web-k-channel-post.html'), 'utf-8');

describe('Telegram Web K, real channel post', () => {
  beforeEach(() => {
    document.body.innerHTML = html;
  });

  it('finds the post but not the sponsored message', () => {
    const texts = webKAdapter.findMessageTexts(document.body);
    expect(texts).toHaveLength(1);
    expect(webKAdapter.isOwnMessage(texts[0]!)).toBe(false);
  });

  it('serializes only the message text (no link preview, reactions, time)', () => {
    const root = webKAdapter.findMessageTexts(document.body)[0]!;
    const { markup } = serializeText(root, webKAdapter.classify);
    expect(markup).toBe(
      '<x i=0/><x i=1/><b i=2>Read</b> <b i=3>on our </b><b i=4><b i=5>example page</b></b><b i=6>. </b> <b i=7>More soon.</b>',
    );
    for (const part of ['Example</', 'sample page', '5:08', '12:45', '72']) expect(markup).not.toContain(part);
  });

  it('can use a simplified version without bold markup', () => {
    const root = webKAdapter.findMessageTexts(document.body)[0]!;
    const { markup } = serializeText(root, coarsen(webKAdapter.classify));
    expect(markup).toBe('<x i=0/><x i=1/>Read on our <b i=2>example page</b>.  More soon.');
  });

  it('writes a translation of the simplified version back', () => {
    const root = webKAdapter.findMessageTexts(document.body)[0]!;
    const emoji = root.querySelector('custom-emoji-element');
    const link = root.querySelector('a.anchor-url');
    const coarse = serializeText(root, coarsen(webKAdapter.classify));
    const plan = planTranslation(coarse, parseMarkup('<x i=0/><x i=1/>Lesen Sie auf unserer <b i=2>Beispielseite</b>. Bald mehr.')!);
    expect(plan).not.toBeNull();
    for (const [node, value] of plan!.values) node.data = value;
    expect(root.querySelector('custom-emoji-element')).toBe(emoji);
    expect(root.querySelector('a.anchor-url')).toBe(link);
    expect(link!.textContent).toBe('Beispielseite');
    const text = root.querySelector('[data-message-text-source]')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(text).toBe('Lesen Sie auf unserer Beispielseite. Bald mehr.');
    // the link preview is untouched
    expect(root.querySelector('.webpage-title')!.textContent).toContain('A sample page title');
  });

  it('is not disturbed by the running video time', () => {
    const root = webKAdapter.findMessageTexts(document.body)[0]!;
    const before = serializeText(root, webKAdapter.classify);
    root.querySelector('.video-time')!.firstChild!.textContent = '5:07';
    const after = serializeText(root, webKAdapter.classify);
    expect(after.markup).toBe(before.markup);
    expect(after.textNodes).toEqual(before.textNodes);
  });
});
