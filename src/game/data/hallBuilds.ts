// What stands in rooms and halls, and about them: a table, beds, what a throne is raised on, floors, rails, flagpoles, and the
// wall round a ring to fight in. The original has none of it, so it is laid here of its loose bricks (laying.ts). The front is
// where z is greatest.
import { memoEach } from '@/lib/memo';
import { UNIT } from '@/lib/scale';
import { BROWN, type Build } from './builds';
import { bricks, HAY, lay, plates, post, RED, SACK, STONE, upTo, WHITE, WOOD } from './laying';

/** three planks over two trestles, for four to eat at */
export const TABLE: Build = { unit: UNIT, of: [
  ...[1, 6].flatMap((z) => [...[0, 2].map((x) => lay('cylindrical/00_l306200', x, 0, z, WOOD[2])), ...plates('x', 0, 3, z, [3, WOOD[2]])]),
  ...upTo(3).map((x) => lay('tiles/08_l416200', x, 4, 0, WOOD[x % 2], 1)),
] };

/** straw to sleep on, with some of it heaped up, and a sack for a pillow */
export const STRAW_BED: Build = { unit: UNIT, of: [
  ...plates('z', 0, 0, 0, [6, HAY]), ...plates('z', 1, 0, 0, [3, '#cbb04a'], [3, HAY]), ...plates('z', 2, 0, 0, [6, '#e2d07a']),
  ...plates('x', 0, 1, 0, [3, SACK]), ...plates('x', 0, 1, 1, [3, SACK]), ...plates('z', 1, 1, 3, [2, '#e2d07a']), ...plates('z', 0, 1, 4, [1, '#cbb04a']),
] };

/** a bed for one, its head at the back: a pillow, a sheet turned down over a red blanket */
export const BED: Build = { unit: UNIT, of: [
  ...[0, 7].flatMap((z) => [0, 3].flatMap((x) => plates('z', x, 0, z, [2, WOOD[2]]))),
  lay('slim/38_l303500', 0, 1, 1, WOOD[1]), ...[1, 4].flatMap((up, i) => bricks('x', 0, up, 0, [4, WOOD[2 * i]])),
  ...[0, 2].map((x) => lay('slim/14_l302200', x, 2, 1, WHITE)), lay('slim/36_l303200', 0, 2, 3, RED),
  ...[1, 4, 6].flatMap((z) => [0, 2].map((x) => lay('tiles/10_l306800', x, 3, z, z === 1 ? WHITE : RED))),
  lay('tiles/04_l243100', 0, 3, 3, WHITE), lay('tiles/04_l243100', 0, 3, 8, RED),
] };

/** A bar to stand at, eight studs long: whoever keeps it is behind it, which is at the back. */
export const BAR: Build = { unit: UNIT, of: [
  ...upTo(2).flatMap((i) => bricks('x', 0, 3 * i, 1, ...(i ? [[4, WOOD[1]], [4, WOOD[0]]] as const : [[2, WOOD[0]], [4, WOOD[1]], [2, WOOD[0]]] as const))),
  ...[0, 7].flatMap((x) => post(x, 0, 0, 2, WOOD[2])), lay('slim/22_l303400', 0, 6, 0, WOOD[2], 1), ...upTo(2).map((z) => lay('tiles/08_l416200', 0, 7, z, WOOD[z])),
] };

/** A fireplace against a wall, eight studs wide: logs on the coals under an arch of stone, a shelf over it, and a hood that goes
 *  up under the ceiling. (Its flames: components/world/Fireplace.tsx.) */
export const FIREPLACE: Build = { unit: UNIT, of: [
  ...upTo(2).map((x) => lay('slim/16_l302100', 6 * x, 0, 0, STONE[1])), lay('slim/16_l302100', 2, 0, 0, STONE[2]), lay('slim/16_l302100', 4, 0, 0, STONE[2]),
  ...upTo(4).flatMap((i) => [
    ...bricks('x', 0, 1 + 3 * i, 0, ...(i % 2 ? [[8, STONE[0]]] as const : [[4, STONE[1]], [4, STONE[2]]] as const)),
    ...[0, 7].flatMap((x) => bricks('z', x, 1 + 3 * i, 1, [2, STONE[(i + x) % 3]])),
  ]),
  ...[1, 6].flatMap((x) => upTo(3).flatMap((i) => bricks('z', x, 1 + 3 * i, 1, [2, STONE[(i + x + 1) % 3]]))), lay('arches/08_l345500', 1, 10, 2, STONE[0], 1),
  lay('slim/22_l303400', 0, 13, 1, WOOD[2], 1), ...plates('x', 0, 13, 0, [8, WOOD[2]]),
  ...[0, 6].map((x) => lay('wedge/14_l303900', x, 14, 0, STONE[x / 6], x / 3)), lay('basic/34_l300100', 2, 14, 0, STONE[2], 1), lay('basic/34_l300100', 2, 17, 0, STONE[0], 1),
  lay('slim/18_l302000', 2, 1, 1, '#26211e', 1), lay('tiles/02_l306900', 2.5, 2, 1, WOOD[2]), lay('tiles/02_l306900', 3.5, 2, 2, WOOD[0]),
] };

/** what a throne is raised on: two courses of stone, and a red cloth down the middle */
export const DAIS: Build = { unit: UNIT, of: [
  ...[0, 16].map((x) => lay('slim/40_l303000', x, 0, 0, STONE[0])), ...[4, 10].map((x, i) => lay('slim/48_l303300', x, 0, 0, STONE[i + 1])),
  ...[0, 12].flatMap((x, i) => [...[0, 4].map((z) => lay('slim/38_l303500', x, 1, z, STONE[(z / 4 + i) % 3], 1)), lay('slim/22_l303400', x, 1, 8, STONE[2], 1)]),
  lay('slim/40_l303000', 8, 1, 0, RED),
] };

/** What the throne of the great hall is raised on: three broad steps, from which one sees all of its floor. A red cloth runs
 *  down the middle of them. */
export const GREAT_DAIS: Build = { unit: UNIT, of: [
  { up: 0, x: 0, deep: 13, row: [8, 3, 6, 3, 8] }, { up: 3, x: 3, deep: 10, row: [8, 6, 8] }, { up: 6, x: 6, deep: 7, row: [4, 1, 6, 1, 4] },
].flatMap(({ up, x, deep, row }) => upTo(deep).flatMap((z) => (
  bricks('x', x, up, z, ...row.map((long, i) => [long, i === (row.length - 1) / 2 ? RED : STONE[(z + i + up / 3) % 3]] as [2 | 3 | 4 | 6 | 8, string]))
))) };

/** A pillar of the great hall, against the wall behind it, twenty courses high: a round shaft on a square foot, and a square
 *  head that a beam rests on. */
export const PILLAR: Build = { unit: UNIT, of: [
  ...[0, 18, 19].flatMap((i) => [0, 2].map((z) => lay('basic/34_l300100', 0, 3 * i, z, i ? STONE[0] : STONE[2], 1))),
  ...upTo(17).flatMap((i) => [
    ...bricks('x', 0, 3 * (i + 1), 0, ...(i % 2 ? [[1, STONE[1]], [3, STONE[i % 3]]] as const : [[3, STONE[i % 3]], [1, STONE[1]]] as const)),
    lay('cylindrical/06_l394100', 1, 3 * (i + 1), 1, STONE[i % 2]),
  ]),
] };

/** the floor of a hall under the open sky: square flags of two colours on a course of stone */
export const HALL_FLOOR: Build = { unit: UNIT, of: [
  ...upTo(3).flatMap((i) => [lay('slim/40_l303000', 0, 0, 4 * i, STONE[i], 1), lay('slim/36_l303200', 10, 0, 4 * i, STONE[(i + 1) % 3], 1)]),
  ...upTo(6).flatMap((z) => upTo(8).map((x) => lay('tiles/10_l306800', 2 * x, 1, 2 * z, (x + z) % 2 ? STONE[1] : WOOD[1]))),
] };

/** the pole that a pennant flies from, whose own stands on it */
export const FLAGPOLE: Build = { unit: UNIT, of: [
  lay('cylindrical/04_l614100', 0, 0, 0, WOOD[2]), ...upTo(4).map((i) => lay('cylindrical/00_l306200', 0, 1 + 3 * i, 0, WOOD[i % 3])),
] };

/** a rail to lean things on, so many studs long */
export const railOf = memoEach((long: 4 | 5): Build => ({ unit: UNIT, of: [
  ...[0, long - 1].flatMap((x) => post(x, 0, 0, 2, WOOD[2])),
  ...plates('x', 0, 6, 0, [2, WOOD[0]], [long === 4 ? 2 : 3, WOOD[0]]),
  ...(long === 4 ? [] : [lay('tiles/00_l307000', 4, 7, 0, WOOD[1])]), lay('tiles/04_l243100', 0, 7, 0, WOOD[1]),
] }));

/** A length of the wall round a ring, a little higher than a man; */
export const RING_WALL: Build = { unit: UNIT, of: [
  ...upTo(4).flatMap((i) => bricks('x', 0, 3 * i, 0, ...(i % 2 ? [[2, STONE[1]], [3, STONE[(i + 1) % 3]]] as const : [[3, STONE[i % 3]], [2, STONE[(i + 1) % 3]]] as const))),
  lay('tiles/04_l243100', 0, 12, 0, BROWN), lay('tiles/00_l307000', 4, 12, 0, BROWN),
] };
const round = (high: number) => upTo(high).map((i) => lay('cylindrical/06_l394100', 0, 3 * i, 0, STONE[i % 3]));
/** ...the round pillar between two of them; */
export const RING_PILLAR: Build = { unit: UNIT, of: [...round(4), lay('cylindrical/08_l474000', 0, 12, 0, BROWN)] };
/** ...and a taller one with a broad round head, for a flag to stand on */
export const RING_POST: Build = { unit: UNIT, of: [...round(5), lay('cylindrical/16_l622200', -1, 15, -1, BROWN)] };

/** a flat stone before the end of a bridge */
export const SILL: Build = { unit: UNIT, of: upTo(2).map((z) => lay('tiles/06_l663600', 0, 0, z, STONE[2])) };
