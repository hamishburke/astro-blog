/**
 * Refusals and input checks shared by the editor's routes. Every check throws
 * a `Refused`, which the handler turns into a JSON error.
 */

export class Refused extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

export type Fields = Record<string, unknown>;

export const ASSET = /^image-[a-f0-9]{40}-\d+x\d+-[a-z]+$/;
/** Array item keys: what Sanity makes, and what the page makes for new items. */
export const KEY = /^[A-Za-z0-9_-]{1,40}$/;

export const bad = (field: string): never => {
  throw new Refused(400, `invalid_${field}`);
};
export const object = (value: unknown, field: string): Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : bad(field);
export const list = (value: unknown, field: string, max = 200): unknown[] =>
  value === undefined ? [] : Array.isArray(value) && value.length <= max ? value : bad(field);
export const text = (value: unknown, field: string, max: number, required = false): string => {
  if (typeof value !== 'string' || value.length > max + 200) return bad(field);
  const clean = value.trim();
  if (clean.length > max) return bad(field);
  return required && !clean ? bad(field) : clean;
};
export const image = (ref: string) => ({ _type: 'image', asset: { _type: 'reference', _ref: ref } });
export const asset = (value: unknown, field: string): string => {
  const ref = text(value, field, 120, true);
  return ASSET.test(ref) ? ref : bad(field);
};
