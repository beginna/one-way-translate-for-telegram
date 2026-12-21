import { chunkTexts } from '../chunk';
import { ProviderError, type ProviderResult, type TranslateOptions, type TranslationProvider } from './types';

/**
 * Microsoft Translator through the free endpoint of the Edge browser.
 * It needs no API key, only a short-lived token from the Edge auth URL.
 */
export const MICROSOFT_AUTH_URL = 'https://edge.microsoft.com/translate/auth';
export const MICROSOFT_ENDPOINT = 'https://api-edge.cognitive.microsofttranslator.com/translate';

const MAX_CHARS_PER_REQUEST = 20_000;
const MAX_TEXTS_PER_REQUEST = 100;
/** The token is refreshed a bit before it runs out. */
const TOKEN_SAFETY_MS = 60_000;
const DEFAULT_TOKEN_LIFETIME_MS = 8 * 60_000;

/** Codes that differ from the ones used in this extension. */
const LANGUAGE_CODES: Record<string, string> = {
  'zh-CN': 'zh-Hans',
  'zh-TW': 'zh-Hant',
  no: 'nb',
  tl: 'fil',
  ku: 'ckb',
};

export function toMicrosoftLanguage(code: string): string {
  return LANGUAGE_CODES[code] ?? code;
}

/** Reads the expiry time (exp, in seconds) of a JWT token without checking it. */
export function tokenExpiry(token: string, now = Date.now()): number {
  try {
    const payload = token.split('.')[1];
    if (payload) {
      const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
      if (typeof json.exp === 'number') return json.exp * 1000;
    }
  } catch {
    // not a readable token: use the default lifetime
  }
  return now + DEFAULT_TOKEN_LIFETIME_MS;
}

interface MicrosoftItem {
  detectedLanguage?: { language?: string };
  translations?: Array<{ text?: string }>;
}

export function parseMicrosoftResponse(data: unknown, expectedCount: number): ProviderResult[] {
  if (!Array.isArray(data) || data.length !== expectedCount) {
    throw new ProviderError('bad-response', 'Microsoft: unexpected response');
  }
  return (data as MicrosoftItem[]).map((item) => {
    const text = item?.translations?.[0]?.text;
    if (typeof text !== 'string') throw new ProviderError('bad-response', 'Microsoft: result without text');
    return { text, detectedLanguage: item.detectedLanguage?.language };
  });
}

export class MicrosoftProvider implements TranslationProvider {
  readonly id = 'microsoft' as const;
  private token: { value: string; expires: number } | null = null;

  constructor(
    private readonly fetchFn: typeof fetch = (...args) => fetch(...args),
    private readonly now: () => number = () => Date.now(),
  ) {}

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async translate(texts: string[], options: TranslateOptions): Promise<ProviderResult[]> {
    const results: ProviderResult[] = new Array(texts.length);
    for (const batch of chunkTexts(texts, MAX_CHARS_PER_REQUEST, MAX_TEXTS_PER_REQUEST)) {
      const batchResults = await this.request(batch.map((index) => texts[index]!), options);
      batch.forEach((index, position) => {
        results[index] = batchResults[position]!;
      });
    }
    return results;
  }

  private async getToken(forceRefresh: boolean): Promise<string> {
    if (!forceRefresh && this.token && this.token.expires - TOKEN_SAFETY_MS > this.now()) return this.token.value;
    let response: Response;
    try {
      response = await this.fetchFn(MICROSOFT_AUTH_URL, { credentials: 'omit' });
    } catch (error) {
      throw new ProviderError('network', `Microsoft: token request failed (${String(error)})`);
    }
    if (response.status === 429) throw new ProviderError('rate-limit', 'Microsoft: token rate limited');
    if (!response.ok) throw new ProviderError('unavailable', `Microsoft: token HTTP ${response.status}`);
    const value = (await response.text()).trim();
    if (!value) throw new ProviderError('unavailable', 'Microsoft: empty token');
    this.token = { value, expires: tokenExpiry(value, this.now()) };
    return value;
  }

  private async request(texts: string[], options: TranslateOptions, retryWithNewToken = true): Promise<ProviderResult[]> {
    const url = new URL(MICROSOFT_ENDPOINT);
    url.search = new URLSearchParams({
      'api-version': '3.0',
      to: toMicrosoftLanguage(options.targetLanguage),
      textType: options.format,
    }).toString();

    let response: Response;
    try {
      response = await this.fetchFn(url.toString(), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${await this.getToken(false)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(texts.map((Text) => ({ Text }))),
        credentials: 'omit',
      });
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      throw new ProviderError('network', `Microsoft: network error (${String(error)})`);
    }

    if (response.status === 401 && retryWithNewToken) {
      await this.getToken(true);
      return this.request(texts, options, false);
    }
    if (response.status === 429 || response.status === 503) {
      const retryAfter = Number(response.headers.get('Retry-After'));
      throw new ProviderError(
        'rate-limit',
        `Microsoft: rate limited (HTTP ${response.status})`,
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined,
      );
    }
    if (!response.ok) throw new ProviderError('network', `Microsoft: HTTP ${response.status}`);

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new ProviderError('bad-response', 'Microsoft: invalid JSON');
    }
    return parseMicrosoftResponse(data, texts.length);
  }
}
