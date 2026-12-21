/** Where the translation cache is kept between browser sessions. */
export interface CacheStore<T> {
  load(): Promise<T[]>;
  save(entries: T[]): Promise<void>;
  clear(): Promise<void>;
}

const STORAGE_KEY = 'translationCache';

/** The cache lives in storage.local (not synced, because it can be large). */
export function createBrowserCacheStore<T>(): CacheStore<T> {
  return {
    async load() {
      const data = await browser.storage.local.get(STORAGE_KEY);
      const stored = data[STORAGE_KEY];
      return Array.isArray(stored) ? (stored as T[]) : [];
    },
    async save(entries) {
      await browser.storage.local.set({ [STORAGE_KEY]: entries });
    },
    async clear() {
      await browser.storage.local.remove(STORAGE_KEY);
    },
  };
}
