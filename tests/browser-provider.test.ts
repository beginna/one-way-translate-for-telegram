import { describe, expect, it, vi } from 'vitest';
import { BrowserProvider } from '@/translation/providers/browser';

const options = { targetLanguage: 'de', format: 'html' as const, tabId: 7 };

describe('Browser provider', () => {
  it('translates the pieces between the tags and keeps the tags', async () => {
    const ask = vi.fn(async (_tab: number, texts: string[]) =>
      texts.map((text) => ({ text: text.toUpperCase(), detectedLanguage: 'en' })),
    );
    const provider = new BrowserProvider(ask);
    const result = await provider.translate(['hello <b i=0>big</b> world <x i=1/>'], options);
    expect(result[0]!.text).toBe('HELLO <b i=0>BIG</b> WORLD <x i=1/>');
    expect(ask).toHaveBeenCalledWith(7, expect.any(Array), 'de');
  });

  it('needs the tab of the request', async () => {
    const provider = new BrowserProvider(async () => []);
    await expect(provider.translate(['a'], { ...options, tabId: undefined })).rejects.toMatchObject({ kind: 'unavailable' });
  });

  it('turns a failing tab into an "unavailable" error', async () => {
    const provider = new BrowserProvider(async () => {
      throw new Error('Language not recognised');
    });
    await expect(provider.translate(['hello'], options)).rejects.toMatchObject({ kind: 'unavailable' });
  });
});
