import { describe, expect, it } from 'vitest';
import { isLanguageInList, isSameLanguage, languageFromBrowser, normalizeLanguage } from '@/utils/languages';

describe('languages', () => {
  it('normalizes codes', () => {
    expect(normalizeLanguage('de-AT')).toBe('de');
    expect(normalizeLanguage('EN_us')).toBe('en');
    expect(normalizeLanguage('iw')).toBe('he');
    expect(normalizeLanguage('zh')).toBe('zh-CN');
    expect(normalizeLanguage('zh-Hant')).toBe('zh-TW');
    expect(normalizeLanguage('zh-HK')).toBe('zh-TW');
    expect(normalizeLanguage('und')).toBe('');
    expect(normalizeLanguage(undefined)).toBe('');
  });

  it('compares languages', () => {
    expect(isSameLanguage('de', 'de-DE')).toBe(true);
    expect(isSameLanguage('zh-CN', 'zh-TW')).toBe(false);
    expect(isSameLanguage('', '')).toBe(false);
    expect(isLanguageInList('ru', ['uk', 'ru'])).toBe(true);
    expect(isLanguageInList('en', ['uk', 'ru'])).toBe(false);
  });

  it('derives the default target from the browser language', () => {
    expect(languageFromBrowser('de-AT')).toBe('de');
    expect(languageFromBrowser('')).toBe('en');
  });
});
