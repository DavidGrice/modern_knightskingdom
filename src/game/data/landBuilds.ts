// What stands on the land, laid of the original's loose bricks (laying.ts): rocks to mine, what is left of a tree, a spring, a
// cairn, a dock, a ladder, and the posts and stones that mark something. The front is where z is greatest.
import { memoEach } from '@/lib/memo';
import { GRID_UNIT, UNIT } from '@/lib/scale';
import type { ResourceNodeState } from '../types';
import { PLATE_UNITS, STUD_UNITS, type Brick, type Build } from './builds';
import type { SocketKind } from './keep';
import { bricks, lay, plates, STONE, upTo, WATER, WOOD } from './laying';

/** bricks that fall to one side, two studs wide and deep: by how many bricks they are high, and how each is turned to fall to
 *  the back, the left, the front and the right */
const FALLS = [['wedge/14_l303900', [3, 0, 1, 2]], ['wedge/20_l367800', [0, 1, 2, 3]], ['wedge/26_l368400', [3, 0, 1, 2]]] as const;
/** ...those ways, in squares */
const WAYS = [[0, -1], [-1, 0], [0, 1], [1, 0]] as const;

/** A crag. `plan` tells for each square of two studs how many bricks high it is there, row by row from the back; nothing of it is
 *  higher than `top`. Each square falls to its lowest side, and is steepest where that is lowest. */
function crag(plan: readonly string[], shades: readonly string[], top = 9): Brick[] {
  const high = (x: number, z: number) => Math.min(top, Number(plan[z]?.[x] ?? 0));
  return plan.flatMap((row, z) => upTo(row.length).flatMap((x) => {
    const all = high(x, z), shade = (up: number) => shades[(3 * x + 5 * z + 2 * up) % shades.length];
    const round = WAYS.map(([dx, dz]) => high(x + dx, z + dz)), lowest = Math.min(...round);
    const falls = Math.max(0, Math.min(FALLS.length, all - lowest)), under = all - falls;
    const of = upTo(under).map((up) => lay('basic/26_l300300', 2 * x, 3 * up, 2 * z, shade(up)));
    if (!falls) return of;
    const [what, turns] = FALLS[falls - 1];
    // (its color is the square's own, so that a vein is seen in it as long as there is a rock)
    return [...of, lay(what, 2 * x, 3 * under, 2 * z, shade(0), turns[round.indexOf(lowest)])];
  }));
}

/** the rocks one can mine, from the smallest, and how often one has to strike them */
const ROCKS = [['42', '23'], ['020', '253', '132'], ['0210', '2532', '1643', '0221']], STRIKES = 4;
/** the stone about a vein of iron, and here and there the ore in it */
const ORE = ['#4c4a52', '#5a5862', '#44424a', '#8c4a24', '#55535c', '#4c4a52', '#5a5862', '#44424a', '#9c5428'];

const rockOf = memoEach((iron: boolean) => ROCKS.map((plan) => {
  const top = Math.max(...plan.join('').split('').map(Number));
  // (what is over that is struck off: a brick's height at a time)
  return upTo(STRIKES).map((struck): Build => ({ unit: UNIT, of: crag(plan, iron ? ORE : STONE, top - struck) }));
}));
/** A rock as it stands there now: how large it is goes by its `scale`, and every blow of a pickaxe takes off what was the
 *  highest of it. */
export function rockAt({ scale, variant, hitsLeft }: Pick<ResourceNodeState, 'scale' | 'variant' | 'hitsLeft'>): Build {
  const size = scale < 1.1 ? 0 : scale < 1.4 ? 1 : 2;
  return rockOf(variant === 'iron')[size][Math.min(STRIKES - 1, Math.max(0, STRIKES - hitsLeft))];
}
/** every rock there can be */
export const allRocks = (): Build[] => [false, true].flatMap((iron) => rockOf(iron).flat());

const BARK = WOOD[2], RINGS = '#b98d55';
/** what is left of a tree that was felled: its foot, between three roots */
export const STUMP: Build = { unit: UNIT, of: [
  lay('cylindrical/06_l394100', 2, 0, 0, BARK), ...upTo(2).flatMap((z) => plates('x', 2, 3, z, [2, RINGS])),
  lay('wedge/00_l304000', 0, 0, 0, BARK), lay('wedge/00_l304000', 4, 0, 1, BARK, 2), lay('wedge/00_l304000', 2, 0, 2, BARK, 1),
] };

/** where the brook springs: a crag, and water that falls from it in front */
export const SPRING: Build = { unit: UNIT, of: [
  ...crag(['2431', '3002'], STONE), ...[2, 4].map((x) => lay('wedge/20_l367800', x, 0, 2, WATER, 2)),
] };
/** how far such a brick slopes, in units: its foot in front is a lip that stands upright */
const LIP = 1.6, SLOPES = 6 * PLATE_UNITS - LIP;
/** the middle of that fall, how wide it is and how long, all in metres, and how far it leans back */
export const FALL = {
  y: (LIP + SLOPES / 2) * UNIT, z: 1.5 * STUD_UNITS * UNIT, wide: 4 * STUD_UNITS * UNIT, long: Math.hypot(SLOPES, STUD_UNITS) * UNIT, lean: Math.atan2(STUD_UNITS, SLOPES),
};

/** stones that somebody heaped up on a hilltop, one of them on its end */
export const CAIRN: Build = { unit: UNIT, of: [
  ...crag(['0110', '1331', '1231', '0110'], STONE), lay('basic/26_l300300', 3, 9, 3, STONE[2]), lay('slim/34_l303100', 2, 12, 2, STONE[0]),
  lay('cylindrical/06_l394100', 3, 13, 3, STONE[1]), lay('wedge/22_l368800', 3, 16, 3, STONE[2]),
] };

const [LIGHT, PALE, DARK] = STONE;
const HEAP: Build = { unit: GRID_UNIT, of: [
  ...plates('x', 2, 0, 0, [4, PALE], [2], [1, DARK]), ...bricks('x', 1, 0, 1, [2, DARK], [1], [4, LIGHT]), ...bricks('x', 0, 0, 2, [4, LIGHT], [2], [3, PALE]),
  ...bricks('x', 2, 0, 3, [6, DARK], [1], [1, LIGHT]), ...bricks('x', 0, 0, 4, [1, PALE], [2], [3, LIGHT], [1], [2, DARK]), ...bricks('x', 1, 0, 5, [4, PALE], [1], [3, DARK]),
  ...bricks('x', 3, 0, 6, [2, DARK], [1], [4, LIGHT]), ...plates('x', 0, 0, 7, [3, LIGHT], [2], [2, PALE]), ...plates('x', 2, 0, 8, [6, DARK]), ...plates('x', 5, 0, 9, [2, LIGHT]),
  ...plates('x', 4, 3, 3, [3, PALE]), ...plates('x', 1, 3, 5, [2, DARK]),
] };
/** What is left of a piece of a castle that was battered down, where nobody will raise it again: stones that lie about on the
 *  ground it took up, so low that whoever comes steps over them. */
export const RUBBLE: Readonly<Record<SocketKind, Build>> = {
  corner: HEAP, centre: HEAP,
  wall: { unit: GRID_UNIT, of: [
    ...plates('x', 1, 0, 0, [4, LIGHT], [3], [6, PALE], [2], [3, DARK]), ...bricks('x', 0, 0, 1, [1, DARK], [1], [4, PALE], [1], [2, LIGHT], [3], [3, PALE], [1], [4, LIGHT]),
    ...bricks('x', 1, 0, 2, [3, LIGHT], [1], [6, DARK], [1], [2, LIGHT], [2], [3, PALE]), ...bricks('x', 2, 0, 3, [4, PALE], [2], [3, LIGHT], [1], [4, DARK]),
    ...plates('x', 0, 0, 4, [3, DARK], [2], [4, LIGHT], [3], [2, PALE], [1], [4, DARK]), ...plates('x', 4, 0, 5, [2, PALE], [4], [1], [3, LIGHT]),
    ...plates('x', 3, 3, 1, [2, DARK]), ...plates('x', 6, 3, 2, [4, LIGHT]), ...plates('x', 13, 3, 3, [2, PALE]), ...plates('x', 1, 1, 4, [1, LIGHT]),
  ] },
};

const ROUND = 'cylindrical/00_l306200', CAP = 'cylindrical/04_l614100';
/** A dock: planks on a frame of beams, and at its far end two posts to tie a boat to. It runs out to the front. */
export const DOCK: Build = { unit: UNIT, of: [
  ...[0, 3].flatMap((x) => plates('z', x, 0, 0, [8, WOOD[2]])), ...[0, 7].flatMap((z) => plates('x', 1, 0, z, [2, WOOD[2]])),
  ...upTo(6).map((i) => lay('tiles/04_l243100', 0, 1, i + 1, WOOD[(2 * i) % 3])), ...[0, 7].map((z) => lay('tiles/02_l306900', 1, 1, z, WOOD[1])),
  ...[0, 3].flatMap((x) => [
    lay(CAP, x, 1, 0, WOOD[2]), ...upTo(2).map((i) => lay(ROUND, x, 1 + 3 * i, 7, WOOD[2])), lay(CAP, x, 7, 7, WOOD[0]),
  ]),
] };

/** how high the original's ladder is, up its siege stair, in plates: six rungs */
const LADDER = 15;
/** So many of them one on top of the other as it takes to get `height` metres up, and how high that is. (Each has the feet of
 *  the next one about its head, so that the rails go on.) */
export function laddersTo(height: number): { build: Build; high: number } {
  const high = LADDER * PLATE_UNITS * UNIT, many = Math.max(1, Math.ceil(height / high));
  return { build: laddered(many), high: many * high };
}
const laddered = memoEach((many: number): Build => (
  { unit: UNIT, of: upTo(many).map((i) => ({ what: 'buildings/oc6096-5#ladder', at: [0, LADDER * i, 0] })) }
));

/** a signpost at a crossroads: a board that points to the right, and one over it to the left, higher than anybody's head */
export const SIGN: Build = { unit: UNIT, of: [
  lay('slim/14_l302200', 1.5, 0, 0, STONE[1]), ...upTo(4).map((i) => lay(ROUND, 2, 1 + 3 * i, 0.5, WOOD[2])),
  ...bricks('x', 1, 13, 0.5, [2, WOOD[0]]), lay('wedge/00_l304000', 3, 13, 0.5, WOOD[0], 2),
  lay('wedge/00_l304000', 0, 16, 0.5, WOOD[1]), ...bricks('x', 2, 16, 0.5, [2, WOOD[1]]), lay(CAP, 2, 19, 0.5, WOOD[2]),
] };

/** a stone at the gate of a ground, and a stake by a plot: in color, or gray as long as the ground is not theirs */
export const boundaryStone = memoEach((theirs: boolean): Build => ({ unit: UNIT, of: [
  ...bricks('x', 0, 0, 0, [2, theirs ? '#8d8172' : STONE[2]]), ...bricks('x', 0, 3, 0, [2, theirs ? '#a19484' : STONE[1]]),
  lay('wedge/02_l304800', 0, 6, 0, theirs ? '#b3a693' : STONE[2]),
] }));
export const stake = memoEach((theirs: boolean): Build => ({ unit: UNIT, of: [
  ...upTo(2).map((i) => lay(ROUND, 0, 3 * i, 0, theirs ? WOOD[0] : STONE[2])), lay(CAP, 0, 6, 0, theirs ? '#b98d55' : STONE[1]),
] }));
/** a peg that a builder drives into the ground at each corner of what is to stand there */
export const PEG: Build = { unit: UNIT, of: [lay(CAP, 0, 0, 0, WOOD[1]), lay('cylindrical/02_l458900', 0, 1, 0, WOOD[0])] };

