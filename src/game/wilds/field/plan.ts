// The First Builders' Field: whoever built the realm left their bricks lying here, and they were giants. The bricks stand half sunk in a
// meadow, round a court where people still work. On three stone tables there are riddles to be solved with a handful of bricks as large as
// people's are (riddles.ts), the last of them on top of one of the giants' own.
import { mulberry32, pickWith } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import { BRICK, BRICKS, lay, moved, pile, PLATES, small, TILES, type Area } from '../../brickwork/lay';
import type { Brick } from '../../data/builds';
import type { SetDown } from '../../data/dressing';
import { measured, type ModelFile } from '../../data/modelSizes';
import { NORTH, SOUTH, WEST } from '../../facing';
import { besideWays, grove, levelled, PLATE, smooth, strewn, STUD } from '../helpers';
import type { Giant, Heights, WildPlace } from '../types';
import { RIDDLES, RIDDLE_BY_ID, type RiddleId } from './riddles';

/** how many plates high the court lies, and how far it reaches (metres) */
export const COURT = { up: 25, r: 40 };
/** where one arrives, and the way there from the road */
export const ARRIVAL = { x: 61, z: 7 };
const WAY_IN = [[168, 20], [152, 24], [128, 21], [104, 11], [82, 6], [ARRIVAL.x, ARRIVAL.z]] as const;
const WAYS = [
  [[ARRIVAL.x, ARRIVAL.z], [46, 4], [30, 2], [13, 1]],
  [[-2, -12], [-1, -30], [6, -46], [20, -62], [28, -72]],
  [[-10, 14], [-22, 34], [-44, 58], [-70, 74]],
] as const;

// ---- the giants' bricks ----

/** weathered, but one sees what they were */
const RED = '#a34a3c', BLUE = '#47689b', YELLOW = '#c79f3d', WHITE = '#cfcabb', GREEN = '#56834e', GREY = '#85857e', DARK = '#5e6165';
const HUES = [RED, BLUE, YELLOW, WHITE, GREEN, GREY, GREY, DARK];
const KINDS: readonly ModelFile[] = [
  'basic/34_l300100', 'basic/34_l300100', 'basic/30_l300200', 'basic/26_l300300', 'basic/36_l245600', 'cylindrical/06_l394100', 'wedge/14_l303900', 'wedge/40_l303700', 'arches/00_l449000',
];
const highOf = (what: ModelFile, scale: number): number => measured(what)[1] * UNIT * scale;

/** the one that has a table on it: its top is so many plates high, it covers these studs, and steps lead up to it from the east */
export const HIGH_TABLE = { up: COURT.up + 7 * BRICK, area: { x: -86, z: -61, w: 36, d: 54 } as Area, steps: { x: -50, z: -40, w: 3, d: 10 } };
const PLATFORM: Giant = {
  what: 'basic/42_l235600', scale: 9, yaw: 0, worn: true, colour: BLUE,
  x: (HIGH_TABLE.area.x + HIGH_TABLE.area.w / 2) * STUD, z: (HIGH_TABLE.area.z + HIGH_TABLE.area.d / 2) * STUD, y: HIGH_TABLE.up * PLATE - highOf('basic/42_l235600', 9),
};
const TOWER = { x: 34, z: -78 }, WALL = { x: -34, z: -84, yaw: 1.36 };

const giant = (what: ModelFile, x: number, y: number, z: number, yaw: number, scale: number, colour: string): Giant => ({ what, x, y, z, yaw, scale, colour });
/** one on top of the other, each a little askew */
function heaped(x: number, z: number, y: number, scale: number, of: readonly (readonly [what: ModelFile, yaw: number, colour: string])[]): Giant[] {
  let up = y;
  return of.map(([what, yaw, colour]) => { const it = giant(what, x, up, z, yaw, scale, colour); up += highOf(what, scale); return it; });
}

function giants(groundY: Heights): Giant[] {
  const court = COURT.up * PLATE, those: Giant[] = [
    PLATFORM,
    // the first of all bricks, as they say, in the middle of the court
    giant('basic/34_l300100', 0, court - 0.7, 0, 0.35, 5, YELLOW),
    // round the court: the gate through which one comes, and what else still stands
    // (of two halves, each with its post to the outside)
    ...[0, Math.PI].map((yaw) => giant('arches/06_l233900', 31, court - 1, 2.4 - Math.cos(yaw) * 2.5 * STUD * 7, yaw, 7, GREY)),
    giant('basic/34_l300100', 20, court - 1.6, 23, 0.8, 8, RED),
    ...heaped(1, 31, court - 1.1, 7, [['basic/36_l245600', 1.5, WHITE], ['basic/26_l300300', 1.2, GREEN]]),
    ...heaped(-22, 23, court - 1, 7, [['cylindrical/06_l394100', 0, YELLOW], ['cylindrical/06_l394100', 0, GREY], ['cylindrical/06_l394100', 0, YELLOW]]),
    giant('wedge/40_l303700', -8, court - 0.9, -32, 1.8, 7, DARK),
    giant('arches/10_l330700', 19, court - 2.2, -24, -0.75, 8, RED),
    // the tower, which one sees from the road
    ...heaped(TOWER.x, TOWER.z, groundY(TOWER.x, TOWER.z) - 1.6, 9, [
      ['basic/34_l300100', 0.3, GREY], ['basic/34_l300100', 1.8, RED], ['basic/34_l300100', 0.2, WHITE], ['basic/30_l300200', 1.7, BLUE], ['basic/26_l300300', 0.5, YELLOW], ['cylindrical/06_l394100', 0, GREEN],
    ]),
  ];
  // the wall that they never finished: two courses of it, and a gap where nobody knows what was to be
  const [cos, sin] = [Math.cos(WALL.yaw), Math.sin(WALL.yaw)], foot = groundY(WALL.x, WALL.z) - 1.5, long = 6 * STUD * 8;
  for (const [course, at, colour] of [[0, -2, GREY], [0, -1, RED], [0, 0, GREY], [0, 1, WHITE], [0, 2, GREY], [1, -1.5, WHITE], [1, -0.5, GREY], [1, 1.5, RED]] as const) {
    those.push(giant('basic/36_l245600', WALL.x + sin * at * long, foot + course * highOf('basic/36_l245600', 8), WALL.z + cos * at * long, WALL.yaw, 8, colour));
  }
  // ...and all over the meadow whatever fell out of their pockets
  const isByAWay = besideWays([WAY_IN, ...WAYS], 11);
  for (const { x, z, rnd } of strewn(12, 144, 26, (sx, sz) => (
    Math.hypot(sx, sz) > 58 && !isByAWay(sx, sz) && Math.hypot(sx - TOWER.x, sz - TOWER.z) > 24 && Math.abs((sx - WALL.x) * cos - (sz - WALL.z) * sin) > 15 ? 0.5 : 0
  ))) {
    const what = pickWith(rnd, KINDS), scale = 3.5 + 4.5 * rnd();
    those.push(giant(what, x, groundY(x, z) - highOf(what, scale) * (0.25 + 0.4 * rnd()), z, rnd() * Math.PI, scale, pickWith(rnd, HUES)));
  }
  return those;
}

// ---- what people have laid ----

const STONE = ['#b9b5a6', '#aca897', '#c3bfb1'], PAVED = ['#9c998c', '#a8a598', '#918e82'], CUT = '#4a4c4e', LEG = '#8b887c';
/** a stone table: its middle and its foot, in studs and plates */
export const TABLES: Readonly<Record<RiddleId, { x: number; z: number; up: number }>> = {
  gate: { x: 32, z: 22, up: COURT.up + 1 }, tower: { x: -36, z: 20, up: COURT.up + 1 }, crown: { x: -68, z: -40, up: HIGH_TABLE.up },
};
/** how high the top of a table is over its foot (plates), and how much broader than its riddle to every side (studs) */
export const TABLE_HIGH = 2 * BRICK + 2, RIM = 2;
/** where the first stud of its riddle is, in studs from the middle of the field */
export const cornerOf = (id: RiddleId): { x: number; z: number } => {
  const { shape } = RIDDLE_BY_ID[id], { x, z } = TABLES[id];
  return { x: x - shape[0].length / 2, z: z - Math.ceil(shape.length / 2) };
};
function table(id: RiddleId, rnd: () => number): Brick[] {
  const { shape } = RIDDLE_BY_ID[id], { up } = TABLES[id], { x, z } = cornerOf(id), [w, d] = [shape[0].length, shape.length + (shape.length % 2)];
  const top: Area = { x: x - RIM, z: z - RIM, w: w + 2 * RIM, d: d + 2 * RIM }, isIn = (sx: number, sz: number): boolean => shape[sz - z]?.[sx - x] === 'X';
  return [
    ...[1, -1].flatMap((a) => [1, -1].flatMap((b) => pile('cylindrical/06_l394100', TABLES[id].x + a * (top.w / 2 - 2), top.z + top.d / 2 + b * (top.d / 2 - 2), up, 2, LEG))),
    ...lay(small(PLATES, 48), top, up + 2 * BRICK, STONE, rnd),
    ...lay(TILES, top, up + 2 * BRICK + 1, [STONE[2]], rnd, (sx, sz) => !isIn(sx, sz)), ...lay(TILES, top, up + 2 * BRICK + 1, [CUT], rnd, isIn),
  ];
}

/** how far the paving reaches (studs) */
const PAVING = 46;
const paving = (rnd: () => number): Brick[] => {
  const area = { x: -PAVING - 2, z: -PAVING - 2, w: 2 * PAVING + 4, d: 2 * PAVING + 4 };
  const far = (x: number, z: number): number => Math.hypot(x + 0.5, z + 0.5), isRing = (r: number): boolean => (r > 18 && r < 21) || (r > 40 && r < 43);
  // (it is old: a slab is missing here and there at its edge)
  const isThere = (x: number, z: number): boolean => far(x, z) < PAVING - 3 * (Math.sin(Math.atan2(z, x) * 7) + 1);
  return [...lay(TILES, area, COURT.up, PAVED, rnd, (x, z) => isThere(x, z) && !isRing(far(x, z))), ...lay(small(PLATES, 48), area, COURT.up, [DARK], rnd, (x, z) => isThere(x, z) && isRing(far(x, z)))];
};
/** seven steps up the side of the giants' blue brick, the last of them its own top */
const steps = (rnd: () => number): Brick[] => Array.from({ length: 6 }, (_, course) => {
  const { x, z, w, d } = HIGH_TABLE.steps;
  return lay(small(BRICKS, 16), { x, z, w: w * (6 - course), d }, COURT.up + course * BRICK, STONE, rnd, undefined, course % 2 === 1);
}).flat();
/** bricks as people use them, sorted into heaps beside the court */
const STACKS: readonly (readonly [x: number, z: number, colour: string, courses: number])[] = [[60, -28, RED, 3], [66, -34, BLUE, 2], [58, -40, YELLOW, 4], [70, -26, WHITE, 2]];

function bricks(): Brick[] {
  const rnd = mulberry32(77);
  return [
    ...paving(rnd), ...steps(rnd), ...RIDDLES.flatMap(({ id }) => table(id, rnd)),
    ...STACKS.flatMap(([x, z, colour, courses]) => Array.from({ length: courses }, (_, y) => moved(lay(small(BRICKS, 8), { x: -2, z: -2, w: 4, d: 4 }, y * BRICK, [colour], rnd), x, COURT.up, z)).flat()),
  ];
}

/** (the workshop of whoever looks after the field, by the way in) */
const DRESSING: readonly SetDown[] = [
  { what: 'tent', x: 24, z: -11, yaw: WEST, colour: '#8c4a3d' }, { what: 'crate', x: 20.5, z: -15.5, yaw: 0.4 }, { what: 'barrel', x: 19.2, z: -14.2 },
  { what: 'campfire', x: 17.5, z: -8 }, { what: 'bench', x: 17.5, z: -5.8, yaw: NORTH }, { what: 'bench', x: -23.6, z: -5, y: HIGH_TABLE.up * PLATE, yaw: SOUTH },
  { what: 'torch', x: 27.4, z: -5 }, { what: 'torch', x: 27.4, z: 10 }, { what: 'torch', x: -17, z: -8.4 }, { what: 'torch', x: -17, z: -16.4 }, { what: 'torch', x: 5, z: 14 },
];

export const FIELD: WildPlace = {
  shape: levelled([{ x: 0, z: 0, r: COURT.r, up: COURT.up, skirt: 20 }]),
  soil: (x, z) => {
    const r = Math.hypot(x, z), uneven = Math.sin(x * 0.31 + Math.sin(z * 0.2) * 2) * Math.cos(z * 0.27) * 5;
    return [[[0.33, 0.27, 0.13], 0.75 * smooth((36 + uneven - r) / 10)]];
  },
  fine: 2, bricks, giants,
  trees: () => {
    const isByAWay = besideWays([WAY_IN, ...WAYS], 8), those = giants(() => 0);
    return grove(5, 152, 12, 0.6, (x, z) => (
      Math.hypot(x, z) < 56 || isByAWay(x, z) || those.some((it) => Math.hypot(x - it.x, z - it.z) < 1.6 * it.scale + 3) ? 0 : 0.05 + 0.5 * smooth((Math.max(Math.abs(x), Math.abs(z)) - 100) / 60)
    ));
  },
  arrival: { ...ARRIVAL, yaw: Math.PI / 2 }, wayIn: WAY_IN, ways: WAYS,
  dressing: () => DRESSING,
  names: [
    { name: 'The court', of: 'place', x: 0, z: 0, halfX: PAVING * STUD, halfZ: PAVING * STUD }, { name: "The Giants' Tower", of: 'place', ...TOWER, halfX: 6, halfZ: 6 },
    { name: 'The unfinished wall', of: 'place', x: WALL.x, z: WALL.z, halfX: 40, halfZ: 6 },
  ],
  view: { turn: 0.5, down: 0.55, x: -2, y: 4, z: -14, wide: 132 },
};
