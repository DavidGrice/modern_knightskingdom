// The Ember Isle: black rock out in the sea, with a mountain on it that is full of fire. Two streams of that run down to the water. No road
// goes there, only the ferry from the Lantern Harbor. A dragon has its bed on the far side, and in the bed lies all it has ever carried off.
import { mulberry32, pickWith } from '@/lib/rng';
import { BRICK, BRICKS, hanging, heap, lay, pile, PLATES, small } from '../../brickwork/lay';
import type { Brick } from '../../data/builds';
import type { SetDown } from '../../data/dressing';
import { NORTH, SOUTH, yawTo } from '../../facing';
import { besideWays, levelled, PLATE, smooth, strewn, STUD } from '../helpers';
import { Lines } from '../../realm/lines';
import type { Heights, WildPlace } from '../types';

/** the mountain: its middle, how far it reaches, how much it is higher than the land round it, and the bowl of fire in its top (metres) */
export const PEAK = { x: 78, z: -34, r: 74, high: 30, bowl: 13, deep: 9 };
/** the streams of fire, from the bowl to the sea, and how broad they are to either side of their middle (metres) */
export const STREAMS = [
  [[78, -34], [66, -12], [48, 12], [42, 36], [52, 62], [66, 86], [82, 112], [88, 128]],
  [[78, -34], [102, -44], [124, -58], [144, -74], [164, -90]],
] as const;
export const STREAM_HALF = 2.6;
/** the dragon's bed: level ground among black rocks (metres), and how many plates high it is */
export const BED = { x: 2, z: -104, r: 19, up: 34 };

const WAY_IN = [[-64, 156], [-60, 142], [-54, 128]] as const;
export const ARRIVAL = { x: WAY_IN[2][0], z: WAY_IN[2][1] };
const WAYS = [[[ARRIVAL.x, ARRIVAL.z], [-44, 104], [-30, 84], [-22, 58], [-30, 30], [-50, 6], [-62, -24], [-58, -54], [-40, -78], [-17, -92]], [[-30, 30], [-6, 24], [12, 26], [26, 30]]] as const;
/** the landing stage (studs), and where whoever sails the ferry stands on it */
export const LANDING = { x: -186, z: 420, w: 10, d: 68, up: 3 };

const streams = new Lines(STREAMS, STREAM_HALF + 5);
const BASE = levelled([{ x: BED.x, z: BED.z, r: BED.r, up: BED.up, skirt: 12 }, { x: ARRIVAL.x, z: ARRIVAL.z, r: 7, up: 6, skirt: 12 }]);
function shape(x: number, z: number, y: number): number {
  const off = Math.hypot(x - PEAK.x, z - PEAK.z), rough = Math.sin(x * 0.13 + Math.sin(z * 0.09) * 2) * Math.cos(z * 0.15), up = smooth(1 - off / PEAK.r);
  // (a mountain is steeper the higher one gets, and the bowl is cut out of its top)
  const land = BASE(x, z, y) + PEAK.high * up ** 1.5 * (1 + 0.1 * rough) - (PEAK.deep + 5) * smooth((PEAK.bowl + 4 - off) / 8);
  return land - 1.1 * smooth((STREAM_HALF + 2.4 - streams.far(x, z)) / 2.4) * smooth((off - PEAK.bowl) / 6) * smooth((land + 0.4) / 1.4);
}
/** how high the fire stands in the bowl (metres) */
export const BRIM = 25.5;

const ROCK = ['#2b292d', '#343137', '#222124', '#3c383f'], EMBER = '#d2541e';
/** a needle of black rock: so many studs across at its foot, and courses high (`x`, `z`: studs) */
function needle(x: number, z: number, up: number, r: number, high: number, rnd: () => number): Brick[] {
  const lean = (rnd() - 0.5) * 0.35, R = r + 3;
  return heap(small(BRICKS, 12, 2), { x: x - R, z: z - R, w: 2 * R, d: 2 * R }, up, high, ROCK, rnd, (sx, course, sz) => (
    Math.hypot(sx - x + 0.5 - lean * course, sz - z + 0.5 + lean * course * 0.6) < r * (1 - course / high) ** 0.8 + 0.7
  ), (sx, sz) => Math.hypot(sx - x + 0.5, sz - z + 0.5) < r);
}

/** the ring of them round the dragon's bed, open where one comes up to it (metres from the middle of the bed) */
const RING = Array.from({ length: 13 }, (_, i) => { const way = -Math.PI * 0.92 + i * 0.44; return { x: BED.x + Math.sin(way) * (BED.r - 1.5), z: BED.z - Math.cos(way) * (BED.r - 1.5) }; }).filter(({ x, z }) => Math.hypot(x + 17, z + 92) > 8);
/** where the hoard lies, and where the dragon's head rests beside it (metres) */
export const HOARD = { x: BED.x + 5, z: BED.z - 6 };
export const DRAGON = { x: BED.x + 1, z: BED.z + 1, yaw: yawTo({ x: BED.x + 1, z: BED.z + 1 }, { x: -17, z: -92 }) };

const GOLD = ['#e8c141', '#d8a93a', '#f0d060', '#c99526'];
function hoard(rnd: () => number): Brick[] {
  const [x, z, up] = [Math.round(HOARD.x / STUD), Math.round(HOARD.z / STUD), BED.up], far = (sx: number, sz: number): number => Math.hypot(sx - x + 0.5, (sz - z + 0.5) * 1.3);
  return hanging([
    ...Array.from({ length: 7 }, (_, n) => lay(small(PLATES, 8, 2), { x: x - 9, z: z - 7, w: 18, d: 14 }, up + n, GOLD, rnd, (sx, sz) => far(sx, sz) < 8.6 - n * 1.15 + Math.sin(sx * 1.9 + sz * 1.3 + n), n % 2 === 1)).flat(),
  ], ({ at }) => at[1] === up);
}

function landing(groundY: Heights, rnd: () => number): Brick[] {
  const { x, z, w, d, up } = LANDING, posts = Array.from({ length: 6 }, (_, i) => z + 4 + i * 12);
  return [
    ...posts.flatMap((pz) => [x + 1, x + w - 1].flatMap((px) => {
      const foot = Math.floor(groundY(px * STUD, pz * STUD) / PLATE), many = Math.max(1, Math.ceil((up - 2 - foot) / BRICK));
      return pile('cylindrical/06_l394100', px, pz, up - 2 - many * BRICK, many, '#3a3330');
    })),
    ...posts.flatMap((pz) => lay(small(PLATES, 20, 2), { x, z: pz - 1, w, d: 2 }, up - 2, ['#4a3a2e'], () => 0.9)),
    ...lay(small(PLATES, 48, 6), { x, z, w, d }, up - 1, ['#4a3a2e'], () => 0.9),
    ...Array.from({ length: d / 2 }, (_, i): Brick => ({ what: 'slim/24_l383200', at: [x + w / 2, up, z + 1 + i * 2], turn: 1, colour: pickWith(rnd, ['#6b5a4a', '#5d4e40', '#78664f']) })),
  ];
}

const isByAWay = besideWays([WAY_IN, ...WAYS], 6);
/** the rocks that stand about on the isle (metres) */
const ROCKS = strewn(61, 190, 23, (x, z) => (
  isByAWay(x, z) || Math.hypot(x - BED.x, z - BED.z) < BED.r + 8 || streams.far(x, z) < STREAM_HALF + 7 || Math.hypot(x - PEAK.x, z - PEAK.z) < PEAK.bowl + 16 || Math.hypot(x - ARRIVAL.x, z - ARRIVAL.z) < 16 ? 0 : 0.6
));

function bricks(groundY: Heights): Brick[] {
  const rnd = mulberry32(613), footOf = (x: number, z: number): number => Math.floor(Math.min(groundY(x, z), groundY(x + 1, z), groundY(x, z + 1), groundY(x - 1, z), groundY(x, z - 1)) / PLATE - 0.4);
  return [
    ...hoard(rnd), ...landing(groundY, rnd),
    ...RING.flatMap(({ x, z }, i) => needle(Math.round(x / STUD), Math.round(z / STUD), footOf(x, z), 4 + (i % 3), 12 + ((i * 5) % 9), rnd)),
    // (none out in the sea, but for a few close to the shore)
    ...ROCKS.filter(({ x, z }) => groundY(x, z) > -1).flatMap(({ x, z, rnd: luck }) => needle(Math.round(x / STUD), Math.round(z / STUD), footOf(x, z), 2 + Math.floor(luck() * 4), 5 + Math.floor(luck() * 10), rnd)),
    // embers in the hermit's hearth
    ...lay(small(PLATES, 4, 2), { x: -44, z: 236, w: 4, d: 4 }, Math.round(groundY(-42 * STUD, 238 * STUD) / PLATE), [EMBER, '#8a2f14', '#2b292d'], rnd),
  ];
}

/** where the hermit has his camp by the way (metres) */
export const CAMP = { x: -16, z: 74 };
const DRESSING: readonly SetDown[] = [
  { what: 'campfire', x: CAMP.x, z: CAMP.z }, { what: 'tent', x: CAMP.x + 5, z: CAMP.z + 5, yaw: NORTH, colour: '#7a3b2a' }, { what: 'bench', x: CAMP.x + 2.4, z: CAMP.z, yaw: SOUTH }, { what: 'crate', x: CAMP.x + 5.6, z: CAMP.z - 2, yaw: 0.4 }, { what: 'barrel', x: CAMP.x + 7, z: CAMP.z - 1.4 },
  { what: 'chest', x: HOARD.x + 3.6, z: HOARD.z + 1.6, yaw: 0.7 }, { what: 'chest', x: HOARD.x - 3.4, z: HOARD.z + 1.9, yaw: -0.5 }, { what: 'throne', x: HOARD.x - 0.6, z: HOARD.z - 4.6, yaw: SOUTH },
  { what: 'torch', x: LANDING.x * STUD + 0.4, z: LANDING.z * STUD - 1.4 }, { what: 'torch', x: (LANDING.x + LANDING.w) * STUD - 0.4, z: LANDING.z * STUD - 1.4 }, { what: 'crate', x: -56.6, z: 135, yaw: 0.3 },
];

const FIRE = [0.5, 0.09, 0.012] as const;
export const ISLE: WildPlace = {
  shape,
  soil: (x, z, y) => {
    const by = streams.far(x, z), off = Math.hypot(x - PEAK.x, z - PEAK.z), uneven = Math.sin(x * 0.23 + Math.sin(z * 0.19) * 2) * Math.cos(z * 0.27);
    // black all over, a little red about the fire, and gray ash where it is level
    return [[[0.05, 0.045, 0.05], 0.75 + 0.25 * uneven], [[0.16, 0.15, 0.15], 0.45 * smooth((uneven - 0.1) * 2) * smooth((60 - Math.abs(y - 3) * 20) / 60)], [FIRE, 0.75 * Math.max(smooth((STREAM_HALF + 2.6 - by) / 3), smooth((PEAK.bowl + 4 - off) / 6))]];
  },
  kind: (x, z, y) => (y < -0.5 ? null : streams.far(x, z) < STREAM_HALF || Math.hypot(x - PEAK.x, z - PEAK.z) < PEAK.bowl - 2 ? 'sand' : y > 14 ? 'rock' : 'earth'),
  fine: 2, bricks,
  arrival: { ...ARRIVAL, yaw: NORTH }, wayIn: WAY_IN, ways: WAYS,
  dressing: () => DRESSING,
  built: [{ kind: 'dock', x: (LANDING.x + LANDING.w / 2) * STUD, z: (LANDING.z + LANDING.d / 2) * STUD, turn: 0, halfX: (LANDING.w / 2) * STUD, halfZ: (LANDING.d / 2) * STUD }],
  names: [{ name: 'The mountain of fire', of: 'land', x: PEAK.x, z: PEAK.z, halfX: 40, halfZ: 40 }, { name: "The dragon's bed", of: 'place', x: BED.x, z: BED.z, halfX: 15, halfZ: 15 }],
  view: { turn: 0.5, down: 0.42, x: 34, y: 8, z: -20, wide: 190 },
};
