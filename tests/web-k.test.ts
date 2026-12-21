// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { looksLikeUrl, webKAdapter } from '@/content/adapters/web-k';
import { planTranslation, serializeText } from '@/content/dom-text';
import { parseMarkup } from '@/translation/markup';

function bubble(html: string, classes = 'is-in'): Element {
  document.body.innerHTML = `
    <div class="bubbles-inner"><div class="bubbles-date-group">
      <div class="bubble ${classes}" data-mid="1"><div class="bubble-content-wrapper"><div class="bubble-content">
        <div class="message spoilers-container" dir="auto">${html}</div>
      </div></div></div>
    </div></div>`;
  return document.querySelector('.message')!;
}

const time = '<span class="time"><span class="time-inner">12:00</span></span>';
const inline =
  'Read <strong>the rules</strong> from <a class="mention" href="#@admin">@admin</a> ' +
  'and <a class="anchor-url" href="https://example.com">example.com</a> ' +
  '<a class="anchor-url" href="https://example.com/guide">the guide</a> <span class="emoji emoji-native">🔥</span>' +
  '<br>#<a class="anchor-hashtag">news</a>';

describe('Telegram Web K adapter', () => {
  it('serializes text directly inside .message (older layout)', () => {
    const root = bubble(inline + time);
    expect(serializeText(root, webKAdapter.classify).markup).toBe(
      'Read <b i=0>the rules</b> from <x i=1/> and <x i=2/> <b i=3>the guide</b> <x i=4/><x i=5/>#<x i=6/>',
    );
  });

  it('serializes text inside the wrapper div of newer versions', () => {
    const root = bubble(`<div class="_Host_x1" data-message-text-source=""><span><span class="_Root_x" data-source-revision="1">${inline}</span></span></div>${time}<div class="reactions"><span>👍 5</span></div>`);
    const { markup } = serializeText(root, webKAdapter.classify);
    expect(markup).toContain('Read <b i=0>the rules</b> from <x i=1/>');
    expect(markup).not.toContain('12:00');
    expect(markup).not.toContain('👍');
  });

  it('ignores reply headers, link previews and documents', () => {
    const root = bubble(
      `<div class="reply"><div class="reply-title">Name</div></div>Hello there${time}` +
        '<div class="web"><div class="web-title">Preview title</div></div>',
    );
    expect(serializeText(root, webKAdapter.classify).markup).toBe('Hello there');
  });

  it('translates a caption and keeps the elements', () => {
    const root = bubble('Read <strong>this</strong> now' + time);
    const strong = root.querySelector('strong');
    const serialized = serializeText(root, webKAdapter.classify);
    const plan = planTranslation(serialized, parseMarkup('Lies <b i=0>das</b> jetzt')!)!;
    for (const [node, value] of plan.values) node.data = value;
    expect(root.querySelector('strong')).toBe(strong);
    expect(root.textContent).toBe('Lies das jetzt12:00');
  });

  it('finds message texts but not date separators, service messages or own messages', () => {
    document.body.innerHTML = `
      <div class="bubble is-date"><div class="bubble-content"><div class="message">Today</div></div></div>
      <div class="bubble service"><div class="bubble-content"><div class="message">X joined</div></div></div>
      <div class="bubble is-in"><div class="bubble-content"><div class="message">Hello</div></div></div>
      <div class="bubble is-out"><div class="bubble-content"><div class="message">Mine</div></div></div>`;
    const texts = webKAdapter.findMessageTexts(document.body);
    expect(texts.map((t) => t.textContent)).toEqual(['Hello', 'Mine']);
    expect(texts.map((t) => webKAdapter.isOwnMessage(t))).toEqual([false, true]);
  });

  it('finds the toggle host', () => {
    const root = bubble('Hi');
    expect(webKAdapter.getToggleHost(root)?.classList.contains('bubble-content')).toBe(true);
  });

  it('tells bare URLs from link texts', () => {
    expect(looksLikeUrl('example.com')).toBe(true);
    expect(looksLikeUrl('https://example.com/a b')).toBe(false);
    expect(looksLikeUrl('www.example.com/path?x=1')).toBe(true);
    expect(looksLikeUrl('the guide')).toBe(false);
    expect(looksLikeUrl('Guide.')).toBe(false);
  });
});
