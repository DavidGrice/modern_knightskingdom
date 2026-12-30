// Where one jousts at the Tourney Grounds: on the free sand west of the original's own stand and quintain (data/places.ts). The
// rail runs north and south there with a pennant at either end, and the course (course.ts) goes round both of them.
import { placeAt } from '../data/worlds';
import { sizeFor } from '../data/buildables/footprints';
import type { PlacedBuilding } from '../types';
import { ASIDE, HALF } from './course';

export const LISTS_WORLD = 'template-02';
/** the middle of the rail */
export const LISTS = placeAt(LISTS_WORLD, 'lists');

/** so much room a horse and its rider take up beside their way (metres) */
const ROOM = 1.4;

/** Whether anything of the player's stands in the way there: who claims these grounds may build where the horses would run. Then
 *  nobody jousts, and there is no rail. */
export const isListsClear = (buildings: readonly Pick<PlacedBuilding, 'type' | 'rot' | 'x' | 'z' | 'world'>[]): boolean => !buildings.some((b) => {
  if (b.world !== LISTS_WORLD) return false;
  const [wide, deep] = sizeFor(b.type, b.rot);
  return Math.abs(b.x - LISTS.x) < ASIDE + ROOM + wide / 2 && Math.abs(b.z - LISTS.z) < HALF + ASIDE + ROOM + deep / 2;
});
