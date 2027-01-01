// What only a city has, or only one of the three of them (data/phases.ts): a great church, the aqueduct that brings it water, a mine and
// a builder of engines. The original has none of it, so each is laid here brick by brick (laying.ts), its front where z is greatest.
import { UNIT } from '@/lib/scale';
import { layOut, PLATE_UNITS, STUD_UNITS, type Brick, type Build } from './builds';
import { board, bricks, lay, plates, post, steepRoof, STONE, upTo, WATER, WOOD } from './laying';

const TALL = 'windows_doors/00_l3004400', BEAM = WOOD[2];
const shift = (of: readonly Brick[], x: number, z: number): Brick[] => of.map((b) => ({ ...b, at: [b.at[0] + x, b.at[1], b.at[2] + z] as const }));

/** the pale stone of the church, what its windows are set in, and its slates */
const pale = (i: number): string => ['#cfcabb', '#c4bfb1', '#d8d3c5'][i % 3], TRIM = '#efe9da', SLATE = '#3f5f80', GOLD = '#d9a92e';
/** how long the nave is (studs), and how high the walls of its aisles and its own are (plates) */
const LONG = 24, AISLE = 22, NAVE = 46;
/** one of its two towers, six studs square: its walls to this height, with windows in front and to the outside, under a tall spire */
const TOWER = 63;
const WINDOWED = [8, 9, 10, 15, 16, 17], TOWER_WINDOWS = [24, 45];
const churchTower = (x: number, z: number, out: -1 | 1): Brick[] => {
  const side = out < 0 ? x : x + 5;
  return [
    ...upTo(TOWER / 3).flatMap((i) => {
      const up = 3 * i, band = i % 7 === 6, shade = (k: number): string => (band ? TRIM : pale(i + k)), isOpen = WINDOWED.includes(i);
      // (the long ones in front and behind, and to the sides, by turns)
      return [
        ...(isOpen ? bricks('x', x, up, z + 5, [2, shade(1)], [2], [2, shade(2)]) : bricks('x', x, up, z + 5, [6, shade(0)])), ...bricks('x', x, up, z, [6, shade(1)]),
        ...[x, x + 5].flatMap((at) => (isOpen && at === side ? bricks('z', at, up, z + 1, [1, shade(2)], [2], [1, shade(1)]) : bricks('z', at, up, z + 1, [4, shade(2)]))),
      ];
    }),
    ...TOWER_WINDOWS.flatMap((up) => [
      lay(TALL, x + 2, up, z + 5, TRIM, 1), ...plates('x', x + 2, up + 8, z + 5, [2, TRIM]), lay(TALL, side, up, z + 2, TRIM), ...plates('z', side, up + 8, z + 2, [2, TRIM]),
    ]),
    // the spire, on a floor that reaches over the walls by nothing
    lay('slim/44_l395800', x, TOWER, z, TRIM),
    ...([[0, 3], [3, 3], [3, 0], [0, 0]] as const).map(([a, b], t) => lay('wedge/46_l367500', x + a, TOWER + 1, z + b, SLATE, t)),
    ...([[0, 2], [2, 2], [2, 0], [0, 0]] as const).map(([a, b], t) => lay('wedge/28_l368500', x + 1 + a, TOWER + 4, z + 1 + b, SLATE, t)),
    lay('cylindrical/12_l603700', x + 2, TOWER + 13, z + 2, SLATE), lay('cylindrical/02_l458900', x + 2.5, TOWER + 23, z + 2.5, GOLD),
  ];
};
/** what fills it where nobody sees it: so many tall bricks on one another */
const stack = (x: number, z: number, high: number): Brick[] => upTo(high).map((i) => lay('basic/28_l3014500', x, 9 * i, z, BEAM));
/** A great church: a nave between two lower aisles, all with tall windows, buttresses to either side, and in front two towers with spires,
 *  and between those the doors under a row of windows. */
export const GREAT_CHURCH: Build = { unit: UNIT, of: [
  // the walls of the aisles, six windows in each
  ...[2, 17].flatMap((x) => [
    ...upTo(2).flatMap((i) => bricks('z', x, 3 * i, 0, ...(i % 2 ? [[4, STONE[0]], [8, STONE[1]], [8, STONE[2]], [4, STONE[1]]] as const : [[8, STONE[1]], [8, STONE[0]], [8, STONE[1]]] as const))),
    ...upTo(3).flatMap((i) => bricks('z', x, 6 + 3 * i, 0, [1, pale(i)], [2], ...upTo(5).flatMap((k) => [[2, pale(i + k)], [2]] as const), [1, pale(i + 1)])),
    ...upTo(6).flatMap((k) => [lay(TALL, x, 6, 1 + 4 * k, TRIM), ...plates('z', x, 14, 1 + 4 * k, [2, TRIM])]),
    ...upTo(2).flatMap((i) => bricks('z', x, 15 + 3 * i, 0, ...(i % 2 ? [[4, pale(1)], [8, pale(2)], [8, pale(0)], [4, pale(1)]] as const : [[8, pale(2)], [8, pale(1)], [8, pale(0)]] as const))), ...plates('z', x, 21, 0, [8, TRIM], [8, TRIM], [8, TRIM]),
  ]),
  // (their buttresses, between the windows)
  ...upTo(7).map((k) => Math.min(LONG - 1, Math.max(0, 4 * k - 1))).flatMap((z) => [lay('wedge/08_l446000', 0, 0, z, STONE[1]), lay('wedge/08_l446000', 18, 0, z, STONE[1], 2)]),
  // the walls of the nave, whose own windows look out over the roofs of the aisles
  ...[6, 13].flatMap((x) => [
    ...upTo(11).flatMap((i) => bricks('z', x, 3 * i, 0, ...(i % 2 ? [[4, pale(i)], [8, pale(i + 1)], [8, pale(i + 2)], [4, pale(i)]] as const : [[8, pale(i)], [8, pale(i + 1)], [8, pale(i)]] as const))),
    ...upTo(3).flatMap((i) => bricks('z', x, 33 + 3 * i, 0, [3, pale(i)], [2], [6, pale(i + 1)], [2], [6, pale(i + 2)], [2], [3, pale(i)])),
    ...[3, 11, 19].flatMap((z) => [lay(TALL, x, 33, z, TRIM), ...plates('z', x, 41, z, [2, TRIM])]), ...bricks('z', x, 42, 0, [8, pale(1)], [8, pale(0)], [8, pale(2)]), ...plates('z', x, 45, 0, [8, TRIM], [8, TRIM], [8, TRIM]),
  ]),
  // the back, with two windows behind the altar
  ...upTo(15).flatMap((i) => (i >= 5 && i <= 7 ? bricks('x', 7, 3 * i, 0, [1, pale(i)], [2], [2], [1, pale(i + 1)]) : bricks('x', 7, 3 * i, 0, [6, pale(i)]))), ...[8, 10].flatMap((x) => [lay(TALL, x, 15, 0, TRIM, 1), ...plates('x', x, 23, 0, [2, TRIM])]),
  ...plates('x', 7, 45, 0, [6, TRIM]), ...bricks('x', 8, NAVE, 0, [4, pale(0)]), ...bricks('x', 9, NAVE + 3, 0, [2, pale(1)]),
  ...[3, 14].flatMap((x) => [...upTo(7).flatMap((i) => bricks('x', x, 3 * i, 0, [3, pale(i + 1)])), ...plates('x', x, 21, 0, [3, TRIM])]), ...bricks('x', 4, AISLE, 0, [2, pale(2)]), ...bricks('x', 14, AISLE, 0, [2, pale(2)]),
  // the roofs: of the aisles against the nave, and its own
  ...upTo(3).flatMap((i) => upTo(3).flatMap((k) => [lay('wedge/44_l444500', 2 + i, AISLE + 3 * i, 8 * k, SLATE), lay('wedge/44_l444500', 16 - i, AISLE + 3 * i, 8 * k, SLATE, 2)])),
  ...shift(steepRoof(NAVE, [8, SLATE], [8, SLATE], [8, SLATE], [3, SLATE]), 6, 0),
  ...churchTower(0, LONG, -1), ...churchTower(14, LONG, 1),
  // (across the inside, that nobody is caught there when it goes up: testing/traps.ts)
  ...[1, 4, 7, 10, 13, 16, 19, 22, 24].flatMap((z) => stack(9, z, 5)), ...[6, 12].flatMap((x) => stack(x, 24, 4)), ...[3, 15].flatMap((x) => upTo(6).flatMap((k) => stack(x, 1 + 4 * k, 2))), ...[2, 16].flatMap((x) => stack(x, LONG + 2, 7)),
  // the front between the towers: the doors, the windows over them, and the gable
  ...upTo(14).flatMap((i) => (i < 5 || (i >= 8 && i <= 10) ? [] : bricks('x', 6, 3 * i, 27, [8, pale(i)]))), ...bricks('x', 7, 42, 27, [6, pale(2)]), ...[6, 13].flatMap((x) => [...bricks('z', x, 42, 24, [4, pale(x)]), ...plates('z', x, 45, 24, [3, TRIM])]),
  ...[6, 13].flatMap((x) => post(x, 24, 27, 3, TRIM)), ...[7, 9, 11].map((x) => lay(TALL, x, 24, 27, TRIM, 1)), ...plates('x', 7, 32, 27, [6, TRIM]),
  ...[6, 12].flatMap((x) => upTo(5).flatMap((i) => bricks('x', x, 3 * i, 27, [2, STONE[(i + x) % 3]]))), ...[8, 11].flatMap((x) => post(x, 0, 27, 3, TRIM)), lay('arches/04_l618200', 8, 9, 27, TRIM, 1), ...[9, 10].map((x) => board(x, 0, 26, x % 2 ? '#7d2020' : '#8c2a26')),
  ...bricks('x', 6, NAVE - 1, 27, [8, TRIM]), ...bricks('x', 7, NAVE + 2, 27, [6, pale(1)]), ...bricks('x', 8, NAVE + 5, 27, [4, pale(2)]), ...bricks('x', 9, NAVE + 8, 27, [2, TRIM]), lay('basic/00_l300500', 9.5, NAVE + 11, 27, GOLD), lay('cylindrical/02_l458900', 9.5, NAVE + 14, 27, GOLD),
] };
/** its doors, in the face of the wall, at half a man's height */
export const GREAT_CHURCH_DOOR = (() => {
  const [wide, , deep] = layOut(GREAT_CHURCH).size, stud = STUD_UNITS * UNIT;
  return { x: 10 * stud - wide / 2, y: 4.5 * PLATE_UNITS * UNIT, z: 28 * stud - deep / 2 };
})();

/** sandstone of the aqueduct, and how high its piers are (courses) */
const sand = (i: number): string => ['#c9c4b4', '#bdb8a9', '#d3cebf'][i % 3], PIER = 11;
const pier = (x: number, z: number): Brick[] => upTo(PIER).map((i) => lay('basic/34_l300100', x, 3 * i, z, sand(z + i), 1));
/** its channel, four studs wide, over so many studs from `z` on: the floor, the walls and the water between them */
const channel = (x: number, z: number, long: 8 | 2): Brick[] => [
  lay(long === 8 ? 'slim/38_l303500' : 'slim/18_l302000', x, 3 * PIER, z, sand(1), long === 8 ? 0 : 1),
  ...[0, 3].flatMap((a) => [...bricks('z', x + a, 3 * PIER + 1, z, [long, sand(a + z)]), ...plates('z', x + a, 3 * PIER + 4, z, [long, sand(2)])]),
  ...[1, 2].flatMap((a) => plates('z', x + a, 3 * PIER + 1, z, [long, a === 1 ? WATER : '#5aa0d0'])),
];
/** A length of an aqueduct, which goes from the back to the front over three arches. */
export const AQUEDUCT: Build = { unit: UNIT, of: [
  ...[0, 8, 16, 24].flatMap((z) => pier(0, z)),
  ...[2, 10, 18].flatMap((z) => [0, 3].map((x) => lay('arches/08_l345500', x, 3 * PIER - 3, z, sand(z), 0))),
  ...[0, 8, 16].flatMap((z) => channel(0, z, 8)), ...channel(0, 24, 2),
] };
/** ...and its end: from a spout on two last piers the water falls into a round basin. */
const POOL = ['..####..', '.#~~~~#.', '#~~~~~~#', '#~~~~~~#', '#~~~~~~#', '#~~~~~~#', '.#~~~~#.', '..####..'];
const SPOUT = { x: 2, from: 4 };
export const WATERFALL: Build = { unit: UNIT, of: [
  ...pier(SPOUT.x, 0), ...pier(SPOUT.x, 2), ...channel(SPOUT.x, 0, 2), ...channel(SPOUT.x, 2, 2),
  ...POOL.flatMap((row, z) => [...row].flatMap((what, x): Brick[] => (
    what === '#' ? upTo(2).map((i) => lay('basic/00_l300500', x, 3 * i, SPOUT.from + z, i ? sand(x) : STONE[(x + z) % 3])) : what === '~' ? [lay('slim/00_l302400', x, 0, SPOUT.from + z, (x + z) % 3 ? WATER : '#5aa0d0')] : []
  ))),
] };
/** where its water falls, from the middle of the piece: from so high, to so high, as wide as the spout; and the water in the basin */
export const FALLING = (() => {
  const [wide, , deep] = layOut(WATERFALL).size, stud = STUD_UNITS * UNIT, plate = PLATE_UNITS * UNIT;
  return { x: (SPOUT.x + 2) * stud - wide / 2, z: SPOUT.from * stud - deep / 2, top: (3 * PIER + 2) * plate, low: 4 * plate, wide: 2 * stud, pool: { x: 4 * stud - wide / 2, z: (SPOUT.from + 4) * stud - deep / 2, wide: 6.4 * stud } };
})();

/** A mine: a mound of rock with a way into it between timbers, rails before that, and a cart full of ore on them. */
const ROCK = ['#7a7670', '#6b6862', '#8a857c'], HEAP = [[12, 7], [12, 7], [12, 7], [12, 6], [10, 6], [10, 5], [8, 4], [6, 3]] as const;
export const MINE: Build = { unit: UNIT, of: [
  ...HEAP.flatMap(([wide, deep], i) => {
    const from = (12 - wide) / 2, shade = (k: number): string => ROCK[(i + k) % 3];
    // (the way in is two studs wide and as deep as the first of its walls)
    return upTo(deep).flatMap((z) => {
      if (z > 0 && z < deep - 1 && i < HEAP.length - 1) return [...bricks('x', from, 3 * i, z, [2, shade(z)]), ...bricks('x', 10 - from, 3 * i, z, [2, shade(z + 1)])];
      const isWay = i < 5 && z === deep - 1;
      return isWay ? [...bricks('x', from, 3 * i, z, [wide === 12 ? 4 : 3, shade(z)]), ...bricks('x', 8, 3 * i, z, [wide === 12 ? 4 : 3, shade(z + 2)])] : bricks('x', from, 3 * i, z, ...(wide === 12 ? [[6, shade(z)], [6, shade(z + 1)]] as const : wide === 10 ? [[6, shade(z)], [4, shade(z + 1)]] as const : wide === 8 ? [[4, shade(z)], [4, shade(z + 1)]] as const : [[6, shade(z)]] as const));
    });
  }),
  ...[3, 7].flatMap((x) => stack(x, 2, 2)), ...stack(5, 4, 1), // (that nobody is caught in it: testing/traps.ts)
  // the timbers of the way in
  ...[4, 7].flatMap((x) => post(x, 0, 7, 4, WOOD[1])), ...bricks('x', 3, 12, 7, [6, WOOD[0]]), lay('cylindrical/00_l306200', 3, 9, 7, '#e0b83a'),
  // rails on their sleepers, and the cart
  ...[8, 10].flatMap((z) => plates('x', 4, 0, z, [4, WOOD[2]])), ...[4, 7].flatMap((x) => plates('z', x, 1, 8, [4, '#5a5a60'])),
  lay('slim/18_l302000', 4, 2, 9, '#4a4a50', 1), ...[9, 10].flatMap((z) => bricks('x', 4, 3, z, [1, WOOD[1]], [2, '#8a5a3c'], [1, WOOD[1]])), ...[5, 6].map((x) => lay('cylindrical/00_l306200', x, 6, 9 + (x % 2), ROCK[x % 3])),
] };

/** Where engines of war are built: a roof on posts over a bench, and under it wheels, timber and the arm of a catapult. */
export const ENGINE_YARD: Build = { unit: UNIT, of: [
  ...[0, 7].flatMap((x) => [0, 6, 13].flatMap((z) => [lay('basic/00_l300500', x, 0, z, STONE[2]), ...post(x, 3, z, 5, BEAM)])), ...[0, 7].flatMap((x) => [...plates('z', x, 18, 0, [8, WOOD[0]], [6, WOOD[1]])]), ...[0, 13].flatMap((z) => plates('x', 1, 18, z, [6, WOOD[1]])),
  ...steepRoof(19, [8, '#6b4a34'], [2, '#7a5540'], [4, '#6b4a34']),
  // the bench at the back, with what lies on it
  ...[1, 6].flatMap((x) => bricks('z', x, 0, 1, [2, WOOD[1]])), ...[1, 2].flatMap((z) => plates('x', 1, 3, z, [6, WOOD[0]])), lay('cylindrical/00_l306200', 2, 4, 1, '#7f7f85'), ...bricks('x', 4, 4, 1, [2, '#8f8f95']),
  // timber in a heap, and two wheels on one another
  ...upTo(2).flatMap((i) => [1, 2].flatMap((x) => bricks('z', x, 3 * i, 5, [6, WOOD[(x + i) % 3]]))), ...upTo(2).map((i) => lay('cylindrical/14_l257700', 3.5, 3 * i, 8, i ? WOOD[0] : WOOD[2])),
] };
