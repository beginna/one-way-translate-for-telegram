/**
 * Splits a list of texts into batches so that one request does not get too
 * large. Each batch has at most `maxItems` texts and roughly `maxChars`
 * characters (a single longer text gets its own batch).
 * Returns the indices of the texts in each batch.
 */
export function chunkTexts(texts: readonly string[], maxChars: number, maxItems: number): number[][] {
  const batches: number[][] = [];
  let current: number[] = [];
  let currentChars = 0;

  texts.forEach((text, index) => {
    const tooLong = current.length > 0 && currentChars + text.length > maxChars;
    if (tooLong || current.length >= maxItems) {
      batches.push(current);
      current = [];
      currentChars = 0;
    }
    current.push(index);
    currentChars += text.length;
  });

  if (current.length > 0) batches.push(current);
  return batches;
}
