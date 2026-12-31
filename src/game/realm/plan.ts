// The realm: where each of its places lies on the one map, and how it is turned there.
//
// The homestead is in the middle. The original's eight worlds stand round it, each a valley in a ring of mountains with one pass
// through that; it is turned by quarters so that its pass looks home. Between them lie the places the game has laid itself, and
// all the rest is open country (country.ts), with the sea round that. Behind doors of their own, and not on the map, are the
// Crypt, the arena and Richard's six challenge grounds.
//
// Each place has a square of the map to itself, and no two of them meet: whoever is in it is in that place, and the open country
// is the homestead's. Its own land ends well within the square. What goes on from there to the edge is meadow that comes down to
// height 0 (missingGround.ts), and the country is at 0 where it meets it.
//
// In metres: x to the east, z to the south, from the middle of the homestead. A leaf: numbers in, numbers out.

/** a rectangle of the map */
export interface Box { x0: number; x1: number; z0: number; z1: number }

export interface Lot {
  /** where the middle of the place comes to lie */
  x: number;
  z: number;
  /** how many quarters it is turned, clockwise as the map is seen */
  quarters: 0 | 1 | 2 | 3;
  /** how far its square reaches from there, once it has been turned: to the east and the west, and to the north and the south */
  halfX: number;
  halfZ: number;
}
const lot = (x: number, z: number, halfX: number, halfZ = halfX, quarters: Lot['quarters'] = 0): Lot => ({ x, z, quarters, halfX, halfZ });

/** The places. Where the eight worlds lie follows from where they lay before they were joined, for whatever a player had built in
 *  one has been carried over to here (lib/saveSchema.ts): by whole steps of 14 m, which both grids he builds on go into. And all
 *  of the edges are on the country's own squares (country.ts's CELL). */
export const LOTS = {
  'template-01': lot(972, -904, 512, 472),
  'template-02': lot(1608, 132, 504, 512),
  'template-03': lot(1152, 1140, 512, 456),
  'template-04': lot(-1432, -1436, 664, 712),
  'template-05': lot(-800, 680, 520, 568, 2),
  'template-06': lot(-48, 1800, 504, 488, 1),
  'template-07': lot(-148, -1484, 576, 520, 3),
  'template-08': lot(-1828, -8, 464, 408),
  'queens-gardens': lot(40, 680, 200),
  'jewel-deeps': lot(-504, -712, 200),
  'builders-field': lot(-1016, -264, 168),
  'barrow-moor': lot(-1776, 832, 200),
  'hollow-wood': lot(1704, -760, 168),
  'amber-coast': lot(696, 1856, 200),
  'lantern-harbor': lot(1976, 896, 200),
  'ember-isle': lot(1656, -1976, 232),
} as const satisfies Record<string, Lot>;
export type RealmPlace = keyof typeof LOTS;

/** Those of them that lie in the open country as it is (wilds/): it goes on under them, with its hills and shores, and what they make of
 *  it ends at the edge of their square. */
const WILD: ReadonlySet<string> = new Set<RealmPlace>(['builders-field', 'barrow-moor', 'hollow-wood', 'amber-coast', 'lantern-harbor', 'ember-isle']);
export const isWild = (place: string | null | undefined): boolean => !!place && WILD.has(place);

/** as far as the homestead's own ground goes, each way: past it lies the open country */
export const HOME_REACH = 200;

const LOT_OF: Readonly<Record<string, Lot>> = LOTS;
/** the lot of a place, if it is on the map */
export const lotOf = (place: string | null | undefined): Lot | undefined => (place ? LOT_OF[place] : undefined);
/** whether one is in the realm there, and comes from there to every other place of it on foot: at home (null), out in the open
 *  country, which is the homestead's, or in a place that is on the map */
export const inRealm = (place: string | null | undefined): boolean => !place || place in LOT_OF;

export const boxOf = ({ x, z, halfX, halfZ }: Lot): Box => ({ x0: x - halfX, x1: x + halfX, z0: z - halfZ, z1: z + halfZ });
const BOXES = Object.entries(LOT_OF).map(([place, it]) => ({ place, ...boxOf(it) }));

/** how far a spot is within a box, or, below 0, outside of it (metres) */
export const depthIn = ({ x0, x1, z0, z1 }: Box, x: number, z: number): number => {
  const inX = Math.min(x - x0, x1 - x), inZ = Math.min(z - z0, z1 - z);
  return inX < 0 && inZ < 0 ? -Math.hypot(inX, inZ) : Math.min(inX, inZ);
};

/** The place whose square (x, z) is in; null for the homestead and the open country. */
export function placeOn(x: number, z: number): RealmPlace | null {
  for (const box of BOXES) if (x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1) return box.place as RealmPlace;
  return null;
}
/** how far (x, z) is from the square of a place; 0 within it */
export const farFrom = (place: string, x: number, z: number): number => Math.max(0, -depthIn(boxOf(LOT_OF[place]), x, z));
/** how far (x, z) is from the nearest of them, and 0 within one */
export function farFromAll(x: number, z: number): number {
  let least = Infinity;
  for (const box of BOXES) least = Math.min(least, -depthIn(box, x, z));
  return Math.max(0, least);
}

/** Somebody who goes on from `was` has to be so far past the edge of a square for it to be another place that they are in (metres):
 *  on the line itself they would be in one and then the other with every step. */
const LEEWAY = 4;
/** Which place whoever is at (x, z) is in, who was in `was` a moment ago. */
export function placeFrom(was: string | null, x: number, z: number): string | null {
  if (!inRealm(was) || (was && farFrom(was, x, z) < LEEWAY)) return was;
  const now = placeOn(x, z);
  return now && depthIn(boxOf(LOTS[now]), x, z) >= LEEWAY ? now : null;
}

/** a point told from the middle of something, after that has been turned so many quarters clockwise */
export function turned<T extends { x: number; z: number }>(p: T, quarters: number): T {
  let { x, z } = p;
  for (let i = 0; i < quarters; i++) [x, z] = [-z, x];
  return { ...p, x: x + 0, z: z + 0 }; // (never -0)
}
/** ...and the way somebody looks, or a thing stands, who was turned with it (facing.ts: it grows to the left) */
export function yawTurned(yaw: number, quarters: number): number {
  if (!quarters) return yaw;
  const by = yaw - quarters * (Math.PI / 2);
  return by <= -Math.PI ? by + 2 * Math.PI : by;
}
/** ...and a piece that is so many quarters to the left (types/world.ts's `rot`) */
export const rotTurned = (rot: number, quarters: number): 0 | 1 | 2 | 3 => ((((rot - quarters) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
