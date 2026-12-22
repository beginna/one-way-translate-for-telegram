import { storage } from '#imports';

/** Ids of the available translation providers. */
export type ProviderId = 'google' | 'browser';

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
  /** The user agreed to send Telegram text to the translation service. Nothing is sent before. */
  consent: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  targetLanguage: '',
  neverTranslate: [],
  providers: [
    { id: 'google', enabled: true },
    { id: 'browser', enabled: true },
  ],
  disabledChats: [],
  consent: false,
};

export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  fallback: DEFAULT_SETTINGS,
});

/**
 * Reads the settings and fills in defaults for missing fields. The provider list is
 * cleaned up: services that no longer exist (older versions saved more) are dropped
 * and new ones are added at the end.
 */
export async function getSettings(): Promise<Settings> {
  const settings = { ...DEFAULT_SETTINGS, ...(await settingsItem.getValue()) };
  const known = new Set(DEFAULT_SETTINGS.providers.map((p) => p.id));
  const saved = (Array.isArray(settings.providers) ? settings.providers : []).filter((p) => known.has(p?.id));
  const missing = DEFAULT_SETTINGS.providers.filter((d) => !saved.some((p) => p.id === d.id));
  return { ...settings, providers: [...saved, ...missing] };
}
