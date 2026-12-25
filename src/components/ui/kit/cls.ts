/** Class names in one string, without those that do not hold: `cls('ui-btn', main && 'main')`. */
export const cls = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ');
