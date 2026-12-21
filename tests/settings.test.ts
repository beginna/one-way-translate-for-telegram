import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { DEFAULT_SETTINGS, getSettings, settingsItem } from '@/utils/settings';

describe('settings', () => {
  beforeEach(() => fakeBrowser.reset());

  it('uses the defaults when nothing was saved', async () => {
    const settings = await getSettings();
    expect(settings.enabled).toBe(true);
    expect(settings.targetLanguage).toBe('');
    expect(settings.providers.map((p) => p.id)).toEqual(['google', 'browser']);
  });

  it('drops services that no longer exist and adds new ones', async () => {
    await settingsItem.setValue({
      ...DEFAULT_SETTINGS,
      providers: [{ id: 'microsoft', enabled: true }, { id: 'google', enabled: false }],
    } as never);
    const settings = await getSettings();
    expect(settings.providers).toEqual([
      { id: 'google', enabled: false },
      { id: 'browser', enabled: true },
    ]);
  });

  it('fills in fields that an older version did not save', async () => {
    await settingsItem.setValue({ enabled: false, targetLanguage: 'de' } as never);
    const settings = await getSettings();
    expect(settings).toMatchObject({ enabled: false, targetLanguage: 'de', neverTranslate: [], disabledChats: [] });
    expect(settings.providers).toHaveLength(2);
  });
});
