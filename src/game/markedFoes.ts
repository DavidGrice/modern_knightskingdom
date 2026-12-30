// The foes that are marked: the player has pointed them out to whoever fights beside them, or a scout to the player.
//
// Marking says WHOM to fight, the defenders' order (game/defenders.ts) how. A mark is seen for as long as it lasts: by the
// player as a line of light round the foe, through whatever stands between (components/world/markOverlay.ts), and on the
// map; and by the player's own side, who know where that foe is and go for them first. The player's marks are for all of
// these. A scout's is for the player's eyes alone.
//
// A leaf: whoever draws a foe, seeks one or shows one on a map asks `markOf`. The marks are told by the game's clock and
// need no frame of their own. The falling are nobody's mark, but only a foe himself says whether he falls: whoever asks
// about one has him at hand.
import { exposeDebug } from '@/lib/debugHooks';
import { gameClock } from './clock';
import { onSessionReset } from './store/sessionHooks';

export interface FoeMark {
  readonly by: 'player' | 'scout';
  /** the one the player looked at as they marked: whoever goes for one alone goes for this one */
  readonly focus: boolean;
  /** how much of it is there, 0 to 1: it comes up quickly and fades out at the end */
  readonly strength: number;
}

/** how long a mark lasts (seconds): the player's, and a scout's */
export const LASTS = { player: 15, scout: 8 } as const;
/** ...of which it comes up in the first, and fades in the last (seconds) */
const RISES = 0.15, FADES = 2.5;
/** how fast marking runs out over the land: whoever is far off lights up a moment later (metres a second) */
const RUNS = 100;

/** (its moments are ms of play) */
interface Kept { by: FoeMark['by']; focus: boolean; strength: number; from: number; until: number }

const marks = new Map<number, Kept>();
/** when the last of them is over */
let allOver = 0;

/** what is kept of a foe's mark; null once its time is over */
function kept(foeId: number): Kept | null {
  const mark = marks.get(foeId);
  if (!mark) return null;
  if (gameClock.now() < mark.until) return mark;
  marks.delete(foeId);
  return null;
}

/** The mark on a foe, by their id; null if they bear none, or none yet. (It is the same thing each time: what is to be known
 *  of it is to be read at once.) */
export function markOf(foeId: number): FoeMark | null {
  const mark = kept(foeId), now = gameClock.now();
  if (!mark || now < mark.from) return null;
  mark.strength = Math.min(1, (now - mark.from) / 1000 / RISES, (mark.until - now) / 1000 / FADES);
  return mark;
}

/** whether anybody may be marked at all: whoever would look through all the foes for it need not, as a rule */
export const anyMarks = (): boolean => gameClock.now() < allOver;

/** marks a foe, `after` so many seconds, for as long as such a mark lasts and `longer` */
function mark(foeId: number, by: FoeMark['by'], focus: boolean, after = 0, longer = 0): void {
  const now = gameClock.now(), strength = markOf(foeId)?.strength ?? 0, had = kept(foeId);
  // (one who shines already goes on doing so, from however bright they are; and one who is about to does not wait any longer)
  const from = strength ? now - strength * RISES * 1000 : Math.min(now + after * 1000, had?.from ?? Infinity);
  const until = now + (after + LASTS[by] + longer) * 1000;
  marks.set(foeId, { by, focus, strength, from, until });
  allOver = Math.max(allOver, until);
}

/** The player marks these foes, each so far from them (metres); one of them may be the one they look at, who is the focus from
 *  now on. Whoever else is marked stays so for as long as they would have. `longer`: seconds beyond what LASTS says
 *  (mosaic/gifts.ts's markPlus). Gives back whom the player had not marked yet. */
export function markFoes(found: readonly { id: number; far: number }[], focus: number | null, longer = 0): number[] {
  // (a mark whose time is over goes when it is asked about: of a foe who is gone, nobody asks any more)
  for (const id of [...marks.keys()]) {
    const had = kept(id);
    if (had && focus !== null) had.focus = false;
  }
  return found.filter(({ id, far }) => {
    const had = kept(id);
    mark(id, 'player', id === focus || !!had?.focus, far / RUNS, longer);
    return had?.by !== 'player';
  }).map(({ id }) => id);
}

/** A scout has sighted a foe and points them out to the player; it takes nothing from a mark of the player's own. */
export function scoutMark(foeId: number): void {
  if (kept(foeId)?.by !== 'player') mark(foeId, 'scout', false);
}

/** whether the player has marked this foe, so that their side goes for them */
export const pointedOut = (foeId: number): boolean => markOf(foeId)?.by === 'player';

/** Whom somebody goes for among `foes`, by what the player has marked: the one the player looked at if they are within `reach`,
 *  or else the nearest marked one that is; null, and it is for them to choose, where there is none. `far` says how far off a
 *  foe is. */
export function markedFoe<T extends { id: number }>(foes: readonly T[], far: (foe: T) => number, reach = Infinity): T | null {
  if (!anyMarks()) return null;
  let best: T | null = null, bestFar = Infinity;
  for (const foe of foes) {
    const mark = markOf(foe.id);
    if (mark?.by !== 'player') continue;
    const d = far(foe);
    if (d > reach) continue;
    if (mark.focus) return foe;
    if (d < bestFar) [best, bestFar] = [foe, d];
  }
  return best;
}

export function clearMarks(): void {
  marks.clear();
  allOver = 0;
}
onSessionReset(clearMarks);

/** What a mark is drawn in, wherever it is seen: for the one the player looked at, and for the others. (The second pair is for
 *  the color-blind.) */
export const markColours = (colourBlind: boolean): { focus: string; other: string } => (
  colourBlind ? { focus: '#f0e442', other: '#d55e00' } : { focus: '#ffc53d', other: '#ff5a2a' }
);

exposeDebug('__kkmarks', { markOf, marks });
