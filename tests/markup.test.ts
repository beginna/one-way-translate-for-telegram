import { describe, expect, it } from 'vitest';
import { escapeHtml, hasLetters, markupToPlainText, parseMarkup, unescapeHtml } from '@/translation/markup';

describe('markup', () => {
  it('escapes and unescapes text', () => {
    expect(escapeHtml('a < b & c > d')).toBe('a &lt; b &amp; c &gt; d');
    expect(unescapeHtml('a &lt; b &amp; c &gt; d &quot;x&quot; &#39;y&#39; &#x1F600;')).toBe('a < b & c > d "x" \'y\' 😀');
  });

  it('parses wrappers and atomic placeholders', () => {
    expect(parseMarkup('Hallo <b i=0>Welt</b>, siehe <x i=1/>!')).toEqual([
      'Hallo ',
      { id: 0, tag: 'b', children: ['Welt'] },
      ', siehe ',
      { id: 1, tag: 'x', children: [] },
      '!',
    ]);
  });

  it('accepts sloppy tags from translation services', () => {
    expect(parseMarkup('A < b i = 0 >B</ b> <x i="1"></x>')).toEqual([
      'A ',
      { id: 0, tag: 'b', children: ['B'] },
      ' ',
      { id: 1, tag: 'x', children: [] },
    ]);
  });

  it('parses nested wrappers', () => {
    expect(parseMarkup('<b i=0>a <b i=1>b</b></b>')).toEqual([
      { id: 0, tag: 'b', children: ['a ', { id: 1, tag: 'b', children: ['b'] }] },
    ]);
  });

  it('rejects broken markup', () => {
    expect(parseMarkup('<b i=0>open')).toBeNull();
    expect(parseMarkup('<b>no id</b>')).toBeNull();
    expect(parseMarkup('<div i=0>x</div>')).toBeNull();
    expect(parseMarkup('a</b>')).toBeNull();
  });

  it('creates plain text for language detection', () => {
    expect(markupToPlainText('Hello <b i=0>big</b> <x i=1/> world &amp; more')).toBe('Hello big world & more');
  });

  it('detects letters', () => {
    expect(hasLetters('Привет')).toBe(true);
    expect(hasLetters('😀 123 !!!')).toBe(false);
  });
});
