import { describe, expect, it, vi } from 'vitest';
import { chunkTexts } from '@/translation/chunk';
import { LruCache } from '@/translation/lru-cache';
import { GoogleProvider, parseGoogleResponse } from '@/translation/providers/google';
import { ProviderError } from '@/translation/providers/types';

describe('chunkTexts', () => {
  it('splits by size and count', () => {
    expect(chunkTexts(['aaaa', 'bb', 'cccc', 'd'], 6, 10)).toEqual([[0, 1], [2, 3]]);
    expect(chunkTexts(['a', 'b', 'c'], 100, 2)).toEqual([[0, 1], [2]]);
    expect(chunkTexts(['very long text'], 3, 10)).toEqual([[0]]);
    expect(chunkTexts([], 10, 10)).toEqual([]);
  });
});

describe('LruCache', () => {
  it('drops the least recently used entry', () => {
    const cache = new LruCache<string, number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a');
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });
});

describe('Google provider', () => {
  it('parses batch responses', () => {
    expect(parseGoogleResponse([['Hallo', 'en'], ['Welt', 'fr']], 2)).toEqual([
      { text: 'Hallo', detectedLanguage: 'en' },
      { text: 'Welt', detectedLanguage: 'fr' },
    ]);
    expect(parseGoogleResponse(['Hallo', 'en'], 1)).toEqual([{ text: 'Hallo', detectedLanguage: 'en' }]);
    expect(() => parseGoogleResponse([['a', 'en']], 2)).toThrow(ProviderError);
  });

  it('sends all texts in one POST request', async () => {
    const fetchFn = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(JSON.stringify([['Hallo', 'en'], ['Welt', 'en']]), { status: 200 }),
    );
    const provider = new GoogleProvider(fetchFn as unknown as typeof fetch);
    const results = await provider.translate(['Hello', 'World'], { targetLanguage: 'de', format: 'html' });
    expect(results.map((r) => r.text)).toEqual(['Hallo', 'Welt']);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(String(url)).toContain('tl=de');
    expect(String(init?.body)).toBe('q=Hello&q=World');
  });

  it('reports rate limits', async () => {
    const provider = new GoogleProvider((async () => new Response('', { status: 429 })) as unknown as typeof fetch);
    await expect(provider.translate(['x'], { targetLanguage: 'de', format: 'html' })).rejects.toMatchObject({
      kind: 'rate-limit',
    });
  });
});
