// What time it is by the server's clock. A save says when it was taken, and the later of two copies is the one to load (lib/save.ts); but
// they may come from two computers, and a clock that is wrong by an hour would have the older one win. So each goes by the one clock that
// all of them have in common, which every answer of the server tells.

/** how far off this computer's clock may be and still count as right: an answer takes a moment, and tells whole seconds (ms) */
const AS_GOOD_AS_RIGHT = 3000;

/** how far the server's clock is ahead of this computer's (ms) */
let ahead = 0;

/** Takes the time from an answer of the server's. */
export function hearTime(answer: { headers?: Pick<Headers, 'get'> } | null): void {
  const said = Date.parse(answer?.headers?.get('date') ?? '');
  if (Number.isNaN(said)) return;
  const off = said - Date.now();
  ahead = Math.abs(off) < AS_GOOD_AS_RIGHT ? 0 : off;
}

/** the time by it, as far as it has been heard (ms since the epoch) */
export const serverNow = (): number => Date.now() + ahead;
