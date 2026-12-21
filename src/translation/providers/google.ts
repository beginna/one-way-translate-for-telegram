import { chunkTexts } from '../chunk';
import { ProviderError, type ProviderResult, type TranslateOptions, type TranslationProvider } from './types';

/**
 * Google Translate via the free "gtx" endpoint (no API key).
 * One POST request can contain many texts (one `q` parameter each) and
 * returns `[[translation, detectedLanguage], ...]`.
 */
export const GOOGLE_ENDPOINT = 'https://translate.googleapis.com/translate_a/t';

const MAX_CHARS_PER_REQUEST = 4500;
const MAX_TEXTS_PER_REQUEST = 50;

/** Google uses a few codes of its own. */
function toGoogleLanguage(code: string): string {
  if (code === 'he') return 'iw';
  if (code === 'jv') return 'jw';
  return code;
}

export function parseGoogleResponse(data: unknown, expectedCount: number): ProviderResult[] {
  if (!Array.isArray(data)) throw new ProviderError('bad-response', 'Google: unexpected response');
  // With a single text Google sometimes answers ["text", "lang"] instead of [["text", "lang"]].
  const entries: unknown[] =
    expectedCount === 1 && typeof data[0] === 'string' ? [data] : data;
  if (entries.length !== expectedCount) {
    throw new ProviderError('bad-response', `Google: expected ${expectedCount} results, got ${entries.length}`);
  }
  return entries.map((entry) => {
    if (typeof entry === 'string') return { text: entry };
    if (Array.isArray(entry) && typeof entry[0] === 'string') {
      return {
        text: entry[0],
        detectedLanguage: typeof entry[1] === 'string' ? entry[1] : undefined,
      };
    }
    throw new ProviderError('bad-response', 'Google: unexpected result entry');
  });
}

export class GoogleProvider implements TranslationProvider {
  readonly id = 'google' as const;

  constructor(private readonly fetchFn: typeof fetch = (...args) => fetch(...args)) {}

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

  private async request(texts: string[], options: TranslateOptions): Promise<ProviderResult[]> {
    const url = new URL(GOOGLE_ENDPOINT);
    url.search = new URLSearchParams({
      client: 'gtx',
      sl: 'auto',
      tl: toGoogleLanguage(options.targetLanguage),
      dj: '1',
      format: options.format,
    }).toString();

    const body = new URLSearchParams();
    for (const text of texts) body.append('q', text);

    let response: Response;
    try {
      response = await this.fetchFn(url.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: body.toString(),
        credentials: 'omit',
      });
    } catch (error) {
      throw new ProviderError('network', `Google: network error (${String(error)})`);
    }

    if (response.status === 429 || response.status === 503) {
      const retryAfter = Number(response.headers.get('Retry-After'));
      throw new ProviderError(
        'rate-limit',
        `Google: rate limited (HTTP ${response.status})`,
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined,
      );
    }
    if (!response.ok) throw new ProviderError('network', `Google: HTTP ${response.status}`);

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new ProviderError('bad-response', 'Google: invalid JSON');
    }
    return parseGoogleResponse(data, texts.length);
  }
}
