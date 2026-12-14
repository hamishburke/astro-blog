/**
 * Validation for the book recommendation box on /reading.
 *
 * The box takes one free-text title from an anonymous visitor, and the handler
 * emails it to Hamish. Nothing is stored, so all this module does is bound and
 * clean the one field.
 */

export const MAX_RECOMMENDATION_LENGTH = 200;

/**
 * Returns the trimmed, whitespace-collapsed title, or `null` when there is
 * nothing usable: not a string, empty once trimmed, over the length limit, or
 * carrying control characters.
 */
export function cleanRecommendation(input: unknown): string | null {
  if (typeof input !== 'string') return null;

  const title = input.replace(/\s+/g, ' ').trim();
  if (title.length === 0 || title.length > MAX_RECOMMENDATION_LENGTH) return null;
  if (/[\x00-\x1f\x7f]/.test(title)) return null;

  return title;
}
