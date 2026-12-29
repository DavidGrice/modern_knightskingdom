/** `list` sorted out by what `of` says of each: whatever it says the same of is together, all in the order that they came in */
export function groupBy<T, K>(list: Iterable<T>, of: (one: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const one of list) {
    const key = of(one), others = groups.get(key);
    if (others) others.push(one);
    else groups.set(key, [one]);
  }
  return groups;
}
