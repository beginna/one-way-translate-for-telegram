/**
 * Helpers for language codes (BCP 47 style, e.g. "de", "en-US", "zh-TW").
 * Translation services and browsers do not always use the same codes, so
 * everything goes through normalizeLanguage() before it is compared.
 */

/** Old or service-specific codes mapped to their standard form. */
const ALIASES: Record<string, string> = {
  iw: 'he', // Hebrew (Google)
  jw: 'jv', // Javanese (Google)
  in: 'id', // Indonesian (old ISO code)
  ji: 'yi', // Yiddish (old ISO code)
  nb: 'no', // Norwegian Bokmål
  fil: 'tl', // Filipino / Tagalog
};

const TRADITIONAL_CHINESE_REGIONS = new Set(['tw', 'hk', 'mo', 'hant']);

/**
 * Normalizes a language code: "de-AT" -> "de", "iw" -> "he",
 * "zh-Hant"/"zh-HK" -> "zh-TW", "zh"/"zh-Hans" -> "zh-CN".
 * Returns "" for empty or unknown ("und") codes.
 */
export function normalizeLanguage(code: string | null | undefined): string {
  if (!code) return '';
  const parts = code.trim().replace(/_/g, '-').toLowerCase().split('-');
  const primary = ALIASES[parts[0] ?? ''] ?? parts[0] ?? '';
  if (!primary || primary === 'und' || primary === 'auto') return '';
  if (primary === 'zh') {
    return parts.slice(1).some((part) => TRADITIONAL_CHINESE_REGIONS.has(part)) ? 'zh-TW' : 'zh-CN';
  }
  return primary;
}

/** True if two codes mean the same language (Chinese: same script). */
export function isSameLanguage(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeLanguage(a);
  const nb = normalizeLanguage(b);
  return na !== '' && na === nb;
}

/** True if `code` is one of the languages in `list`. */
export function isLanguageInList(code: string | null | undefined, list: readonly string[]): boolean {
  return list.some((entry) => isSameLanguage(code, entry));
}

/** The default target language, derived from the browser's UI language. */
export function languageFromBrowser(uiLanguage: string): string {
  return normalizeLanguage(uiLanguage) || 'en';
}
