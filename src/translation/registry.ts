import type { ProviderId } from '@/utils/settings';
import { GoogleProvider } from './providers/google';
import { BrowserProvider, type AskTab } from './providers/browser';
import { MicrosoftProvider } from './providers/microsoft';
import type { TranslationProvider } from './providers/types';

/** All translation providers the background script knows about. */
export function createProviders(askTab: AskTab): Map<ProviderId, TranslationProvider> {
  return new Map<ProviderId, TranslationProvider>([
    ['google', new GoogleProvider()],
    ['microsoft', new MicrosoftProvider()],
    ['browser', new BrowserProvider(askTab)],
  ]);
}
