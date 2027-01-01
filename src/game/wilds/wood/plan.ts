// The Hollow Wood: a thick wood, and in the middle of it a hollow with six trees in it that are as old as the realm. People live up in
// those, on platforms round their trunks, and go from one to the next by bridges. In the hollow under them the archers of the realm
// come to see who is the best.
import { mulberry32, pickWith } from '@/lib/rng';
import { BRICK, BRICKS, heap, held, lay, moved, pile, PLATES, small, studsUnder, TILES, type Area } from '../../brickwork/lay';
import { hipRoof } from '../../brickwork/things';
import type { Brick } from '../../data/builds';
import type { SetDown } from '../../data/dressing';
import { EAST, NORTH, SOUTH, yawTo } from '../../facing';
import { besideWays, grove, levelled, PLATE, smooth, STUD } from '../helpers';
import { room } from '../masonry';
import type { Giant, WildPlace } from '../types';

export const HOLLOW = { x: 30, z: -40, r: 38, up: 15 };
const WAY_IN = [[-168, 100], [-146, 100], [-120, 90], [-98, 68], [-78, 40], [-56, 14], [-34, -6], [-16, -16]] as const;
export const ARRIVAL = { x: WAY_IN[7][0], z: WAY_IN[7][1] };
const WAYS = [[[ARRIVAL.x, ARRIVAL.z], [-6, -23], [2, -29.4]], [[-6, -23], [6, -17], [22, -16], [30, -24], [30.1, -36]]] as const;

// ---- the old trees, and what is built in them ----

type Side = 'north' | 'south' | 'west' | 'east';
/** where each stands (studs), how far its platform reaches, on which sides a bridge or the stairs come to it, and the throw of the dice its
 *  platform is laid by (`platform`) */
export const OLD_TREES: readonly { x: number; z: number; r: number; opens: readonly Side[]; seed: number; hut?: 'east' | 'north' }[] = [
  { x: 56, z: -84, r: 14, opens: ['west', 'east', 'north'], seed: 2 }, { x: 116, z: -84, r: 14, opens: ['west', 'north'], seed: 34 }, { x: 56, z: -144, r: 14, opens: ['south', 'east'], seed: 11 },
  { x: 116, z: -144, r: 14, opens: ['west', 'south', 'east', 'north'], seed: 2 }, { x: 180, z: -144, r: 18, opens: ['west'], seed: 559, hut: 'east' }, { x: 116, z: -208, r: 18, opens: ['south'], seed: 1290, hut: 'north' },
];
/** how many plates high the platforms lie, and how many courses a trunk has */
export const DECK = HOLLOW.up + 31;
const TRUNK = 28, THICK = 5;
const BARK = ['#5b4128', '#4f3822', '#654a2f'], WOOD = ['#a5794a', '#96693c', '#b08655'], DARK = '#5a4027', LEAVES = ['#2f7a35', '#3a8a3c', '#28692f', '#4b9440'], THATCH = '#a8873e';

const far = (x: number, z: number): number => Math.hypot(x + 0.5, z + 0.5);
/** whether a stud beside the trunk is where one comes onto the platform on one of its sides */
const isOpenAt = (opens: readonly Side[], x: number, z: number): boolean => opens.some((side) => (
  side === 'west' || side === 'east' ? Math.abs(z + 0.5) < 3.2 && (side === 'east') === (x >= 0) : Math.abs(x + 0.5) < 3.2 && (side === 'south') === (z >= 0)
));
/** how far out a stud is on one side of the trunk, and how far to the side of the middle there */
const outOn = (side: Side, x: number, z: number): [out: number, aside: number] => (side === 'west' ? [-1 - x, z] : side === 'east' ? [x, z] : side === 'north' ? [-1 - z, x] : [z, x]);
/** ...where the two beams of a bridge lie under its floor, and the one broad plank over them that the bridge hangs by */
const isBridgeBeam = (opens: readonly Side[], r: number, x: number, z: number): boolean => opens.some((side) => { const [out, aside] = outOn(side, x, z); return out >= r - 1 && (aside === -2 || aside === 1); });
const isSill = (opens: readonly Side[], r: number, x: number, z: number): boolean => opens.some((side) => { const [out, aside] = outOn(side, x, z); return out >= r - 4 && aside >= -3 && aside < 3; });
const sill = (side: Side, r: number, up: number): Brick => {
  const out = side === 'west' || side === 'north' ? 2 - r : r - 2, isX = side === 'west' || side === 'east';
  return { what: 'slim/36_l303200', at: isX ? [out, up, 0] : [0, up, out], turn: isX ? 0 : 1, colour: WOOD[0] };
};
/** A platform: beams, two courses of planks, the upper over the joints of the lower, and a rail round it. With most throws
 *  of the dice a corner of it would hang on nothing, and is `lost`: so each tree has one by which nothing is. */
export function platform(r: number, opens: readonly Side[], on: number, seed: number): { of: Brick[]; lost: number } {
  const rnd = mulberry32(seed);
  const all: Area = { x: -r, z: -r, w: 2 * r, d: 2 * r }, isIn = (x: number, z: number): boolean => far(x, z) < r && far(x, z) >= THICK;
  const beams = [[2 - r, -1, 2 * r - 4, 2], [-1, 1, 2, r - 3], [-1, 2 - r, 2, r - 3]].flatMap(([x, z, w, d]) => lay(small(BRICKS, 16, 2), { x, z, w, d }, on - BRICK, [DARK], () => 0.9));
  const sills = opens.map((side) => sill(side, r, on + 1));
  const courses = [
      beams, lay(PLATES, all, on, WOOD, rnd, (x, z) => isIn(x, z) && !isBridgeBeam(opens, r, x, z)),
      [...sills, ...lay(PLATES, all, on + 1, WOOD, rnd, (x, z) => isIn(x, z) && !isSill(opens, r, x, z), true)],
      ...[0, 1].map((course) => lay(small(BRICKS, 6, 1), all, on + 2 + course * BRICK, [WOOD[course]], rnd, (x, z) => (
        far(x, z) < r && far(x, z) >= r - 1.3 && !isOpenAt(opens, x, z)
      ), course === 1)),
  ], of = held(courses), studs = (list: readonly Brick[]): number => list.reduce((sum, brick) => sum + studsUnder(brick).length, 0);
  return { of, lost: studs(courses.flat()) - studs(of) };
}
function oldTree({ x, z, r, opens, seed }: (typeof OLD_TREES)[number], rnd: () => number): Brick[] {
  const thickAt = (course: number): number => (course < 4 ? THICK + 3 - course * 0.8 : THICK), on = DECK - HOLLOW.up - 1;
  // two beams go right through the trunk, one from west to east and one from north to south, and hold up the floor
  const isBeam = (sx: number, sz: number): boolean => Math.abs(sx + 0.5) < 1 || Math.abs(sz + 0.5) < 1;
  return moved([
    ...heap(small(BRICKS, 16, 2), { x: -8, z: -8, w: 16, d: 16 }, 0, TRUNK, BARK, rnd, (sx, course, sz) => far(sx, sz) < thickAt(course) && !((course + 1) * BRICK === on && isBeam(sx, sz))),
    ...platform(r, opens, on, seed).of,
  ], x, HOLLOW.up, z);
}

/** the bridges, each from one tree to the next: two beams, planks over them, and a rail on posts to either side */
export const BRIDGES: readonly { along: 'x' | 'z'; x: number; z: number; long: number }[] = [
  { along: 'x', x: 70, z: -84, long: 32 }, { along: 'x', x: 70, z: -144, long: 32 }, { along: 'z', x: 56, z: -130, long: 32 }, { along: 'z', x: 116, z: -130, long: 32 },
  { along: 'x', x: 130, z: -144, long: 32 }, { along: 'z', x: 116, z: -190, long: 32 },
];
function bridge({ along, x, z, long }: (typeof BRIDGES)[number], rnd: () => number): Brick[] {
  const isX = along === 'x', turn = isX ? 0 : 1, at = (s: number, aside: number): [number, number] => (isX ? [x + s, z + aside] : [x + aside, z + s]);
  const strip = (from: number, many: number, aside: number): Area => (isX ? { x: x + from, z: z + aside, w: many, d: 1 } : { x: x + aside, z: z + from, w: 1, d: many });
  return [
    ...[-2, 1].flatMap((aside) => lay(small(PLATES, 8, 1), strip(-1, long + 2, aside), DECK - 1, [DARK], () => 0.9)),
    ...Array.from({ length: long / 2 }, (_, i): Brick => { const [px, pz] = at(i * 2 + 1, 0); return { what: 'slim/20_l379500', at: [px, DECK, pz], turn, colour: pickWith(rnd, WOOD) }; }),
    ...[-2.5, 2.5].flatMap((aside) => [
      ...Array.from({ length: long / 8 + 1 }, (_, i) => { const [px, pz] = at(Math.min(long - 0.5, i * 8 + 0.5), aside); return pile('cylindrical/00_l306200', px, pz, DECK + 1, 2, DARK); }).flat(),
      ...lay(small(TILES, 8, 1), strip(0, long, aside - 0.5), DECK + 1 + 2 * BRICK, [WOOD[2]], () => 0.9),
    ]),
  ];
}

/** the stairs up to the first of them, from the west */
export const STAIRS = { x: 12, z: -87, d: 6, steps: 10 };
const stairs = (rnd: () => number): Brick[] => Array.from({ length: STAIRS.steps }, (_, i) => {
  const isLast = i === STAIRS.steps - 1, on = (x: number, what: Brick['what']): Brick => ({ what, at: [STAIRS.x + 3 * i + x, HOLLOW.up + i * BRICK, STAIRS.z + STAIRS.d / 2], turn: 0, colour: pickWith(rnd, WOOD) });
  return isLast ? [on(1, 'basic/36_l245600'), on(2.5, 'basic/10_l362200')] : [1, 3, 5].map((x) => on(x, 'basic/36_l245600'));
}).flat();

/** a house on a platform, on the far side of the trunk from the bridge: its walls a stud thick, a door on either side */
function hut({ x, z, hut: side }: (typeof OLD_TREES)[number], rnd: () => number): Brick[] {
  if (!side) return [];
  const isE = side === 'east', area: Area = isE ? { x: x + 6, z: z - 6, w: 10, d: 12 } : { x: x - 6, z: z - 16, w: 12, d: 10 }, door = [{ at: isE ? 3 : 2, wide: 4, foot: 0, high: 6 }];
  const window = [{ at: 4, wide: 2, foot: 2, high: 3 }];
  return [
    ...room(area, DECK + 1, 8, ['#c9b48a', '#bfa87c', '#d2be96'], rnd, isE ? { thick: 1, north: door, south: door, east: window } : { thick: 1, west: door, east: door, north: window }),
    ...moved(hipRoof(area.w + 2, area.d + 2, THATCH), x + (isE ? 11 : 0), DECK + 1 + 8 * BRICK, z + (isE ? 0 : -11)),
  ];
}

/** where whoever shoots stands: a round floor in the middle of the hollow (studs) */
export const STAND = { x: 86, z: -114, r: 7 };
/** Where a branch of yew can be cut that is good for a bow: three trees out in the wood, broad and low (studs, and how many plates high
 *  the land is there) */
export const YEWS = [{ x: -149, z: -189, up: 17 }, { x: 223, z: 97, up: 32 }, { x: 274, z: -309, up: 7 }] as const;
const yew = ({ x, z, up }: (typeof YEWS)[number], rnd: () => number): Brick[] => heap(
  small(BRICKS, 12, 2), { x: x - 7, z: z - 7, w: 14, d: 14 }, up, 15, (course) => (course < 4 ? BARK : ['#23512c', '#1d4726', '#2b5c33']), rnd,
  (sx, course, sz) => { const r = far(sx - x, sz - z); return r < (course < 4 ? 2.2 : 1.6) || Math.hypot(r / 6.6, (course - 8) / 6) < 1 - 0.12 * Math.sin(sx * 1.7 + course) ** 2; }, (sx, sz) => far(sx - x, sz - z) < 2.2,
);

function bricks(): Brick[] {
  const rnd = mulberry32(431), { x, z, r } = STAND;
  return [
    ...OLD_TREES.flatMap((tree) => [...oldTree(tree, rnd), ...hut(tree, rnd)]), ...BRIDGES.flatMap((one) => bridge(one, rnd)), ...stairs(rnd), ...YEWS.flatMap((one) => yew(one, rnd)),
    ...lay(TILES, { x: x - r, z: z - r, w: 2 * r, d: 2 * r }, HOLLOW.up, ['#8d8a7c', '#9a9788', '#807d70'], rnd, (sx, sz) => far(sx - x, sz - z) < r),
  ];
}

/** The crowns of the old trees, of bricks twice as large as any: a ball of leaves with others grown into it. */
function crowns(): Giant[] {
  const rnd = mulberry32(88), R = 13;
  return OLD_TREES.flatMap(({ x, z }) => {
    const balls = [{ x: 0, y: 0, z: 0, r: 8.5 }, ...[0, 1, 2, 3].map((i) => { const way = (i + rnd() * 0.7) * Math.PI / 2, out = 4.5 + rnd() * 1.5; return { x: Math.cos(way) * out, y: (rnd() - 0.55) * 5, z: Math.sin(way) * out, r: 5.5 + rnd() * 1.6 }; })];
    const courses = 16, middle = 7.5;
    return heap(small(BRICKS, 12, 2), { x: -R, z: -R, w: 2 * R, d: 2 * R }, 0, courses, LEAVES, rnd, (sx, sy, sz) => (
      // (a root in the middle, so that all of it hangs together)
      (sy < 8 && Math.hypot(sx + 0.5, sz + 0.5) < 3) || balls.some((one) => Math.hypot(sx + 0.5 - one.x, ((sy + 0.5 - middle) * 9.6) / 8 - one.y, sz + 0.5 - one.z) < one.r)
    )).map(({ what, at, turn = 0, colour }): Giant => ({
      what, x: (x + at[0] * 2) * STUD, z: (z + at[2] * 2) * STUD, y: (HOLLOW.up + 66 + at[1] * 2) * PLATE, yaw: (turn * Math.PI) / 2, scale: 2, colour: colour!, leaves: true,
    }));
  });
}

const HEARTH = { x: 12, z: -56 };
const DRESSING: readonly SetDown[] = [
  { what: 'campfire', ...HEARTH }, ...[[-2.4, 0], [0, -2.4], [2.4, 0]].map(([dx, dz]): SetDown => ({ what: 'bench', x: HEARTH.x + dx, z: HEARTH.z + dz, yaw: yawTo({ x: 0, z: 0 }, { x: dx, z: dz }) + Math.PI })),
  { what: 'weaponRail', x: 25.6, z: -34.6, yaw: EAST }, { what: 'crate', x: 24.6, z: -45, yaw: 0.5 }, { what: 'barrel', x: 25.9, z: -46.3 }, { what: 'tent', x: 47, z: -53, yaw: NORTH, colour: '#4d7a3f' }, { what: 'tent', x: 52, z: -24, yaw: SOUTH, colour: '#7a5a2f' },
  ...[[3, -26.6], [3, -32.2], [26, -31], [34, -31], [34, -49], [26, -49]].map(([x, z]): SetDown => ({ what: 'torch', x, z })),
  ...[[-60, -22], [-30, 24], [6, 6], [70, -10], [-4, -84], [80, -76]].map(([x, z], i): SetDown => ({ what: 'bush', x, z, yaw: i })),
  // up on the platforms
  { what: 'barrel', x: 116 * STUD + 3.4, z: -84 * STUD + 2.2, y: (DECK + 1) * PLATE }, { what: 'crate', x: 116 * STUD + 3.2, z: -84 * STUD - 1.6, y: (DECK + 1) * PLATE, yaw: 0.2 }, { what: 'bench', x: 56 * STUD - 3.4, z: -144 * STUD, y: (DECK + 1) * PLATE, yaw: EAST },
];

const isByAWay = besideWays([WAY_IN, ...WAYS], 7);
export const WOOD_PLACE: WildPlace = {
  shape: levelled([{ ...HOLLOW, skirt: 17 }, ...YEWS.map(({ x, z, up }) => ({ x: x * STUD, z: z * STUD, r: 4, up, skirt: 6 }))]),
  soil: (x, z) => {
    const r = Math.hypot(x - HOLLOW.x, z - HOLLOW.z), uneven = Math.sin(x * 0.27 + Math.sin(z * 0.19) * 2) * Math.cos(z * 0.23);
    return [[[0.045, 0.085, 0.022], 0.55 + 0.25 * uneven], [[0.16, 0.12, 0.055], 0.5 * smooth((HOLLOW.r + uneven * 6 - r) / 10)]];
  },
  kind: (x, z) => (Math.hypot(x - HOLLOW.x, z - HOLLOW.z) < HOLLOW.r - 8 ? 'earth' : 'moss'),
  fine: 2, bricks, giants: crowns,
  trees: () => grove(23, 156, 7.4, 0.8, (x, z) => (
    Math.hypot(x - HOLLOW.x, z - HOLLOW.z) < HOLLOW.r + 6 || isByAWay(x, z) || YEWS.some((yew) => Math.hypot(x - yew.x * STUD, z - yew.z * STUD) < 8) || DRESSING.some((it) => Math.hypot(x - it.x, z - it.z) < 4) ? 0
      : 0.35 + 0.5 * smooth(Math.sin(x * 0.05 + 1) + Math.cos(z * 0.06) + 0.4)
  )),
  arrival: { ...ARRIVAL, yaw: yawTo(ARRIVAL, HOLLOW) }, wayIn: WAY_IN, ways: WAYS,
  dressing: () => DRESSING,
  built: [
    ...OLD_TREES.map(({ x, z, r }) => ({ kind: 'house' as const, x: x * STUD, z: z * STUD, turn: 0, halfX: r * STUD * 0.8, halfZ: r * STUD * 0.8 })),
    ...BRIDGES.map(({ along, x, z, long }) => { const isX = along === 'x'; return { kind: 'bridge' as const, x: (x + (isX ? long / 2 : 0)) * STUD, z: (z + (isX ? 0 : long / 2)) * STUD, turn: 0, halfX: (isX ? long / 2 : 3) * STUD, halfZ: (isX ? 3 : long / 2) * STUD }; }),
  ],
  names: [{ name: 'The tree village', of: 'place', x: 86 * STUD, z: -140 * STUD, halfX: 24, halfZ: 24 }, { name: "The archers' ring", of: 'place', x: STAND.x * STUD, z: STAND.z * STUD, halfX: 4, halfZ: 4 }],
  view: { turn: -0.55, down: 0.5, x: 34, y: 6, z: -46, wide: 92 },
};
