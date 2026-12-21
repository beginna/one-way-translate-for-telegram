import { describe, expect, it, vi } from 'vitest';
import { ProviderError, type TranslationProvider } from '@/translation/providers/types';
import { TranslationService, type LanguageDetector } from '@/translation/service';
import type { ProviderId } from '@/utils/settings';

function fakeProvider(id: ProviderId, impl: TranslationProvider['translate']): TranslationProvider {
  return { id, isAvailable: async () => true, translate: vi.fn(impl) };
}

const upper = fakeProvider('google', async (texts) => texts.map((t) => ({ text: t.toUpperCase(), detectedLanguage: 'en' })));
const noDetection: LanguageDetector = async () => null;
const settings = { targetLanguage: 'de', neverTranslate: [], providerOrder: ['google', 'microsoft'] as ProviderId[] };

describe('TranslationService', () => {
  it('translates and caches', async () => {
    const provider = fakeProvider('google', async (texts) => texts.map((t) => ({ text: `[${t}]`, detectedLanguage: 'en' })));
    const service = new TranslationService(new Map([['google', provider]]), noDetection);
    const first = await service.translateBatch([{ markup: 'hello' }], settings);
    expect(first[0]).toMatchObject({ status: 'translated', markup: '[hello]', provider: 'google' });
    await service.translateBatch([{ markup: 'hello' }], settings);
    expect(provider.translate).toHaveBeenCalledTimes(1);
  });

  it('skips texts without letters', async () => {
    const service = new TranslationService(new Map([['google', upper]]), noDetection);
    expect(await service.translateBatch([{ markup: '😀 123' }], settings)).toEqual([{ status: 'skipped', reason: 'no-text' }]);
  });

  it('skips the target language and "never translate" languages (local detection)', async () => {
    const detector: LanguageDetector = async (text) => ({ language: text.startsWith('Hallo') ? 'de' : 'ru', reliable: true });
    const service = new TranslationService(new Map([['google', upper]]), detector);
    const results = await service.translateBatch(
      [{ markup: 'Hallo zusammen' }, { markup: 'Привет всем' }],
      { ...settings, neverTranslate: ['ru'] },
    );
    expect(results).toEqual([
      { status: 'skipped', reason: 'target-language' },
      { status: 'skipped', reason: 'never-translate' },
    ]);
  });

  it('skips when the provider detects the target language', async () => {
    const provider = fakeProvider('google', async (texts) => texts.map((t) => ({ text: t, detectedLanguage: 'de' })));
    const service = new TranslationService(new Map([['google', provider]]), noDetection);
    expect(await service.translateBatch([{ markup: 'Guten Tag' }], settings)).toEqual([
      { status: 'skipped', reason: 'target-language' },
    ]);
  });

  it('falls back to the next provider on errors', async () => {
    const failing = fakeProvider('google', async () => {
      throw new ProviderError('rate-limit', 'too many requests');
    });
    const backup = fakeProvider('microsoft', async (texts) => texts.map((t) => ({ text: `ms:${t}` })));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const service = new TranslationService(new Map([['google', failing], ['microsoft', backup]]), noDetection);
    expect(await service.translateBatch([{ markup: 'hello' }], settings)).toEqual([
      { status: 'translated', markup: 'ms:hello', detectedLanguage: undefined, provider: 'microsoft' },
    ]);
  });

  it('reports an error if all providers fail', async () => {
    const failing = fakeProvider('google', async () => {
      throw new ProviderError('network', 'offline');
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const service = new TranslationService(new Map([['google', failing]]), noDetection);
    const [result] = await service.translateBatch([{ markup: 'hello' }], settings);
    expect(result).toMatchObject({ status: 'error' });
  });
});

describe('TranslationService: pauses and persistent cache', () => {
  const quick = { minRequestGapMs: 0, saveDelayMs: 10 };

  it('pauses a failing provider, uses the next one and tries again later', async () => {
    let time = 1000;
    const failing = fakeProvider('google', async () => {
      throw new ProviderError('rate-limit', 'too many requests', 20_000);
    });
    const backup = fakeProvider('microsoft', async (texts) => texts.map((t) => ({ text: `ms:${t}` })));
    const service = new TranslationService(new Map<ProviderId, TranslationProvider>([['google', failing], ['microsoft', backup]]), noDetection, {
      ...quick,
      now: () => time,
    });
    const first = await service.translateBatch([{ markup: 'one' }], settings);
    expect(first[0]).toMatchObject({ status: 'translated', provider: 'microsoft' });
    await service.translateBatch([{ markup: 'two' }], settings);
    expect(failing.translate).toHaveBeenCalledTimes(1); // paused: not asked again
    time += 21_000;
    await service.translateBatch([{ markup: 'three' }], settings);
    expect(failing.translate).toHaveBeenCalledTimes(2);
  });

  it('pauses longer after repeated failures but never longer than the maximum', async () => {
    let time = 0;
    const failing = fakeProvider('google', async () => {
      throw new ProviderError('network', 'down');
    });
    const service = new TranslationService(new Map<ProviderId, TranslationProvider>([['google', failing]]), noDetection, {
      ...quick,
      basePauseMs: 1000,
      maxPauseMs: 3000,
      now: () => time,
    });
    for (const advance of [0, 1001, 2001, 3001, 3001]) {
      time += advance;
      const [result] = await service.translateBatch([{ markup: `t${time}` }], { ...settings, providerOrder: ['google'] });
      expect(result!.status).toBe('error');
    }
    expect(failing.translate).toHaveBeenCalledTimes(5);
    const [paused] = await service.translateBatch([{ markup: 'again' }], { ...settings, providerOrder: ['google'] });
    expect(paused).toMatchObject({ status: 'error', message: expect.stringContaining('paused') });
  });

  it('passes the tab to the provider', async () => {
    const provider = fakeProvider('browser', async (texts) => texts.map((t) => ({ text: t })));
    const service = new TranslationService(new Map<ProviderId, TranslationProvider>([['browser', provider]]), noDetection, quick);
    await service.translateBatch([{ markup: 'hi there' }], { ...settings, providerOrder: ['browser'], tabId: 42 });
    expect(provider.translate).toHaveBeenCalledWith(['hi there'], expect.objectContaining({ tabId: 42 }));
  });

  it('keeps the cache between sessions and clears it on request', async () => {
    let saved: Array<[string, unknown]> = [];
    const store = {
      load: async () => saved as never,
      save: async (entries: unknown[]) => {
        saved = entries as Array<[string, unknown]>;
      },
      clear: async () => {
        saved = [];
      },
    };
    const make = () => {
      const provider = fakeProvider('google', async (texts) => texts.map((t) => ({ text: `[${t}]`, detectedLanguage: 'en' })));
      return { provider, service: new TranslationService(new Map([['google', provider]]), noDetection, { ...quick, store }) };
    };
    const first = make();
    await first.service.translateBatch([{ markup: 'hello' }], settings);
    await first.service.flushCache();
    expect(saved).toHaveLength(1);

    const second = make();
    const result = await second.service.translateBatch([{ markup: 'hello' }], settings);
    expect(result[0]).toMatchObject({ status: 'translated', markup: '[hello]' });
    expect(second.provider.translate).not.toHaveBeenCalled();

    await second.service.clearCache();
    expect(saved).toEqual([]);
    await second.service.translateBatch([{ markup: 'hello' }], settings);
    expect(second.provider.translate).toHaveBeenCalledTimes(1);
  });

  it('does not let the saved cache grow beyond its limit', async () => {
    const provider = fakeProvider('google', async (texts) => texts.map((t) => ({ text: `${t}${t}` })));
    const service = new TranslationService(new Map([['google', provider]]), noDetection, { ...quick, maxCacheChars: 100 });
    for (let i = 0; i < 20; i++) await service.translateBatch([{ markup: `message number ${i}` }], settings);
    await service.translateBatch([{ markup: 'message number 0' }], settings);
    expect(provider.translate).toHaveBeenCalledTimes(21); // the first entry was dropped
  });
});
