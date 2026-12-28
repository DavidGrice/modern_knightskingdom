/** Whether two plain values say the same: numbers, words, and lists and records of them, however deep. (Two functions do only if
 *  they are one and the same.) */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const names = Object.keys(a);
  return names.length === Object.keys(b).length
    && names.every((name) => name in b && same((a as Record<string, unknown>)[name], (b as Record<string, unknown>)[name]));
}
