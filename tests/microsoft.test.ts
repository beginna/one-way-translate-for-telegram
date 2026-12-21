import { describe, expect, it, vi } from 'vitest';
import { MicrosoftProvider, parseMicrosoftResponse, toMicrosoftLanguage, tokenExpiry } from '@/translation/providers/microsoft';
import { ProviderError } from '@/translation/providers/types';

function jwt(exp: number): string {
  return `h.${btoa(JSON.stringify({ exp }))}.s`;
}
const options = { targetLanguage: 'de', format: 'html' as const };

function reply(body: unknown, init: ResponseInit = {}): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), init);
}

describe('Microsoft provider', () => {
  it('maps language codes', () => {
    expect(toMicrosoftLanguage('zh-CN')).toBe('zh-Hans');
    expect(toMicrosoftLanguage('zh-TW')).toBe('zh-Hant');
    expect(toMicrosoftLanguage('no')).toBe('nb');
    expect(toMicrosoftLanguage('de')).toBe('de');
  });

  it('reads the token expiry and falls back to a default', () => {
    expect(tokenExpiry(jwt(2_000_000))).toBe(2_000_000_000);
    expect(tokenExpiry('not-a-token', 1000)).toBeGreaterThan(1000);
  });

  it('parses a response and rejects wrong ones', () => {
    const data = [{ detectedLanguage: { language: 'ru' }, translations: [{ text: 'Hallo' }] }];
    expect(parseMicrosoftResponse(data, 1)).toEqual([{ text: 'Hallo', detectedLanguage: 'ru' }]);
    expect(() => parseMicrosoftResponse(data, 2)).toThrow(ProviderError);
    expect(() => parseMicrosoftResponse([{}], 1)).toThrow(ProviderError);
  });

  it('fetches a token once, sends the texts and keeps the token', async () => {
    const token = jwt(Math.floor(Date.now() / 1000) + 3600);
    const fetchFn = vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
      if (String(url).includes('/translate/auth')) return reply(token);
      return reply([{ detectedLanguage: { language: 'ru' }, translations: [{ text: 'Hallo <x i=1/>' }] }]);
    });
    const provider = new MicrosoftProvider(fetchFn as unknown as typeof fetch);
    const result = await provider.translate(['Привет <x i=1/>'], options);
    expect(result).toEqual([{ text: 'Hallo <x i=1/>', detectedLanguage: 'ru' }]);
    await provider.translate(['Привет'], options).catch(() => undefined);
    expect(fetchFn.mock.calls.filter(([url]) => String(url).includes('/auth'))).toHaveLength(1);
    const [url, init] = fetchFn.mock.calls.find(([u]) => String(u).includes('/translate?'))!;
    expect(String(url)).toContain('to=de');
    expect(String(url)).toContain('textType=html');
    expect(init?.headers).toMatchObject({ Authorization: `Bearer ${token}` });
    expect(JSON.parse(String(init?.body))).toEqual([{ Text: 'Привет <x i=1/>' }]);
  });

  it('refreshes the token once after a 401', async () => {
    const token = jwt(Math.floor(Date.now() / 1000) + 3600);
    let calls = 0;
    const fetchFn = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/auth')) return reply(token);
      calls += 1;
      if (calls === 1) return reply('', { status: 401 });
      return reply([{ translations: [{ text: 'ok' }] }]);
    });
    const provider = new MicrosoftProvider(fetchFn as unknown as typeof fetch);
    expect(await provider.translate(['a'], options)).toEqual([{ text: 'ok', detectedLanguage: undefined }]);
    expect(fetchFn.mock.calls.filter(([url]) => String(url).includes('/auth'))).toHaveLength(2);
  });

  it('reports rate limits with the waiting time', async () => {
    const fetchFn = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/auth')) return reply(jwt(Math.floor(Date.now() / 1000) + 3600));
      return reply('', { status: 429, headers: { 'Retry-After': '7' } });
    });
    const provider = new MicrosoftProvider(fetchFn as unknown as typeof fetch);
    await expect(provider.translate(['a'], options)).rejects.toMatchObject({ kind: 'rate-limit', retryAfterMs: 7000 });
  });

  it('reports an unusable token service as unavailable', async () => {
    const fetchFn = vi.fn(async () => reply('', { status: 500 }));
    const provider = new MicrosoftProvider(fetchFn as unknown as typeof fetch);
    await expect(provider.translate(['a'], options)).rejects.toMatchObject({ kind: 'unavailable' });
  });
});
