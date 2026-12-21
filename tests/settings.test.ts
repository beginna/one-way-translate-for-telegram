import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { DEFAULT_SETTINGS, getSettings, settingsItem } from '@/utils/settings';

describe('settings', () => {
  beforeEach(() => fakeBrowser.reset());

  it('uses the defaults when nothing was saved', async () => {
    const settings = await getSettings();
    expect(settings.enabled).toBe(true);
    expect(settings.targetLanguage).toBe('');
    expect(settings.providers.map((p) => p.id)).toEqual(['google', 'microsoft', 'browser']);
  });

  it('keeps the Microsoft translator off by default (its free endpoint no longer works)', () => {
    expect(DEFAULT_SETTINGS.providers.find((p) => p.id === 'microsoft')?.enabled).toBe(false);
  });

  it('fills in fields that an older version did not save', async () => {
    await settingsItem.setValue({ enabled: false, targetLanguage: 'de' } as never);
    const settings = await getSettings();
    expect(settings).toMatchObject({ enabled: false, targetLanguage: 'de', neverTranslate: [], disabledChats: [] });
    expect(settings.providers).toHaveLength(3);
  });
});
