import { storage } from '#imports';

/** Ids of the available translation providers. */
export type ProviderId = 'google' | 'microsoft' | 'browser';

export interface ProviderSetting {
  id: ProviderId;
  enabled: boolean;
}

/** User settings, stored in storage.sync (synced between the user's browsers). */
export interface Settings {
  /** Translation on/off for everything. */
  enabled: boolean;
  /** Target language code; "" means "use the browser language". */
  targetLanguage: string;
  /** Languages that are never translated. */
  neverTranslate: string[];
  /** Order of the fallback chain; disabled providers are skipped. */
  providers: ProviderSetting[];
  /** Chats where translation was switched off (chat ids). All other chats are on. */
  disabledChats: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  targetLanguage: '',
  neverTranslate: [],
  providers: [
    { id: 'google', enabled: true },
    { id: 'microsoft', enabled: false },
    { id: 'browser', enabled: true },
  ],
  disabledChats: [],
};

export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  fallback: DEFAULT_SETTINGS,
});

/** Reads the settings and fills in defaults for missing fields. */
export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await settingsItem.getValue()) };
}
