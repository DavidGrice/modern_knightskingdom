/**
 * `make`, remembering its last answer for as long as it is asked about the very same thing.
 *
 * For what is worked out from one of the store's lists and asked for far more often than the list changes: the store
 * never edits a list, it puts a new one in its place, so the same list always has the same answer. (Asked in turn
 * about two different lists, it remembers neither: give each asker its own.)
 */
export function memoLast<A, R>(make: (of: A) => R): (of: A) => R {
  let last: { of: A; answer: R } | null = null;
  return (of) => {
    if (!last || last.of !== of) last = { of, answer: make(of) };
    return last.answer;
  };
}
