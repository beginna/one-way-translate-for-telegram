import type { ProviderId } from '@/utils/settings';
import { GoogleProvider } from './providers/google';
import type { TranslationProvider } from './providers/types';

/**
 * All translation providers the background script knows about.
 * Microsoft and the browser's own Translator API follow in milestone 5.
 */
export function createProviders(): Map<ProviderId, TranslationProvider> {
  return new Map<ProviderId, TranslationProvider>([['google', new GoogleProvider()]]);
}
