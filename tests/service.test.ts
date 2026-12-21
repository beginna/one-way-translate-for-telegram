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
