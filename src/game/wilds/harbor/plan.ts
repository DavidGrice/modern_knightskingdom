// The Lantern Harbor: a town at the mouth of the river, with a quay of stone, a long pier of wood where ships lie, and a lighthouse. At
// dusk the lanterns are lit all along the water. The ferry to the Ember Isle sails from here.
import { mulberry32, pickWith } from '@/lib/rng';
import { BRICK, BRICKS, hanging, held, lay, moved, pile, PLATES, small, TILES } from '../../brickwork/lay';
import { hipRoof } from '../../brickwork/things';
import type { Brick } from '../../data/builds';
import type { SetDown } from '../../data/dressing';
import { EAST, NORTH, SOUTH, WEST } from '../../facing';
import { besideWays, grove, PLATE, smooth, STUD } from '../helpers';
import { room } from '../masonry';
import { layDeck, layHull, rig, type Hull } from '../ship';
import type { Heights, WildPlace } from '../types';

/** how many plates high the town lies, and what of the shore it takes up (metres): to the east it ends at the quay */
export const TOWN = { up: 10, x0: -26, x1: 34, z0: -24, z1: 46 };
/** the sea before the quay is so deep (metres) */
const DEEP = -3.4;
/** the lighthouse: its middle (studs), and how many courses high it is */
export const LIGHTHOUSE = { x: 72, z: 152, up: TOWN.up, high: 42 };
function shape(x: number, z: number, y: number): number {
  const { up, x0, x1, z0, z1 } = TOWN, off = Math.hypot(Math.max(0, x0 - x), Math.max(0, z0 - z, z - z1)), east = Math.max(0, x - x1);
  const land = up * PLATE + (y - up * PLATE) * smooth(off / 24), cape = smooth((Math.hypot(x - LIGHTHOUSE.x * STUD, z - LIGHTHOUSE.z * STUD) - 8) / 9);
  // (the water is deep right before the quay, and no deeper than it is anyhow where the quay is not)
  const sea = east <= 0 ? land : y + (Math.min(y, DEEP) - y) * smooth(1 - (Math.max(0, z0 - 4 - z, z - z1 - 4) / 14));
  return east > 0 && Math.max(z0 - z, z - z1) < 2 ? sea : up * PLATE + (sea - up * PLATE) * (east > 0 && z < z1 + 2 ? 1 : cape);
}

const WAY_IN = [[-200, -52], [-172, -50], [-140, -42], [-108, -34], [-82, -24], [-56, -12], [-34, 0], [-14, 6]] as const;
export const ARRIVAL = { x: WAY_IN[7][0], z: WAY_IN[7][1] };
const WAYS = [[[ARRIVAL.x, ARRIVAL.z], [2, 10], [30, 10]], [[24, 10], [25, 30], [24.6, 46]], [[24, 10], [25, -10], [25, -19]]] as const;

// ---- the quay, the pier and the lighthouse ----

const STONE = ['#8f8b80', '#9c988c', '#827e74', '#a5a195'], WOOD = ['#8a6641', '#7b5a38', '#96714a'], DARK = '#5a4027';
/** (studs) the wall of the quay, from the foot of the sea to its top */
const QUAY = { x: 94, z: -74, w: 10, d: 216, foot: -26 };
function quay(rnd: () => number): Brick[] {
  const { x, z, w, d, foot } = QUAY, courses = (TOWN.up - foot) / BRICK, box = small(BRICKS, 24, 4);
  return [
    ...Array.from({ length: courses }, (_, n) => lay(box, { x: x + w - 4, z, w: 4, d }, foot + n * BRICK, n < 7 ? ['#6f7468', '#666b60', '#787c70'] : STONE, rnd, undefined, n % 2 === 1)).flat(),
    ...lay(PLATES, { x: x + w - 6, z, w: 6, d }, TOWN.up, STONE, rnd),
  ];
}

/** the pier: from the quay out over the water, on posts, and as high as that */
export const PIER = { x: QUAY.x + QUAY.w, z: 23, w: 130, d: 10 };
function pier(groundY: Heights, rnd: () => number): Brick[] {
  const { x, z, w, d } = PIER, up = TOWN.up, posts = Array.from({ length: 12 }, (_, i) => x + Math.min(w - 2, 5 + i * 12));
  return [
    ...posts.flatMap((px) => [z + 1, z + d - 1].flatMap((pz) => {
      const foot = Math.floor(groundY(px * STUD, pz * STUD) / PLATE), many = Math.ceil((up - 2 - foot) / BRICK);
      return pile('cylindrical/06_l394100', px, pz, up - 2 - many * BRICK, many, DARK);
    })),
    // beams over the posts, planks along on those, and planks across
    ...posts.flatMap((px) => lay(small(PLATES, 20, 2), { x: px - 1, z, w: 2, d }, up - 2, [DARK], () => 0.9)),
    ...lay(small(PLATES, 48, 6), { x, z, w, d }, up - 1, [DARK], () => 0.9),
    ...Array.from({ length: w / 2 }, (_, i): Brick => ({ what: 'slim/24_l383200', at: [x + 1 + i * 2, up, z + d / 2], turn: 0, colour: pickWith(rnd, WOOD) })),
  ];
}

const RED = '#b03a30', LIME = '#e8e2d2';
function lighthouse(rnd: () => number): Brick[] {
  const { x, z, up, high } = LIGHTHOUSE, R = 11, wide = (course: number): number => 10.4 - (course / high) * 3.6, far = (sx: number, sz: number): number => Math.hypot(sx - x + 0.5, sz - z + 0.5);
  const area = { x: x - R, z: z - R, w: 2 * R, d: 2 * R };
  const tower = Array.from({ length: high }, (_, course) => lay(small(BRICKS, 12, 2), area, up + course * BRICK, [Math.floor(course / 6) % 2 ? RED : LIME], rnd, (sx, sz) => {
    const r = far(sx, sz), door = course < 6 && sz > z && Math.abs(sx - x + 0.5) < 2;
    return r < wide(course) && r > wide(course) - 2.5 && !door;
  }, course % 2 === 1)).flat();
  const top = up + high * BRICK;
  return [
    ...tower,
    // a gallery round the top, the lamp's posts on it, and a roof on those
    ...held([
      ...[0, 1].map((n) => lay(PLATES, area, top + n, ['#5e6165'], rnd, (sx, sz) => far(sx, sz) < 9.2, n === 1)),
      lay(small(BRICKS, 4, 1), area, top + 2, [LIME], rnd, (sx, sz) => far(sx, sz) < 9.2 && far(sx, sz) >= 8.1),
    ], (sx, sz) => far(sx, sz) < 6),
    ...[[-4, -4], [4, -4], [-4, 4], [4, 4]].flatMap(([dx, dz]) => pile('basic/00_l300500', x + dx - 0.5 * Math.sign(dx), z + dz - 0.5 * Math.sign(dz), top + 2, 5, '#5e6165')),
    ...pile('cylindrical/14_l257700', x, z, top + 2, 3, '#ffd46b'),
    ...lay(PLATES, { x: x - 6, z: z - 6, w: 12, d: 12 }, top + 2 + 5 * BRICK, ['#5e6165'], () => 0.9), ...moved(hipRoof(12, 12, RED), x, top + 3 + 5 * BRICK, z),
  ];
}
/** where its light is (metres) */
export const LAMP = { x: LIGHTHOUSE.x * STUD, y: (LIGHTHOUSE.up + LIGHTHOUSE.high * BRICK + 8) * PLATE, z: LIGHTHOUSE.z * STUD };

// ---- the town ----

interface House { x: number; z: number; w: number; d: number; high: number; walls: readonly string[]; roof: string; door: 'east' | 'south' | 'north' | 'west' }
/** (studs: the middle of each) */
export const HOUSES: readonly House[] = [
  { x: 48, z: -52, w: 24, d: 16, high: 8, walls: ['#d9c9a3', '#cfbd94'], roof: '#8d3b2e', door: 'east' }, { x: 48, z: -20, w: 24, d: 18, high: 9, walls: ['#c7d0cc', '#bcc6c2'], roof: '#40566b', door: 'east' },
  { x: 46, z: 58, w: 28, d: 20, high: 10, walls: ['#e0b98a', '#d6ae7d'], roof: '#6b4a2c', door: 'east' }, { x: 48, z: 94, w: 22, d: 16, high: 8, walls: ['#d7dcc5', '#ccd2b8'], roof: '#8d3b2e', door: 'east' },
  { x: 2, z: -26, w: 20, d: 16, high: 8, walls: ['#d9b9a3', '#cfae97'], roof: '#40566b', door: 'south' }, { x: -4, z: 66, w: 20, d: 16, high: 8, walls: ['#d9c9a3', '#cfbd94'], roof: '#6b4a2c', door: 'north' }, { x: -36, z: 60, w: 18, d: 16, high: 8, walls: ['#c7d0cc', '#bcc6c2'], roof: '#8d3b2e', door: 'north' },
];
const SIDES = ['north', 'south', 'west', 'east'] as const;
function house({ x, z, w, d, high, walls, roof, door }: House, rnd: () => number): Brick[] {
  const openings = Object.fromEntries(SIDES.map((side) => {
    const long = side === 'north' || side === 'south' ? w : d - 2;
    return [side, side === door ? [{ at: Math.floor(long / 2) - 2, wide: 4, foot: 0, high: 6 }] : [{ at: 3, wide: 2, foot: 2, high: 3 }, { at: long - 5, wide: 2, foot: 2, high: 3 }]];
  }));
  return [
    ...lay(PLATES, { x: x - w / 2, z: z - d / 2, w, d }, TOWN.up, ['#8a6641', '#96714a'], rnd),
    ...room({ x: x - w / 2, z: z - d / 2, w, d }, TOWN.up + 1, high, walls, rnd, { thick: 1, ...openings }),
    ...moved(hipRoof(w + 2, d + 2, roof), x, TOWN.up + 1 + high * BRICK, z),
  ];
}

// ---- the ships ----

/** the trader's, on the north side of the pier, and the ferry on its south side (studs: the middle of each, and how high its keel lies) */
export const SHIPS = { trader: { x: 172, z: 9, up: -18 }, ferry: { x: 158, z: 44, up: -13 } };
const TRADER: Hull = { long: 76, wide: 24, courses: 12, colours: ['#7a5532', '#6d4a2b', '#87603a'], rim: '#a3352b' };
const FERRY: Hull = { long: 46, wide: 18, courses: 8, colours: ['#5f6f6a', '#566560', '#6b7a75'], rim: '#d8c9a0' };
/** on what course the deck of each lies */
const DECKS = { trader: 8, ferry: 5 };
/** where one goes aboard: so many studs of the rim are missing, on the side of the pier */
const GANGWAY = { trader: [-3, 3], ferry: [-6, 0] } as const;
/** how high one stands on each deck (metres) */
export const deckOf = (ship: keyof typeof SHIPS): number => (SHIPS[ship].up + (DECKS[ship] + 1) * BRICK + 2) * PLATE;
function ships(rnd: () => number): Brick[] {
  const aboard = (ship: keyof typeof SHIPS, hull: Hull, side: 1 | -1, mast: number, masts: Brick[]): Brick[] => {
    const deck = DECKS[ship], [from, to] = GANGWAY[ship], under = (x: number, z: number): boolean => Math.abs(x - mast + 0.5) < 1 && Math.abs(z + 0.5) < 1;
    // (where the deck lies on its walls the next course of those begins two plates higher: so that course is left out, and laid on the deck)
    const below = layHull({ ...hull, courses: hull.courses, gone: (_x, course) => course > deck }, 0, rnd), above = layHull({ ...hull, gone: (x, course, z) => course <= deck || (z * side > 0 && x >= from && x < to) }, 2, rnd);
    return moved(hanging([...below, ...layDeck(hull, deck, -hull.long / 2, hull.long / 2, 0, WOOD, rnd, under), ...above, ...masts], ({ at }) => at[1] === 0), SHIPS[ship].x, SHIPS[ship].up, SHIPS[ship].z);
  };
  return [
    ...aboard('trader', TRADER, 1, 4, rig(4, BRICK, 34, { wide: 22, from: 17, courses: 12, colour: '#efe8d6', stripe: '#b03a30' }, rnd)),
    ...aboard('ferry', FERRY, -1, 2, rig(2, BRICK, 24, { wide: 16, from: 13, courses: 8, colour: '#e6dfcb', stripe: '#d3cbb4' }, rnd)),
  ];
}

// ---- lanterns ----

/** a lantern on a pole: where it stands (studs), and how many plates high its foot is */
const POLES: readonly { x: number; z: number; up: number }[] = [
  ...[-66, -40, -14, 10, 46, 72, 98, 124].map((z) => ({ x: 101, z, up: TOWN.up + 1 })), ...[0, 1, 2, 3, 4].flatMap((i) => [{ x: PIER.x + 14 + i * 26, z: i % 2 ? PIER.z + 0.5 : PIER.z + PIER.d - 0.5, up: TOWN.up + 1 }]),
  { x: 24, z: 14, up: TOWN.up }, { x: 24, z: 42, up: TOWN.up }, { x: -20, z: 12, up: TOWN.up }, { x: -20, z: 38, up: TOWN.up },
];
const HIGH = 7;
/** where the light of each is (metres) */
export const LANTERNS = POLES.map(({ x, z, up }) => ({ x: (Math.floor(x) + 0.5) * STUD, y: (up + HIGH * BRICK + 1.5) * PLATE, z: (Math.floor(z) + 0.5) * STUD }));
const lantern = ({ x, z, up }: (typeof POLES)[number]): Brick[] => {
  const [px, pz] = [Math.floor(x) + 0.5, Math.floor(z) + 0.5];
  return [...pile('cylindrical/00_l306200', px, pz, up, HIGH, '#3d3a36'), { what: 'cylindrical/00_l306200', at: [px, up + HIGH * BRICK, pz], colour: '#ffcf5e' }, { what: 'slim/00_l302400', at: [px, up + (HIGH + 1) * BRICK, pz], colour: '#3d3a36' }];
};

function bricks(groundY: Heights): Brick[] {
  const rnd = mulberry32(911);
  return [
    ...quay(rnd), ...pier(groundY, rnd), ...lighthouse(rnd), ...HOUSES.flatMap((one) => house(one, rnd)), ...ships(rnd), ...POLES.flatMap(lantern),
    // the square before the pier
    ...lay(TILES, { x: 34, z: 14, w: 40, d: 28 }, TOWN.up, STONE, rnd, (x, z) => (x + z) % 7 !== 0 || (x * z) % 3 !== 0),
  ];
}

/** Where the nets hang in the water, along the pier (metres) */
export const NETS = [{ x: PIER.x * STUD + 9, z: (PIER.z + PIER.d) * STUD }, { x: (PIER.x + PIER.w) * STUD - 1, z: (PIER.z + 5) * STUD }, { x: PIER.x * STUD + 33.5, z: PIER.z * STUD }] as const;

const ON_QUAY = (TOWN.up + 1) * PLATE;
const DRESSING: readonly SetDown[] = [
  { what: 'crate', x: 30, z: -8, yaw: 0.2 }, { what: 'crate', x: 31.4, z: -9.2, yaw: 0.6 }, { what: 'crate', x: 30.6, z: -10.8 }, { what: 'barrel', x: 30, z: 22 }, { what: 'barrel', x: 31.1, z: 22.8 }, { what: 'barrel', x: 30, z: 23.6 },
  { what: 'crate', x: 62, z: 10.9, y: ON_QUAY, yaw: 0.1 }, { what: 'barrel', x: 72, z: 8.6, y: ON_QUAY }, { what: 'crate', x: 74, z: 8.7, y: ON_QUAY, yaw: 0.5 },
  { what: 'bench', x: 9.4, z: 4.2, yaw: SOUTH }, { what: 'bench', x: 14.4, z: 4.2, yaw: SOUTH }, { what: 'table', x: 23, z: 25.6 }, { what: 'signpost', x: 5, z: 15.6, yaw: EAST },
  { what: 'tent', x: -8, z: -2, yaw: SOUTH, colour: '#2f6fa8' }, { what: 'tent', x: -2, z: 17.6, yaw: NORTH, colour: '#b8862f' }, { what: 'flag', x: 13, z: 6, colour: '#2f6fa8' }, { what: 'flag', x: 13, z: 14, colour: '#2f6fa8' },
  { what: 'crate', x: 0, z: 1.4 }, { what: 'barrel', x: 1.4, z: 1.6 }, { what: 'torch', x: 29.2, z: 7.4 }, { what: 'torch', x: 29.2, z: 12.6 }, { what: 'campfire', x: -22, z: 26 }, { what: 'bench', x: -24.4, z: 26, yaw: WEST },
];

const isByAWay = besideWays([WAY_IN, ...WAYS], 7);
export const HARBOR: WildPlace = {
  shape,
  soil: (x, z, y) => {
    const { x0, x1, z0, z1 } = TOWN, off = Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1)), uneven = Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2);
    return [[[0.27, 0.235, 0.17], 0.9 * smooth((4 + uneven * 1.5 - off) / 5)], [[0.3, 0.29, 0.25], 0.7 * smooth((0.2 - y) / 0.6)]];
  },
  kind: (x, z) => (x > TOWN.x0 && x < TOWN.x1 && z > TOWN.z0 && z < TOWN.z1 ? 'earth' : null),
  fine: 2, bricks, landmarks: () => lighthouse(mulberry32(912)),
  trees: () => grove(29, 186, 12, 0.6, (x, z) => (x > -34 || isByAWay(x, z) || z > 56 ? 0 : 0.1 + 0.3 * smooth(Math.sin(x * 0.05) + Math.cos(z * 0.07)))),
  arrival: { ...ARRIVAL, yaw: EAST }, wayIn: WAY_IN, ways: WAYS,
  dressing: () => DRESSING,
  built: [
    ...HOUSES.map(({ x, z, w, d }) => ({ kind: 'house' as const, x: x * STUD, z: z * STUD, turn: 0, halfX: (w / 2) * STUD, halfZ: (d / 2) * STUD })),
    { kind: 'dock', x: (PIER.x + PIER.w / 2) * STUD, z: (PIER.z + PIER.d / 2) * STUD, turn: 0, halfX: (PIER.w / 2) * STUD, halfZ: (PIER.d / 2) * STUD },
    { kind: 'wall', x: (QUAY.x + 7) * STUD, z: (QUAY.z + QUAY.d / 2) * STUD, turn: 0, halfX: 1, halfZ: (QUAY.d / 2) * STUD }, { kind: 'tower', x: LIGHTHOUSE.x * STUD, z: LIGHTHOUSE.z * STUD, turn: 0, halfX: 3.4, halfZ: 3.4 },
  ],
  names: [
    { name: 'The lighthouse', of: 'place', x: LIGHTHOUSE.x * STUD, z: LIGHTHOUSE.z * STUD, halfX: 4, halfZ: 4 }, { name: 'The pier', of: 'place', x: 60, z: (PIER.z + 5) * STUD, halfX: 22, halfZ: 3 },
    { name: 'The harbor inn', of: 'place', x: HOUSES[2].x * STUD, z: HOUSES[2].z * STUD, halfX: 5, halfZ: 4 },
  ],
  view: { turn: -0.5, down: 0.48, x: 32, y: 3, z: 14, wide: 118 },
};
