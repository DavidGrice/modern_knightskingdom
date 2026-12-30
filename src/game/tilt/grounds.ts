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

/** a stretch of ground about the middle of the rail: from where to where, x to the east and z to the south (metres) */
interface Ground { x: readonly [number, number]; z: readonly [number, number] }
/** the way of the two horses, and what lies about it as far as anything is set out there on a feast day (data/dressing.ts) */
const WAY: Ground = { x: [-ASIDE - ROOM, ASIDE + ROOM], z: [-HALF - ASIDE - ROOM, HALF + ASIDE + ROOM] };
export const ABOUT: Ground = { x: [-13.5, 5], z: [-20, 21.5] };

type Built = readonly Pick<PlacedBuilding, 'type' | 'rot' | 'x' | 'z' | 'world'>[];
const isFree = (buildings: Built, { x: [west, east], z: [north, south] }: Ground): boolean => !buildings.some((b) => {
  if (b.world !== LISTS_WORLD) return false;
  const [wide, deep] = sizeFor(b.type, b.rot), x = b.x - LISTS.x, z = b.z - LISTS.z;
  return x + wide / 2 > west && x - wide / 2 < east && z + deep / 2 > north && z - deep / 2 < south;
});

/** Whether anything of the player's stands in the way there: who claims these grounds may build where the horses would run. Then
 *  nobody jousts, and there is no rail. */
export const isListsClear = (buildings: Built): boolean => isFree(buildings, WAY);
/** ...and whether there is room beside it for all that a feast day brings */
export const isRoomBeside = (buildings: Built): boolean => isFree(buildings, ABOUT);
