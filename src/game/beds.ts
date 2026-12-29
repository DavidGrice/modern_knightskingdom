// Where the people of the homestead and of the settlements sleep: each in a bed of their own out in the open, or better, in a
// hut of their own, which has one in it. Whose it is stands in the piece's `owner` (slices/villagerSlice.ts's claimBed).
import { UNIT } from '@/lib/scale';
import { BUILDABLE_BY_ID, spotOnPiece, standsAt } from './data/buildables';
import { sizeOf } from './data/dressing';
import { INTERIORS, pocketFor } from './data/interiors';
import { livesIn } from './data/villagers';
import { inWorld, isBuilt, isHomeBuilding, type PlacedBuilding, type Villager } from './types';

/** whether somebody sleeps in it, once it is built */
export const isBed = ({ type }: Pick<PlacedBuilding, 'type'>): boolean => !!BUILDABLE_BY_ID[type]?.sleeps;
/** ...and whether that is a house, so that whoever sleeps in it is indoors */
export const isHut = (b: Pick<PlacedBuilding, 'type'>): boolean => isBed(b) && !!INTERIORS[b.type];

/** for how many of the homestead's own people there is somewhere to sleep */
export const bedsAtHome = (buildings: readonly PlacedBuilding[]): number => (
  buildings.filter((b) => isBed(b) && isHomeBuilding(b) && isBuilt(b)).length
);

/** The bed that somebody lies down in tonight: their own hut, or else the first free one, before a bed in the open, their own
 *  or else the first free one; null if there is none for them. The guards do without a hut. They rest by a bed in the open,
 *  from where they see who comes (components/world/Defenders.tsx).
 *
 *  A bed whose owner does not live by it is free: settlers were given the homestead's beds once, and so was a test villager who
 *  was never on the roster. */
export function bedFor(who: Villager, { buildings, villagers }: { buildings: readonly PlacedBuilding[]; villagers: readonly Villager[] }): PlacedBuilding | null {
  const world = livesIn(who);
  const mayHave = (v: Villager, b: PlacedBuilding) => livesIn(v) === world && !(isHut(b) && v.job === 'defender');
  const beds = buildings.filter((b) => isBed(b) && isBuilt(b) && inWorld(b, world) && mayHave(who, b));
  const own = beds.find((b) => b.owner === who.id);
  const isFree = (b: PlacedBuilding) => !villagers.some((v) => v.id === b.owner && mayHave(v, b));
  return (own && isHut(own) ? own : beds.find((b) => isHut(b) && isFree(b))) ?? own ?? beds.find(isFree) ?? null;
}

/** how high the mattress of a bed is (components/world/Handmade.tsx's Bed), and half of how thick somebody is who lies on it */
const MATTRESS = 0.61, HALF_THICK = 0.17;
/** how tall they are with something on their head, and what is left free of a long bed at that end (metres) */
const LONG = 44 * UNIT, FREE = 0.2;

/** Where somebody lies in the bed `b`, or on the straw in the hut that it is: where the soles of their feet are, in the middle
 *  of how thick they are, and how the bed is turned. They lie on their back with their head to the back of it. */
export function lyingIn(b: PlacedBuilding): { x: number; y: number; z: number; turn: number } {
  const straw = isHut(b) && INTERIORS[b.type].furniture.find(({ what }) => what === 'pallet');
  const [, high, deep] = straw ? sizeOf('pallet') : BUILDABLE_BY_ID[b.type].size;
  const feet = LONG + Math.min(FREE, (deep - LONG) / 2) - deep / 2, y = (straw ? high : MATTRESS) + HALF_THICK;
  if (!straw) {
    const at = standsAt(b);
    return { ...spotOnPiece(at, { x: 0, y, z: feet }), turn: at.turn };
  }
  const room = pocketFor(b.type, b.id), { x, z, yaw: turn = 0 } = straw;
  return { ...spotOnPiece({ x: room.x + x, y: 0, z: room.z + z, turn, scale: 1 }, { x: 0, y, z: feet }), turn };
}
