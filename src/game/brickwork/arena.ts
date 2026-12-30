// The Endless Arena (game/arena.ts), laid of the original's loose bricks: a round floor, the wall round it with a tower in it
// every now and then, and in the Burning Ring pools of lava. Each of the four rings has colours of its own. All of it is told
// about the middle of the arena, its south where a turn is 0. (The gate in the wall is the catalogue's gatehouse.)
import { memoEach } from '@/lib/memo';
import { mulberry32 } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import type { ArenaEnvId } from '../arena';
import { BUILDABLE_BY_ID } from '../data/buildables';
import type { Brick, Build } from '../data/builds';
import { flagOn, type SetDown } from '../data/dressing';
import { BLUE, lay as set, plates, RED, upTo, WHITE } from '../data/laying';
import { PLAYER_RADIUS } from '../data/world';
import { ARENA_RADIUS } from '../data/worlds';
import { farFrom, PLATE, roundFloor, STUD, type Colours } from './floors';
import { BRICK, lay, PLATES, small, TILES } from './lay';

interface Look { floor: Colours; wall: Colours; flag: string }
const LOOKS: Readonly<Record<ArenaEnvId, Look>> = {
  earth: { floor: ['#6b5a3d', '#756345', '#615136'], wall: ['#6b6b72', '#77777e', '#5e5e65'], flag: RED },
  water: { floor: ['#3d6b7a', '#457786', '#355f6d'], wall: ['#4a5a63', '#54656f', '#404f57'], flag: BLUE },
  snow: { floor: ['#dfe6ea', '#eef2f4', '#cfd8de'], wall: ['#7a828c', '#89919b', '#6c747d'], flag: WHITE },
  lava: { floor: ['#3a2018', '#45281e', '#301a13'], wall: ['#5c2c1a', '#693522', '#4e2415'], flag: '#e07a1f' },
};

/** so far out nobody comes (data/worlds.ts) */
export const EDGE = ARENA_RADIUS + PLAYER_RADIUS;

/* ---------- the wall ---------- */
/** a piece of it: so many studs long and thick, and so many courses high */
const [LONG, THICK, HIGH] = [8, 2, 9];
/** a tower, so many studs from its middle to its side: it looks out of the wall by three of them on either side */
const [ROUND, UP] = [4, 12];
/** ...and both from above, for whoever draws a map: how long and thick a piece is, and how broad a tower */
export const WALL_STUDS = { long: LONG, thick: THICK, tower: 2 * ROUND } as const;
/** how far from the middle the inner side of the wall is (metres), where two pieces of it meet */
export const FACE = EDGE + (2 * ROUND - THICK) / 2 * STUD;
const GATE = BUILDABLE_BY_ID.gatehouse.size;

/** the angle on either side of the south that the gate takes, how many pieces of wall go round from there, each at an angle of
 *  its own, and a tower after so many of them */
const [HALF, EVERY] = [Math.asin(GATE[0] / 2 / FACE), 7];
const PIECES = EVERY * Math.ceil((2 * (Math.PI - HALF) * FACE) / (LONG * STUD) / EVERY), STEP = 2 * (Math.PI - HALF) / PIECES;

const out = (angle: number, far: number) => ({ x: Math.sin(angle) * far, z: Math.cos(angle) * far, yaw: angle, scale: 1 });
/** how many ways there are to lay a piece of it, so that not each is like the one beside it; and where those of each are */
const WAYS = 3;
export const WALLS = upTo(WAYS).map((way) => upTo(PIECES).filter((i) => i % WAYS === way).map((i) => (
  out(HALF + (i + 0.5) * STEP, FACE * Math.cos(STEP / 2) + THICK / 2 * STUD)
)));
export const TOWERS = upTo(PIECES / EVERY - 1).map((i) => out(HALF + (i + 1) * EVERY * STEP, EDGE + ROUND * STUD));
/** ...and the gate */
export const GATE_AT = out(0, EDGE + GATE[2] / 2);

const BRICK_4 = 'basic/34_l300100', BRICK_2 = 'basic/26_l300300', QUARTER = 'cylindrical/14_l257700';

/** A piece of the wall, its outer side in front: a battlement there, and a way for a guard behind it. */
const wallOf = ({ wall }: Look, way: number): Build => {
  const rnd = mulberry32(way + 1), any = () => wall[Math.floor(rnd() * wall.length)];
  return { unit: UNIT, of: [
    ...upTo(HIGH).flatMap((i): Brick[] => (i % 2
      ? [set(BRICK_2, 0, i * BRICK, 0, any()), set(BRICK_4, 2, i * BRICK, 0, any(), 1), set(BRICK_2, 6, i * BRICK, 0, any())]
      : [set(BRICK_4, 0, i * BRICK, 0, any(), 1), set(BRICK_4, 4, i * BRICK, 0, any(), 1)])),
    set('tiles/08_l416200', 0, HIGH * BRICK, 0, wall[2]), ...plates('x', 0, HIGH * BRICK, 1, [8, wall[2]]),
    ...[1, 5].map((x) => set('basic/04_l300400', x, HIGH * BRICK + 1, 1, any(), 1)),
  ] };
};
/** A tower, as round as four quarters of a circle are, with merlons on its four sides. */
const towerOf = ({ wall }: Look): Build => ({ unit: UNIT, of: [
  ...upTo(UP).flatMap((i) => [[ROUND, 0], [0, 0], [0, ROUND], [ROUND, ROUND]].map(([x, z], turn) => set(QUARTER, x, i * BRICK, z, wall[i === UP - 1 ? 2 : (i + turn) % 2], turn))),
  ...[[3, 0], [3, 6], [0, 3], [6, 3]].map(([x, z]) => set(BRICK_2, x, UP * BRICK, z, wall[0])),
] });
export const buildsOf = memoEach((ring: ArenaEnvId) => ({ walls: upTo(WAYS).map((way) => wallOf(LOOKS[ring], way)), tower: towerOf(LOOKS[ring]) }));

/** a flag on every tower, and a fire on the wall half way from each to the next */
export const ONTO_THE_WALL = memoEach((ring: ArenaEnvId): SetDown[] => [
  ...TOWERS.map(({ x, z }) => flagOn(x, z, UP * BRICK * PLATE, LOOKS[ring].flag)),
  ...upTo(PIECES / EVERY).map((i): SetDown => ({ what: 'torch', ...out(HALF + (i + 0.5) * EVERY * STEP, FACE + STUD / 2), y: (HIGH * BRICK + 1) * PLATE })),
]);

/* ---------- the floor ---------- */
/** the pools of the Burning Ring, by the spot of their middle, and how far it is from there to the edge (metres) */
export const POOLS = upTo(4).map((i) => ({ ...out(i / 4 * 2 * Math.PI + 0.6, ARENA_RADIUS / 2), r: 3 + (i % 2) }));
const inPool = (x: number, z: number, rim = 0) => POOLS.some((pool) => farFrom(x, z, pool) < pool.r + rim);
/** ...and what is burnt black about them (metres) */
const RIM = 0.7, BURNT: Colours = ['#1c100c', '#241510'];

/** round the middle, where one starts, there is a ring of smooth tiles in the colours of the wall: from how far to how far */
const [NEAR, FAR] = [11.2, 12.25];
const inRing = (x: number, z: number) => farFrom(x, z) >= NEAR && farFrom(x, z) < FAR;

export const floorOf = memoEach((ring: ArenaEnvId): Brick[] => {
  const { floor, wall } = LOOKS[ring], whole = FACE + THICK * STUD, burns = ring === 'lava';
  return [
    ...roundFloor(PLATES, whole, floor, (x, z) => !inRing(x, z) && !(burns && inPool(x, z, RIM))),
    ...roundFloor(small(TILES, 4), FAR, wall, inRing),
    ...(burns ? roundFloor(PLATES, whole, BURNT, (x, z) => inPool(x, z, RIM) && !inPool(x, z)) : []),
  ];
});

/** the lava: tiles level with the floor, in the colours of what glows more and less */
export const LAVA: readonly Brick[] = POOLS.flatMap(({ x, z, r }, i) => {
  const [from, to] = [x, z].map((at) => [Math.floor((at - r) / STUD), Math.ceil((at + r) / STUD)]);
  return lay(TILES, { x: from[0], z: to[0], w: from[1] - from[0], d: to[1] - to[0] }, -1, ['#ff5a1f', '#ff7a24', '#ffa02e', '#e8420f'], mulberry32(i + 1), (a, b) => farFrom(a, b, POOLS[i]) < r);
});
