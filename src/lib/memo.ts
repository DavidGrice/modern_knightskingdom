// Three ways to work something out once and remember it.

/**
 * `make`, remembering its last answer for as long as it is asked about the very same things.
 *
 * For what is worked out from one of the store's lists and asked for far more often than the list changes: the store
 * never edits a list, it puts a new one in its place, so the same list always has the same answer. (Asked in turn
 * about two different lists, it remembers neither: give each asker its own.)
 */
export function memoLast<A extends readonly unknown[], R>(make: (...of: A) => R): (...of: A) => R {
  let last: { of: A; answer: R } | null = null;
  return (...of) => {
    if (!last || of.length !== last.of.length || of.some((one, i) => one !== last!.of[i])) last = { of, answer: make(...of) };
    return last.answer;
  };
}

/** `make`, remembering every answer it has given: for the few things there are of a kind (the worlds, the pieces of the
 *  catalogue), of which something is always the same. */
export function memoEach<K, R>(make: (of: K) => R): (of: K) => R {
  const known = new Map<K, R>();
  return (of) => {
    if (!known.has(of)) known.set(of, make(of));
    return known.get(of)!;
  };
}

/** `make`, remembering what it has said of a thing for as long as there is that thing: for what is worked out from one of the
 *  store's own (a placed piece, a villager), which the store never edits either. */
export function memoFor<K extends object, R>(make: (of: K) => R): (of: K) => R {
  const known = new WeakMap<K, { answer: R }>();
  return (of) => {
    let one = known.get(of);
    if (!one) known.set(of, one = { answer: make(of) });
    return one.answer;
  };
}
