// The Barrow Moor: wet ground, with mist over it and black pools in it. On its dry side lie the ruins of an abbey with the graves of all who
// were ever of it, and behind those a barrow that was there long before them. Its door is the door of the Sealed Crypt. By night
// lights go about over the pools (lights.ts).
import { mulberry32, pickWith } from '@/lib/rng';
import { BRICK, BRICKS, lay, moved, pile, small, TILES, turnedBy } from '../../brickwork/lay';
import type { Brick } from '../../data/builds';
import type { SetDown } from '../../data/dressing';
import { WEST } from '../../facing';
import { besideWays, grove, levelled, PLATE, smooth, strewn, STUD } from '../helpers';
import { fallen, wall } from '../masonry';
import type { Pool, WildPlace } from '../types';

/** the abbey's ground, and that before the barrow's door: how many plates high they lie */
const ABBEY = { x: 48, z: -20, r: 31, up: 24 }, PORTAL = { x: 15.5, z: -20, r: 5.5, up: 22 };
export const BARROW = { x: -6, z: -20, r: 19, high: 6.8 };
/** the smaller ones, whose names nobody knows any more */
export const BARROWS = [[-24, 62], [22, 74], [64, 58], [104, 34], [-74, 84], [-20, -96], [44, -104]] as const;
const SMALL = { r: 9, high: 2.5 };
/** the pools: their middles, how far they reach, and how high the water stands (metres) */
export const POOLS = [[-71, -14, 17, 0.35], [-106, -56, 21, 0.45], [-58, -66, 13, 0.4], [-112, 34, 18, 0.4], [-56, 36, 11, 0.35], [-152, -2, 14, 0.5], [-150, 62, 11, 0.6]] as const;
/** how deep they are, black as they look (metres) */
const DEEP = 1.1;
/** the ring of stones out in the wet, where nobody goes twice */
export const RING = { x: -148, z: -104, r: 9.5 };

export const ARRIVAL = { x: 88, z: -20 };
const WAY_IN = [[200, -52], [182, -53], [152, -46], [124, -34], [104, -24], [ARRIVAL.x, ARRIVAL.z]] as const;
const WAYS = [
  [[ARRIVAL.x, ARRIVAL.z], [66, -20]],
  [[80, -19], [70, -4], [48, 7], [28, 3], [20, -10], [16, -19]],
  [[28, 3], [4, 9], [-26, 4], [-44, -8], [-52, -14]],
  [[-90, -14], [-112, -18], [-134, -34], [-146, -60], [-147, -92]],
  [[4, 9], [2, 40], [-6, 62], [4, 92]],
] as const;

/** a pool is not as round as all that */
const farOff = (x: number, z: number, [px, pz, r]: (typeof POOLS)[number]): number => {
  const way = Math.atan2(z - pz, x - px);
  return Math.hypot(x - px, z - pz) - r * (1 + 0.12 * Math.sin(way * 3 + px) + 0.07 * Math.sin(way * 5 + pz));
};
const level = levelled([{ ...ABBEY, skirt: 11 }, { ...PORTAL, skirt: 3 }]);
const mound = (x: number, z: number, at: { x: number; z: number; r: number; high: number }): number => at.high * smooth((at.r - Math.hypot(x - at.x, z - at.z)) / (at.r * 0.62));
function shape(x: number, z: number, y: number): number {
  let high = y + mound(x, z, BARROW);
  for (const [bx, bz] of BARROWS) high += mound(x, z, { x: bx, z: bz, ...SMALL });
  for (const pool of POOLS) {
    const off = farOff(x, z, pool), water = pool[3];
    if (off < 6) high = off > 0 ? Math.max(high, water + 0.16) : water + 0.16 - (DEEP + 0.16) * smooth(-off / 4.5);
  }
  return level(x, z, high);
}

// ---- the abbey ----

const STONE = ['#8d9089', '#7f837c', '#9a9c92', '#767b76'], MOSSY = ['#6f7a62', '#7f837c', '#66735c'], SLAB = ['#6d7069', '#777a72', '#5f645f', '#6a7560'], NIGHT = '#08090b';
/** all that it stands on (studs): the nave runs from east to west, and one comes in from the east */
export const NAVE = { x: 104, z: -73, w: 66, d: 32 };
const TOWER = { x: 158, z: -91, w: 14, d: 16 };
const windows = (from: number, many: number, every = 12) => Array.from({ length: many }, (_, i) => ({ at: from + i * every, wide: 4, foot: 3, high: 6 }));

function abbey(rnd: () => number): Brick[] {
  const { x, z, w, d } = NAVE, { up } = ABBEY, inner = d - 4, door = 12;
  const front = { x: x + w - 4, z: z + d / 2 };
  const isBare = (sx: number, sz: number): boolean => Math.sin(sx * 0.33 + Math.sin(sz * 0.41) * 2) + Math.sin(sz * 0.52 + 1) > 1.05;
  return [
    ...lay(TILES, { x: x + 2, z: z + 2, w: w - 4, d: inner }, up, SLAB, rnd, (sx, sz) => !isBare(sx, sz) && !(sx >= front.x && Math.abs(sz + 0.5 - front.z) < 7)),
    ...wall({ x, z, along: 'x', long: w, thick: 2, up, high: fallen([[0, 9], [14, 14], [34, 14], [44, 5], [54, 12], [66, 15]]), openings: windows(8, 5), colours: STONE }, rnd),
    ...wall({ x, z: z + d - 2, along: 'x', long: w, thick: 2, up, high: fallen([[0, 13], [16, 13], [26, 4], [36, 1], [44, 3], [52, 13], [66, 16]]), openings: windows(8, 5), colours: MOSSY }, rnd),
    // the end where the altar is, with a high window, and the front with the door
    ...wall({ x, z: z + 2, along: 'z', long: inner, thick: 2, up, high: fallen([[0, 9], [8, 16], [20, 17], [28, 13]]), openings: [{ at: 11, wide: 6, foot: 5, high: 8 }], colours: STONE }, rnd),
    ...frontOf(front, inner, door, rnd),
    // the altar, on a step
    ...lay(TILES, { x: x + 4, z: z + d / 2 - 6, w: 7, d: 12 }, up + 1, [SLAB[2]], rnd), ...[0, 1].flatMap((course) => lay(small(BRICKS, 8), { x: x + 5, z: z + d / 2 - 3, w: 3, d: 6 }, up + 2 + course * BRICK, [STONE[2]], rnd)),
    ...lay(TILES, { x: x + 5, z: z + d / 2 - 3, w: 3, d: 6 }, up + 2 + 2 * BRICK, ['#b7b5a6'], rnd),
    // what holds up the roof that is not there any more
    ...[10, 22, 34, 46].flatMap((along, i) => [-6, 6].flatMap((aside, k) => {
      const high = [12, 9, 4, 11, 2, 7, 12, 3][i * 2 + k];
      return [...pile('cylindrical/06_l394100', x + 4 + along, z + d / 2 + aside, up + 1, high, STONE[(i + k) % 3]), ...(high > 10 ? [{ what: 'basic/42_l235600', at: [x + 4 + along, up + 1 + high * BRICK, z + d / 2 + aside], turn: k, colour: STONE[2] } as Brick] : [])];
    })),
  ];
}
/** the front: two studs thick, with a great arch over the door that is twice as deep */
function frontOf(at: { x: number; z: number }, inner: number, door: number, rnd: () => number): Brick[] {
  const { up } = ABBEY, from = at.z - inner / 2, high = fallen([[0, 15], [6, 17], [14, 13], [22, 9], [28, 14]]), beside = (inner - door) / 2;
  const isUnderArch = (sz: number): boolean => sz >= from + beside && sz < from + beside + door;
  return [
    { what: 'arches/14_l302720', at: [at.x + 2, up, at.z], colour: STONE[0] },
    ...Array.from({ length: 18 }, (_, course) => lay(small(BRICKS, 16, 2), { x: at.x + 2, z: from, w: 2, d: inner }, up + course * BRICK, STONE, rnd, (_x, sz) => course < high(sz - from) && !(course < 6 && isUnderArch(sz)), course % 2 === 1)).flat(),
  ];
}
/** the tower where the bell was: the highest thing on the moor, and open on one side to the wind */
const tower = (rnd: () => number): Brick[] => {
  const { x, z, w, d } = TOWER, { up } = ABBEY, high = (corner: number) => fallen([[0, corner], [w / 2, corner - 3], [w, corner + 1]]), bell = [{ at: 5, wide: 4, foot: 15, high: 5 }];
  return [
    ...wall({ x, z, along: 'x', long: w, thick: 2, up, high: high(27), openings: bell, colours: STONE }, rnd), ...wall({ x, z: z + d - 2, along: 'x', long: w, thick: 2, up, high: high(23), openings: [{ at: 5, wide: 4, foot: 0, high: 6 }, ...bell], colours: STONE }, rnd),
    ...wall({ x, z: z + 2, along: 'z', long: d - 4, thick: 2, up, high: fallen([[0, 26], [5, 12], [12, 18]]), colours: MOSSY }, rnd), ...wall({ x: x + w - 2, z: z + 2, along: 'z', long: d - 4, thick: 2, up, high: fallen([[0, 27], [12, 25]]), openings: [{ at: 4, wide: 4, foot: 15, high: 5 }], colours: STONE }, rnd),
  ];
};

// ---- the barrow's door ----

/** the stones before it: so many studs broad, with a doorway in the middle that is black */
export const DOOR = { x: 28, z: -57, wide: 6, high: 7 };
/** where whoever comes out of it stands (metres) */
export const BEFORE_THE_DOOR = { x: 14.2, z: DOOR.z * STUD };
function portal(rnd: () => number): Brick[] {
  const { up } = PORTAL, { x, z, wide, high } = DOOR, half = 15, dark = ['#55595a', '#4b4f51', '#5f6362'];
  const slope = (at: number): number => Math.min(11, 4 + Math.floor(Math.min(at, 2 * half - 1 - at) / 1.4));
  return [
    ...Array.from({ length: 11 }, (_, course) => lay(small(BRICKS, 32), { x, z: z - half, w: 3, d: 2 * half }, up + course * BRICK, dark, rnd, (_x, sz) => (
      course < slope(sz - z + half) && !(course < high && Math.abs(sz + 0.5 - z) < wide / 2) && !(course === high && Math.abs(sz + 0.5 - z) < wide / 2 + 2)
    ), course % 2 === 1)).flat(),
    // the stone over it is one stone
    ...lay(small(BRICKS, 32), { x, z: z - wide / 2 - 2, w: 3, d: wide + 4 }, up + high * BRICK, ['#6b6f6d'], () => 0.9),
    ...Array.from({ length: high }, (_, course) => lay(small(BRICKS, 8), { x, z: z - wide / 2, w: 1, d: wide }, up + course * BRICK, [NIGHT], rnd)).flat(),
    ...lay(TILES, { x: x + 3, z: z - 5, w: 12, d: 10 }, up, dark, rnd),
  ];
}

// ---- graves, stones, and trees that are dead as well ----

const cross = (colour: string): Brick[] => [
  { what: 'basic/00_l300500', at: [0, 0, 0], colour }, { what: 'basic/00_l300500', at: [0, 3, 0], colour }, { what: 'basic/10_l362200', at: [0, 6, 0], colour }, { what: 'basic/00_l300500', at: [0, 9, 0], colour },
];
const slab = (colour: string): Brick[] => [{ what: 'basic/10_l362200', at: [0, 0, 0], colour }, { what: 'basic/10_l362200', at: [0, 3, 0], colour }, { what: 'basic/04_l300400', at: [0, 6, 0], colour }];
const stub = (colour: string): Brick[] => [{ what: 'basic/04_l300400', at: [0, 0, 0], colour }, { what: 'basic/04_l300400', at: [0, 3, 0], colour }];
/** where the graves are, in rows to the south of the abbey (studs) */
export const GRAVES = Array.from({ length: 5 }, (_, row) => Array.from({ length: 11 }, (_, i) => ({ x: 102 + i * 8 + (row % 2) * 3, z: -30 + row * 9 }))).flat().filter(({ x, z }) => (
  Math.hypot(x * STUD - ABBEY.x, z * STUD - ABBEY.z) < ABBEY.r - 2 && !besideWays(WAYS, 3.4)(x * STUD, z * STUD)
));
const graves = (rnd: () => number): Brick[] => GRAVES.flatMap(({ x, z }) => moved(pickWith(rnd, [cross, slab, slab, stub])(pickWith(rnd, STONE)), x + 0.5, ABBEY.up, z + 0.5));

/** (each stands a little in the ground, whatever that does round it) */
const footOf = (groundY: number, sunk = 1): number => Math.floor(groundY / PLATE) - sunk;
/** a tree that has not had a leaf for a hundred years: a trunk, and what is left of its branches */
function deadTree(rnd: () => number): Brick[] {
  const bark = pickWith(rnd, ['#4a4238', '#3f3a33', '#554b3e']), trunk = 5 + Math.floor(rnd() * 5), arm: Brick[] = [
    { what: 'basic/12_l301000', at: [2, 0, 0.5], turn: 1, colour: bark }, { what: 'basic/00_l300500', at: [3.5, 3, 0.5], colour: bark }, { what: 'basic/00_l300500', at: [3.5, 6, 0.5], colour: bark },
  ];
  return turnedBy([
    ...pile('cylindrical/06_l394100', 0, 0, 0, trunk, bark), ...moved(arm, 0, trunk * BRICK, 0), { what: 'basic/04_l300400', at: [-0.5, trunk * BRICK, 0], colour: bark },
    ...pile('cylindrical/00_l306200', -0.5, -0.5, (trunk + 1) * BRICK, 2 + Math.floor(rnd() * 2), bark),
  ], Math.floor(rnd() * 4));
}
const isByAWay = besideWays([WAY_IN, ...WAYS], 5);
/** where the dead trees stand (metres) */
const DEAD = strewn(41, 176, 24, (x, z) => (
  Math.hypot(x - ABBEY.x, z - ABBEY.z) > 40 && Math.hypot(x - BARROW.x, z - BARROW.z) > 24 && !isByAWay(x, z) && !POOLS.some((pool) => farOff(x, z, pool) < 3) && Math.hypot(x - RING.x, z - RING.z) > 16
    && !BARROWS.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 11) ? 0.42 : 0
)).map(({ x, z }) => ({ x, z }));

/** a stone that somebody stood on its end */
const menhir = (rnd: () => number, courses: number): Brick[] => Array.from({ length: courses }, (_, course) => (
  lay(small(BRICKS, 8), course > courses - 2 ? { x: -1, z: -2, w: 2, d: 3 } : { x: -1, z: -2, w: 2, d: 4 }, course * BRICK, STONE, rnd, undefined, course % 2 === 1)
)).flat();

/** Planks over the largest of the pools, on posts: from east to west (studs) */
export const PLANKS = { x: -254, z: -44, w: 104, d: 6, up: 5 };
function planks(rnd: () => number): Brick[] {
  const { x, z, w, d, up } = PLANKS, wood = ['#6b563c', '#5f4c35', '#75603f'];
  return [
    ...Array.from({ length: w / 8 }, (_, i) => [z + 1.5, z + d - 1.5].flatMap((beam): Brick[] => [
      ...pile('cylindrical/00_l306200', x + i * 8 + 0.5, beam, up - 13, 4, '#4a3b29'), { what: 'slim/12_l346000', at: [x + i * 8 + 4, up - 1, beam], turn: 1, colour: '#4a3b29' },
    ])).flat(),
    ...Array.from({ length: w / 2 }, (_, i): Brick => ({ what: 'slim/20_l379500', at: [x + i * 2 + 1, up, z + d / 2], turn: 0, colour: pickWith(rnd, wood) })),
  ];
}

function bricks(groundY: (x: number, z: number) => number): Brick[] {
  const rnd = mulberry32(913), at = (x: number, z: number, of: readonly Brick[], sunk?: number): Brick[] => { const [sx, sz] = [Math.round(x / STUD), Math.round(z / STUD)]; return moved(of, sx, footOf(groundY(sx * STUD, sz * STUD), sunk), sz); };
  return [
    ...abbey(rnd), ...tower(rnd), ...portal(rnd), ...graves(rnd), ...planks(rnd),
    ...DEAD.flatMap(({ x, z }) => at(x, z, deadTree(rnd))),
    ...Array.from({ length: 11 }, (_, i) => { const way = (i / 11) * 2 * Math.PI; return at(RING.x + Math.sin(way) * RING.r, RING.z + Math.cos(way) * RING.r, turnedBy(menhir(rnd, 5 + (i * 7) % 4), i % 2), 2); }).flat(),
    ...BARROWS.flatMap(([x, z]) => at(x + 6, z, menhir(rnd, 4), 2)),
  ];
}

const DRESSING: readonly SetDown[] = [
  // a light at the altar, and two before the door that nobody has ever seen lit
  { what: 'torch', x: NAVE.x * STUD + 1.6, z: -22.6, y: (ABBEY.up + 1) * PLATE }, { what: 'torch', x: NAVE.x * STUD + 1.6, z: -17.3, y: (ABBEY.up + 1) * PLATE },
  { what: 'torch', x: 11.6, z: -23.6 }, { what: 'torch', x: 11.6, z: -16.3 }, { what: 'torch', x: 63, z: -23.4 }, { what: 'torch', x: 63, z: -16.6 },
  { what: 'bench', x: 66.5, z: -26, yaw: WEST }, { what: 'barrel', x: 61.6, z: -9.6 }, { what: 'crate', x: 60.4, z: -8.8, yaw: 0.3 }, { what: 'torch', x: -51.4, z: -11.8 }, { what: 'torch', x: -90.6, z: -11.8 },
];

export const MOOR: WildPlace = {
  shape,
  soil: (x, z, y) => {
    const near = Math.min(...POOLS.map((pool) => farOff(x, z, pool))), [uneven, r] = [Math.sin(x * 0.19 + Math.sin(z * 0.13) * 2), Math.hypot(x - BARROW.x, z - BARROW.z)];
    return [
      [[0.115, 0.105, 0.05], 0.35 + 0.25 * uneven * smooth((3 - y) / 2)], [[0.03, 0.032, 0.026], 0.95 * smooth((5 - near) / 5)],
      [[0.075, 0.12, 0.045], 0.6 * smooth((BARROW.r - r) / 5)], [[0.1, 0.095, 0.075], 0.6 * smooth((ABBEY.r - 4 - Math.hypot(x - ABBEY.x, z - ABBEY.z)) / 8)],
    ];
  },
  kind: (x, z) => (POOLS.some((pool) => farOff(x, z, pool) < -0.4) ? 'water' : Math.abs(x / STUD - NAVE.x - NAVE.w / 2) < NAVE.w / 2 && Math.abs(z / STUD - NAVE.z - NAVE.d / 2) < NAVE.d / 2 ? 'floor' : 'moss'),
  fine: 2, bricks, landmarks: () => tower(mulberry32(913)),
  trees: () => grove(17, 184, 13, 0.25, (x, z) => (
    Math.hypot(x - ABBEY.x, z - ABBEY.z) < 46 || Math.hypot(x - BARROW.x, z - BARROW.z) < 26 || isByAWay(x, z) || POOLS.some((pool) => farOff(x, z, pool) < 6) || Math.hypot(x - RING.x, z - RING.z) < 20
      || DEAD.some((one) => Math.hypot(x - one.x, z - one.z) < 5) || BARROWS.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 12) ? 0 : 0.03 + 0.45 * smooth((x - 60) / 100)
  )),
  arrival: { ...ARRIVAL, yaw: WEST }, wayIn: WAY_IN, ways: WAYS,
  pools: POOLS.map(([x, z, r, y]): Pool => ({ x, y, z, w: 2.5 * r, colour: '#22302c', opacity: 0.93 })),
  dressing: () => DRESSING,
  built: [{ kind: 'bridge', x: (PLANKS.x + PLANKS.w / 2) * STUD, z: (PLANKS.z + PLANKS.d / 2) * STUD, turn: 0, halfX: (PLANKS.w / 2) * STUD, halfZ: (PLANKS.d / 2) * STUD }, { kind: 'tower', x: (TOWER.x + 7) * STUD, z: (TOWER.z + 8) * STUD, turn: 0, halfX: 7 * STUD, halfZ: 8 * STUD }],
  names: [
    { name: 'The abbey', of: 'place', x: ABBEY.x, z: ABBEY.z, halfX: 12, halfZ: 6 }, { name: 'The Crypt', of: 'place', x: BARROW.x, z: BARROW.z, halfX: 14, halfZ: 14 },
    { name: 'The black pools', of: 'land', x: -84, z: -14, halfX: 60, halfZ: 60 }, { name: 'The ring of stones', of: 'place', x: RING.x, z: RING.z, halfX: 10, halfZ: 10 },
  ],
  view: { turn: 0.42, down: 0.5, x: 32, y: 4, z: -22, wide: 104 },
};
