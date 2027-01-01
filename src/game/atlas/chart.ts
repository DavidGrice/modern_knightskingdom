// All that the large map shows of the place the player is at: the whole of its land, who and what is marked there, what has a name,
// and where they are themselves. In a room that is the land its house stands on, and they are at the house.
import type { Box, Land } from '@/lib/land';
import { NAMED, type MapMark, type MapName } from '@/lib/mapMarks';
import { same } from '@/lib/same';
import { isOnTheWay } from '../combat';
import { playerState } from '../playerState';
import type { GameState } from '../store/gameStore';
import { mapHere, wholeOf } from './atlas';
import { marksHere } from './marks';
import { namesIn } from './names';

export interface Chart {
  readonly land: Land;
  /** all there is of that */
  readonly whole: Box;
  /** the later over the earlier */
  readonly marks: readonly MapMark[];
  /** what matters most first */
  readonly names: readonly MapName[];
  /** where the player is, and which way they look (radians, as a clock goes from the north) */
  readonly you: { readonly x: number; readonly z: number; readonly looks: number };
}

/** the names of what is on a pin, each with an id of its own: two horses may be out, and both are the player's */
function pinned(marks: readonly MapMark[]): MapName[] {
  const known = new Map<string, number>();
  return marks.flatMap(({ x, z, called }) => {
    if (!called) return [];
    const nth = (known.get(called.name) ?? 0) + 1;
    known.set(called.name, nth);
    return [{ id: `${called.name} ${nth}`, half: [0, 0] as const, ...called, x, z }];
  });
}

/** The map as it is now. What says the same on it as it `was` stays the very same thing: so one can ask as often as one likes, and
 *  only what is another is painted anew. On the way from one place to another it stays as it was. */
export function chartHere(state: GameState, was?: Chart): Chart {
  if (was && isOnTheWay()) return was;
  const house = state.interior === null ? undefined : state.buildings.find(({ id }) => id === state.interior);
  const st = state.interior === null ? state : { ...state, interior: null }, at = house ?? playerState;
  const map = mapHere(st, 'far', at), { x, z } = map.middle ?? at;
  /** (a foe is seen as far off as on the round map with its farther reach, and one who has been marked wherever he is) */
  const isSeen = (one: MapMark): boolean => one.as !== 'foe' || !!one.marked || Math.hypot(one.x - x, one.z - z) <= map.reach;
  const marks = marksHere(st, { x, z, reach: map.reach }).filter(isSeen);
  const names = [...namesIn(st), ...pinned(marks)].sort((a, b) => NAMED.indexOf(a.of) - NAMED.indexOf(b.of));
  const kept = <P extends keyof Chart>(part: P, now: Chart[P]): Chart[P] => (was && same(was[part], now) ? was[part] : now);
  return {
    land: map.land, whole: kept('whole', wholeOf(map, st.destination)), marks: kept('marks', marks), names: kept('names', names),
    you: kept('you', { x: at.x, z: at.z, looks: house ? 0 : -playerState.yaw }),
  };
}
