/**
 * The browser's own translator (Translator and LanguageDetector API, runs on
 * the device). These APIs only exist in a page context, not in the background
 * script, so the background script asks the content script to do the work.
 * Chrome has them; Firefox does not offer them to extensions yet. They are
 * used as soon as they exist (feature detection).
 */

interface BrowserTranslatorApi {
  translate(text: string): Promise<string>;
}
interface BrowserTranslatorFactory {
  availability(options: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(options: { sourceLanguage: string; targetLanguage: string }): Promise<BrowserTranslatorApi>;
}
interface BrowserDetectorApi {
  detect(text: string): Promise<Array<{ detectedLanguage: string; confidence: number }>>;
}
interface BrowserDetectorFactory {
  availability(): Promise<string>;
  create(): Promise<BrowserDetectorApi>;
}

const scope = globalThis as unknown as { Translator?: BrowserTranslatorFactory; LanguageDetector?: BrowserDetectorFactory };

export function isBrowserTranslatorSupported(): boolean {
  return Boolean(scope.Translator && scope.LanguageDetector);
}

export interface BrowserTranslation {
  text: string;
  detectedLanguage: string;
}

let detectorPromise: Promise<BrowserDetectorApi> | undefined;
const translators = new Map<string, Promise<BrowserTranslatorApi>>();

async function getDetector(): Promise<BrowserDetectorApi> {
  const factory = scope.LanguageDetector!;
  if ((await factory.availability()) !== 'available') throw new Error('Language detector model is not downloaded');
  return (detectorPromise ??= factory.create());
}

function getTranslator(sourceLanguage: string, targetLanguage: string): Promise<BrowserTranslatorApi> {
  const key = `${sourceLanguage}>${targetLanguage}`;
  let translator = translators.get(key);
  if (!translator) {
    const factory = scope.Translator!;
    translator = (async () => {
      const availability = await factory.availability({ sourceLanguage, targetLanguage });
      if (availability !== 'available') {
        throw new Error(`Translator model ${sourceLanguage}->${targetLanguage} is ${availability}`);
      }
      return factory.create({ sourceLanguage, targetLanguage });
    })();
    translators.set(key, translator);
    translator.catch(() => translators.delete(key)); // try again next time
  }
  return translator;
}

/** Translates plain texts. Throws if the API or a needed language model is missing. */
export async function translateWithBrowser(texts: string[], targetLanguage: string): Promise<BrowserTranslation[]> {
  if (!isBrowserTranslatorSupported()) throw new Error('Translator API is not available in this browser');
  const detector = await getDetector();
  const results: BrowserTranslation[] = [];
  for (const text of texts) {
    const [best] = await detector.detect(text);
    const detected = best && best.confidence >= 0.5 ? best.detectedLanguage : '';
    if (!detected || detected === 'und') throw new Error('Language not recognised');
    if (detected.split('-')[0] === targetLanguage.split('-')[0]) {
      results.push({ text, detectedLanguage: detected });
      continue;
    }
    const translator = await getTranslator(detected, targetLanguage);
    results.push({ text: await translator.translate(text), detectedLanguage: detected });
  }
  return results;
}
