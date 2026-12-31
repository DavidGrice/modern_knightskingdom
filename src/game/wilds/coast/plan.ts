// The Amber Coast: a long beach in the south, with palms on its dunes and warm water before it. A ship has run aground there, and after every
// tide there is amber lying at the edge of the water. Whoever has a horse rides races along it.
import { mulberry32, pickWith } from '@/lib/rng';
import { BRICK, lay, moved, PLATES, turnedBy } from '../../brickwork/lay';
import { hipRoof } from '../../brickwork/things';
import type { Brick } from '../../data/builds';
import type { SetDown } from '../../data/dressing';
import { SOUTH, yawTo } from '../../facing';
import { besideWays, grove, levelled, PLATE, smooth, STUD } from '../helpers';
import { room } from '../masonry';
import { layDeck, layHull, rig, type Hull } from '../ship';
import type { Heights, WildPlace } from '../types';

const WAY_IN = [[-20, -200], [-24, -172], [-32, -140], [-38, -108], [-42, -76], [-50, -46], [-50, -20], [-44, 0]] as const;
export const ARRIVAL = { x: WAY_IN[7][0], z: WAY_IN[7][1] };
const WAYS = [[[ARRIVAL.x, ARRIVAL.z], [-24, 7], [0, 9], [20, 11], [28, 14]], [[ARRIVAL.x, ARRIVAL.z], [-62, 4], [-84, 2]]] as const;

/** the wreck: its middle (studs), and how many plates high its keel lies */
export const WRECK = { x: 60, z: 78, up: -2 };
/** ...and the hut of whoever gathers the amber */
export const HUT = { x: -250, z: -14, up: 9, w: 18, d: 14 };
const BEACH = levelled([{ x: WRECK.x * STUD, z: WRECK.z * STUD, r: 12, up: WRECK.up, skirt: 8 }, { x: HUT.x * STUD, z: HUT.z * STUD, r: 6, up: HUT.up, skirt: 8 }]);

const OAK = ['#7a5532', '#6d4a2b', '#87603a', '#74502f'], GREY = ['#8b7a62', '#7d6d57', '#96856c'];
export const HULL: Hull = {
  long: 64, wide: 20, courses: 10, colours: [...OAK, ...GREY], rim: '#5a3d24',
  // its side is stove in to the land, and the sea has taken a piece of its stern
  gone: (x, course, z) => (z < 0 && x > -11 && x < 1 + course * 0.8 && course > 0) || (x < -20 && z > 2 && course > 5 - (x + 32) * 0.2) || (x > 14 && course > 7 && (x * 7 + z * 3) % 11 < 3),
};
function wreck(rnd: () => number): Brick[] {
  const deck = layDeck(HULL, 6, 8, 25, 0, GREY, rnd, (x, z) => x > 18 && z < 0 && z > -5);
  const hull = layHull({ ...HULL, gone: (x, course, z) => HULL.gone!(x, course, z) || (course === 7 && x >= 8 && x < 25) }, 0, rnd);
  return moved([...hull, ...deck, ...rig(-14, BRICK, 24, null, rnd)], WRECK.x, WRECK.up, WRECK.z);
}

/** the palms (metres), and how many rounds high each stem is */
const PALMS = [
  [-120, -6, 13], [-108, -14, 15], [-76, -18, 12], [-68, -10, 16], [-34, -14, 14], [-18, -6, 17], [-8, -14, 13], [12, -4, 15], [36, -8, 16], [44, 0, 13], [58, -12, 17], [70, -18, 14],
  [86, -30, 15], [98, -40, 13], [112, -52, 16], [126, -76, 14], [138, -100, 15], [-140, -2, 14], [-26, -26, 15], [24, -20, 14],
] as const;
const LEAF = ['#3f8f3a', '#4fa045', '#357c33'], STEM = ['#8a6a43', '#7b5d3a'];
/** A palm's crown: a plate on its stem, a leaf under that to each side, whose end hangs lower, and one over each corner that goes down in
 *  steps (`at`: plates over the top of the stem). */
const LEAVES: readonly Brick[] = [
  { what: 'slim/22_l303400', at: [5, -1, 0], turn: 1 }, { what: 'slim/18_l302000', at: [9, -2, 0], turn: 1 },
  { what: 'slim/18_l302000', at: [3, 1, 2], turn: 1 }, { what: 'slim/18_l302000', at: [4, 0, 4] }, { what: 'slim/18_l302000', at: [6, -1, 6], turn: 1 }, { what: 'slim/18_l302000', at: [7, -2, 8] },
];
const CROWN: readonly Brick[] = [{ what: 'slim/34_l303100', at: [0, 0, 0] }, ...[0, 1, 2, 3].flatMap((quarter) => turnedBy(LEAVES, quarter))];
/** One palm: rounds of two studs for its stem, each few of them a stud aside so that it leans, and its crown on that. */
function palm(x: number, z: number, up: number, rounds: number, rnd: () => number): Brick[] {
  const lean = rnd() < 0.5 ? -1 : 1, alongX = rnd() < 0.5, at = (n: number): [number, number] => { const off = lean * Math.floor(n / 5); return alongX ? [x + off, z] : [x, z + off]; };
  const stem = Array.from({ length: rounds }, (_, n): Brick => { const [sx, sz] = at(n); return { what: 'cylindrical/06_l394100', at: [sx, up + n * BRICK, sz], colour: STEM[n % 2] }; }), [cx, cz] = at(rounds - 1);
  return [...stem, ...moved(CROWN.map((leaf) => ({ ...leaf, colour: pickWith(rnd, LEAF) })), cx, up + rounds * BRICK, cz)];
}

function hut(rnd: () => number): Brick[] {
  const { x, z, up, w, d } = HUT;
  return [
    ...lay(PLATES, { x: x - w / 2 - 2, z: z - d / 2, w: w + 4, d: d + 5 }, up, ['#b99a6a', '#a98a5c'], rnd),
    ...room({ x: x - w / 2, z: z - d / 2, w, d }, up + 1, 8, ['#d9c9a3', '#cfbd94', '#e2d4b2'], rnd, { south: [{ at: 7, wide: 4, foot: 0, high: 6 }], west: [{ at: 4, wide: 2, foot: 2, high: 3 }], east: [{ at: 4, wide: 2, foot: 2, high: 3 }] }),
    ...moved(hipRoof(w + 2, d + 2, '#c0883a'), x, up + 1 + 8 * BRICK, z),
  ];
}

function bricks(groundY: Heights): Brick[] {
  const rnd = mulberry32(577);
  return [
    ...wreck(rnd), ...hut(rnd),
    ...PALMS.flatMap(([x, z, rounds]) => palm(Math.round(x / STUD), Math.round(z / STUD), Math.floor(groundY(x, z) / PLATE - 0.3), rounds, rnd)),
  ];
}

/** Where amber may lie in the morning (metres): along the edge of the water */
export const TIDE = [[-128, 6], [-112, 12], [-92, 14], [-72, 16], [-54, 18], [-36, 19], [-12, 22], [2, 23], [40, 23], [54, 17], [70, 8], [88, -5], [104, -21], [122, -38], [142, -66], [158, -92]] as const;

const DRESSING: readonly SetDown[] = [
  { what: 'campfire', x: -78, z: -3 }, { what: 'bench', x: -80.4, z: -3, yaw: yawTo({ x: -80.4, z: -3 }, { x: -78, z: -3 }) }, { what: 'crate', x: -83, z: 2.2, yaw: 0.4 }, { what: 'barrel', x: -84.4, z: 2.4 }, { what: 'barrel', x: -91.6, z: 1.6 },
  { what: 'flag', x: -59, z: -3, colour: '#d8a93a' }, { what: 'flag', x: -53, z: -3, colour: '#2f6fa8' }, { what: 'weaponRail', x: -56, z: -7, yaw: SOUTH }, { what: 'hay', x: -62, z: -8 }, { what: 'hay', x: -63.6, z: -6.2, yaw: 0.6 },
  { what: 'crate', x: 14, z: 18, yaw: 1.2 }, { what: 'barrel', x: 10.6, z: 17, yaw: 0.3 }, { what: 'crate', x: 33, z: 20.4, yaw: 0.2 }, { what: 'torch', x: -84, z: -1 }, { what: 'torch', x: -92, z: -1 },
  ...[[-100, -24], [-60, -32], [-14, -40], [30, -52], [64, -44], [100, -62], [120, -100]].map(([x, z], i): SetDown => ({ what: 'bush', x, z, yaw: i * 1.3 })),
];

const isByAWay = besideWays([WAY_IN, ...WAYS], 7);
/** how much of a dune the land is at a spot: along the shore, and behind the beach */
const dune = (z: number, y: number): number => smooth((y - 1.4) / 1.4) * smooth((z + 76) / 24);
export const COAST: WildPlace = {
  shape: (x, z, y) => BEACH(x, z, y + dune(z, y) * (0.55 + 0.75 * Math.sin(x * 0.09 + 1.4 * Math.sin(z * 0.06)) * Math.cos(z * 0.11 + x * 0.02))),
  soil: (x, z, y) => {
    const uneven = Math.sin(x * 0.21 + Math.sin(z * 0.17) * 2);
    return [[[0.79, 0.68, 0.43], smooth((3.4 + uneven * 0.6 - y) / 1.6) * smooth((z + 96) / 30)], [[0.5, 0.41, 0.25], 0.75 * smooth((0.35 - y) / 0.5)], [[0.42, 0.42, 0.13], 0.4 * dune(z, y)]];
  },
  kind: (_x, z, y) => (y < 2.6 && z > -80 ? 'sand' : null),
  fine: 2, bricks,
  trees: () => grove(41, 188, 13, 0.6, (x, z) => (z > -92 || isByAWay(x, z) ? 0 : 0.35 * smooth((-92 - z) / 40))),
  arrival: { ...ARRIVAL, yaw: SOUTH }, wayIn: WAY_IN, ways: WAYS,
  dressing: () => DRESSING,
  built: [{ kind: 'house', x: HUT.x * STUD, z: HUT.z * STUD, turn: 0, halfX: (HUT.w / 2) * STUD, halfZ: (HUT.d / 2) * STUD }, { kind: 'dock', x: WRECK.x * STUD, z: WRECK.z * STUD, turn: 0, halfX: 10, halfZ: 2.8 }],
  names: [{ name: 'The wreck', of: 'place', x: WRECK.x * STUD, z: WRECK.z * STUD, halfX: 11, halfZ: 5 }, { name: 'The dunes', of: 'land', x: 40, z: -42, halfX: 60, halfZ: 24 }],
  view: { turn: 0.35, down: 0.48, x: 4, y: 1, z: 6, wide: 120 },
};
