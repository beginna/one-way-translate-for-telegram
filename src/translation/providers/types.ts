import type { ProviderId } from '@/utils/settings';

/** Options for one translation request. */
export interface TranslateOptions {
  /** Target language code (normalized, e.g. "de", "zh-CN"). */
  targetLanguage: string;
  /** Texts are in the markup format from ../markup.ts. */
  format: 'html';
  /** Browser tab the request comes from (needed by providers that run inside the page). */
  tabId?: number;
}

export interface ProviderResult {
  /** Translated markup. */
  text: string;
  /** Source language detected by the service, if it reports one. */
  detectedLanguage?: string;
}

/**
 * Common interface for all translation services. To add a new service,
 * implement this interface and register it in ../registry.ts.
 */
export interface TranslationProvider {
  readonly id: ProviderId;
  /** False if the provider cannot be used right now (e.g. API missing). */
  isAvailable(): Promise<boolean>;
  /** Translates many texts at once. Results are in the same order. */
  translate(texts: string[], options: TranslateOptions): Promise<ProviderResult[]>;
}

export type ProviderErrorKind = 'rate-limit' | 'unavailable' | 'network' | 'bad-response';

/** Thrown by providers; the fallback chain then tries the next provider. */
export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    message: string,
    /** For rate limits: how long to wait before trying again (ms). */
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
