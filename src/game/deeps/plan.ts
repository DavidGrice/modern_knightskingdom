// The Jewel Deeps as they are dug: a quarry of brown rock with the mouth of a mine in its north side, and under the hill the
// great hall of the miners, a chamber for each of the four jewels, and a lake. All of it is laid of the original's own
// bricks, at the size a minifigure has them.
//
// Told in studs from the middle of the place, x to the east and z to the south; heights in courses of bricks from the
// quarry's floor, and those of single bricks in plates (brickwork/lay.ts). The way in goes north, and turns before the hall,
// so that nobody sees the day from down there: but where the shaft lets it fall onto the lake.
import { Color } from 'three';
import { clamp01 } from '@/lib/math';
import { mulberry32, pickWith } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import { BRICK, BRICKS, heap, lay, moved, pile, PLATES, small, studsUnder, turnedBy, type Area } from '../brickwork/lay';
import { COVERED, hollowAt, layRock, rockOf, rough, type Rock, type Seam } from '../brickwork/rock';
import { bench, hipHigh, hipRoof } from '../brickwork/things';
import type { Stone } from '../crafting/jewels';
import type { Brick } from '../data/builds';
import { hilltop, intoTheHill, LAID, LAND, landAt, onMesh, OVER, SHAFT, YARD } from './land';

/** a stud, a plate and a course of bricks, in metres */
export const STUD = 8 * UNIT, PLATE = 3.2 * UNIT, COURSE = BRICK * PLATE;
/** how many plates high a floor's top lies, and how many metres */
export const upOf = (course: number): number => LAID + course * BRICK;
export const heightOf = (course: number): number => upOf(course) * PLATE;

/** a chamber: round, and the highest over its middle; `high` courses there, from its floor to its roof */
export interface Chamber { x: number; z: number; rx: number; rz: number; floor: number; high: number }
export const CHAMBERS = {
  turning: { x: -24, z: -43, rx: 11, rz: 10, floor: 0, high: 12 },
  hall: { x: 26, z: -52, rx: 28, rz: 21, floor: 0, high: 17 },
  ruby: { x: -78, z: -43, rx: 19, rz: 17, floor: 0, high: 14 },
  emerald: { x: 84, z: -54, rx: 19, rz: 18, floor: 3, high: 14 },
  lake: { x: 12, z: -138, rx: 47, rz: 38, floor: -12, high: 21 },
  sapphire: { x: -74, z: -138, rx: 19, rz: 17, floor: -12, high: 14 },
  diamond: { x: 12, z: -210, rx: 22, rz: 18, floor: -18, high: 19 },
} as const satisfies Record<string, Chamber>;

/** the lake, the island in it that the daylight falls on, and the bridge that leads there and on */
export const LAKE = { x: 12, z: -140, rx: 34, rz: 26, floor: CHAMBERS.lake.floor, island: 8 } as const;
export const BRIDGE: readonly Area[] = [{ x: 9, z: -132, w: 6, d: 20 }, { x: 9, z: -168, w: 6, d: 20 }];

/** a way from one chamber to the next: straight, and as high as `high` over its floor, which may be a flight of stairs */
interface Gallery { area: Area; along: 'x' | 'z'; floor: (along: number) => number }
const HIGH = 10;
const down = (from: number, to: number, at: number) => (z: number): number => from - Math.min(from - to, Math.max(0, Math.floor((at - z - 1) / 2) + 1));
const GALLERIES: readonly Gallery[] = [
  { area: { x: -30, z: -40, w: 12, d: 40 }, along: 'z', floor: () => 0 },
  { area: { x: -66, z: -49, w: 34, d: 12 }, along: 'x', floor: () => 0 },
  { area: { x: -18, z: -49, w: 24, d: 12 }, along: 'x', floor: () => 0 },
  { area: { x: 48, z: -60, w: 24, d: 12 }, along: 'x', floor: (x) => Math.min(3, Math.max(0, Math.floor((x - 54) / 2))) },
  { area: { x: 6, z: -108, w: 12, d: 44 }, along: 'z', floor: down(0, -12, -70) },
  { area: { x: -62, z: -144, w: 34, d: 12 }, along: 'x', floor: () => -12 },
  { area: { x: 6, z: -200, w: 12, d: 32 }, along: 'z', floor: down(-12, -18, -174) },
];

/** how far out of the middle a stud is: 1 at the wall, which is not as round as all that */
const outOf = ({ x, z, rx, rz }: Chamber, sx: number, sz: number): number => (
  Math.hypot((sx + 0.5 - x) / rx, (sz + 0.5 - z) / rz) * (0.93 + 0.17 * rough(sx, sz, 5, 1))
);
const inLake = (x: number, z: number): number => 1 - Math.hypot((x + 0.5 - LAKE.x) / LAKE.rx, (z + 0.5 - LAKE.z) / LAKE.rz) * (0.94 + 0.12 * rough(x, z, 4, 5));
const onIsland = (x: number, z: number): boolean => Math.hypot(x + 0.5 - LAKE.x, z + 0.5 - LAKE.z) < LAKE.island * (0.9 + 0.2 * rough(x, z, 3, 6));
/** where the frames of timber stand along a gallery: every so many studs, two of them deep */
const FRAMES = 12;
const inFrame = ({ area, along }: Gallery, x: number, z: number): boolean => ((along === 'z' ? z - area.z : x - area.x) + 2) % FRAMES < 2;

/** what is hollow over a stud: from the floor of the lowest that goes there to the roof of the highest */
function hollow(x: number, z: number): [floor: number, ceil: number] | null {
  let floor = Infinity, ceil = -Infinity;
  for (const one of Object.values(CHAMBERS)) {
    const out = outOf(one, x, z);
    if (out >= 1) continue;
    floor = Math.min(floor, one.floor);
    ceil = Math.max(ceil, one.floor + 1 + 2 * Math.round((4 + (one.high - 5) * Math.sqrt(1 - out * out) + rough(x, z, 5, 3) * 1.8 - 0.9) / 2));
  }
  for (const one of GALLERIES) {
    const { area, along } = one, frame = inFrame(one, x, z), bulge = frame ? 0 : Math.floor(rough(x, z, 5, 4) * 2.4);
    const [a, b, long, broad] = along === 'z' ? [z - area.z, x - area.x, area.d, area.w] : [x - area.x, z - area.z, area.w, area.d];
    if (a < 0 || a >= long || b < -bulge || b >= broad + bulge) continue;
    const at = one.floor(along === 'z' ? z : x), corner = !frame && (b < 2 || b >= broad - 2);
    floor = Math.min(floor, at);
    ceil = Math.max(ceil, at + HIGH - (corner ? 1 + Math.floor(rough(x, z, 4, 7) * 2) : 0));
  }
  if (floor === Infinity) return null;
  // the bed of the lake: one step down at the shore, and two farther out
  const deep = floor === LAKE.floor && !onIsland(x, z) ? inLake(x, z) : 0;
  if (deep > 0) floor -= deep > 0.14 ? 2 : 1;
  const shaft = x >= SHAFT.x && x < SHAFT.x + SHAFT.w && z >= SHAFT.z && z < SHAFT.z + SHAFT.d;
  return [floor, shaft ? SHAFT.top : ceil];
}

/** The brown rock round the quarry: as high as it is at a stud, in courses, or COVERED where the grass lies over it. It goes up
 *  by steps, for it has been quarried so. */
function cliff(x: number, z: number): number {
  const into = intoTheHill(x + 0.5, z + 0.5), grass = onMesh(x + 0.5, z + 0.5) / COURSE;
  if (z >= YARD.d + 12) return grass > 0.2 ? COVERED : 0;
  // it reaches out into the quarry here and there, but not where one goes in
  const mouth = z < 6 && Math.abs(x + 0.5 - CHAMBERS.turning.x) < 11;
  const foot = mouth ? 0 : Math.floor(rough(x, z, 6, 11) * 4), deep = into + foot - (into > 0 ? 0 : 3);
  if (deep <= 0) return 0;
  const low = 1 - 0.94 * clamp01((z - 10) / YARD.d); // (it is lower towards the south)
  const wall = mouth ? 15 : 8 + Math.floor(rough(x, z, 8, 13) * 4), step = Math.floor((deep - 1) / 6 + rough(x, z, 6, 15) * 0.5);
  const high = Math.min(Math.round(low * (wall + step * 7) / 2 + rough(x, z, 4, 14) * 1.4 * low) * 2, Math.floor(hilltop(x, z) / COURSE) - 1);
  return high > grass + 0.6 ? Math.max(1, high) : COVERED;
}

/** All the rock there is: round the quarry, and the hill with what is hollow in it. */
export function deepRock(): Rock {
  const area: Area = { x: OVER.x, z: OVER.z, w: OVER.w, d: OVER.d + YARD.d + 12 }, inShaft = (x: number, z: number) => x >= SHAFT.x && x < SHAFT.x + SHAFT.w && z >= SHAFT.z && z < SHAFT.z + SHAFT.d;
  const rock = rockOf(area, (x, z) => (inShaft(x, z) ? SHAFT.top : z >= 0 || onSlope(x, z) ? cliff(x, z) : COVERED), hollow);
  // no single stones look out of the grass at the edge of the cliff, and no tufts of grass out of the stones
  const { top } = rock, { w, d } = area, was = top.slice();
  for (let z = OVER.d - 44; z < d - 2; z++) {
    for (let x = 2; x < w - 2; x++) {
      const i = z * w + x, round: number[] = [];
      if (was[i] <= 0) continue;
      for (let k = -2; k <= 2; k++) for (let j = -2; j <= 2; j++) round.push(was[i + k * w + j]);
      const bare = round.filter((high) => high > 0 && high < COVERED), isCovered = was[i] === COVERED;
      if (isCovered ? bare.length > 15 : bare.length < 10) top[i] = isCovered ? Math.max(Math.max(...bare), Math.ceil(onMesh(area.x + x + 0.5, area.z + z + 0.5) / COURSE + 0.6)) : COVERED;
    }
  }
  return rock;
}
/** where the hillside north of the quarry is, which the rock lies over */
const onSlope = (x: number, z: number): boolean => z > -44 && intoTheHill(x, z) < 44;

const OCHRE = ['#9a6a34', '#86582b', '#a87a42', '#7a4d26'], PALE = ['#b08a52', '#a87a42', '#9a6a34'], RUST = ['#7a4d26', '#86582b', '#6e4224'];
const WOOD = ['#7a4d22', '#6b421d', '#83562a'], DARK = '#3d2611', IRON = '#6e6d6a', STONE = ['#8b8a86', '#7f7e7b', '#96958f'];
/** the rock of the galleries, and what it turns to near each of the jewels */
const DEEP = ['#7d6245', '#73593f', '#8a6d4c', '#695138'], WET = ['#66665f', '#5c5d57', '#727066', '#535551'];
const NEAR: Readonly<Record<Stone, readonly string[]>> = {
  ruby: ['#8f4a38', '#7e4033', '#9c5540', '#744636'], emerald: ['#56754b', '#627f55', '#4b6341', '#6e7b50'],
  sapphire: ['#50648a', '#5a7094', '#48597b', '#66738f'], diamond: ['#6c707a', '#5e626c', '#7f848f', '#54575f'],
};
const JEWELLED = ['ruby', 'sapphire', 'emerald', 'diamond'] as const;

const byHollow = (x: number, course: number, z: number): boolean => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([i, k]) => (hollow(Math.floor(x) + i, Math.floor(z) + k)?.[1] ?? -99) >= course - 1);
/** the colours of the rock: in bands outside, brown in the galleries, grey by the water, and tinged by the jewels in it */
const seam: Seam = (x, course, z) => {
  if (z > -1 || (onSlope(x, z) && !byHollow(x, course, z))) return course % 7 < 2 ? PALE : course % 7 === 4 ? RUST : OCHRE;
  for (const jewel of JEWELLED) if (outOf(CHAMBERS[jewel], x, z) < 1.12 + 0.25 * rough(x, z, 3, 21)) return rough(x, z, 2, 22 + course) < 0.72 ? NEAR[jewel] : DEEP;
  return course < -3 + 4 * rough(x, z, 6, 23) ? WET : DEEP;
};
const LIT = new Color(), GLOW = new Color(1, 0.72, 0.42);
/** Rock and floors near a torch are brighter: so its light is there even while no lamp shines at it, for only the nearest do
 *  (components/places/NearLights.tsx). */
const inTorchlight = (bricks: readonly Brick[]): Brick[] => bricks.map((brick) => {
  const [x, up, z] = brick.at;
  if (z > -2 || !brick.colour) return brick;
  let glow = 0;
  for (const [tx, tz, course] of TORCHES) glow = Math.max(glow, 1 - Math.hypot(x - tx, z - tz, (up - upOf(course) - 12) * 0.4) / 15);
  if (glow <= 0) return brick;
  LIT.set(brick.colour);
  return { ...brick, colour: `#${LIT.lerp(GLOW, glow * glow * 0.3).getHexString()}` };
});
const ground: Seam = (x, course, z) => {
  if (z > -4) return ['#8f7446', '#86693c', '#997d4e', '#7c6137'];
  if (course < LAKE.floor && outOf(CHAMBERS.lake, x, z) < 1 && z > -168) return ['#2f5964', '#2a505a', '#365f66'];
  return course < 0 ? ['#55554f', '#4c4d47', '#5e5d56'] : ['#665d4c', '#6f6553', '#5e5646'];
};

/** the rails: each piece of track from one spot to another, straight */
type Track = readonly [x0: number, z0: number, x1: number, z1: number];
const TURN = CHAMBERS.turning;
export const TRACKS: readonly Track[] = [
  [TURN.x, TURN.z + 5, TURN.x, 46], [TURN.x - 5, TURN.z, -82, TURN.z], [TURN.x + 5, TURN.z, 40, TURN.z],
];
/** half the way from one rail to the other */
const GAUGE = 1.5;

/** the sleepers, which lie in the floor, and the rails on them */
function tracks(): { sleepers: Brick[]; rails: Brick[] } {
  const sleepers: Brick[] = [], rails: Brick[] = [];
  for (const [x0, z0, x1, z1] of TRACKS) {
    const across = z0 === z1, from = across ? Math.min(x0, x1) : z0, long = Math.abs(across ? x1 - x0 : z1 - z0), up = upOf(0);
    const at = (along: number, aside: number): [number, number] => (across ? [from + along, z0 + aside] : [x0 + aside, from + along]);
    for (let i = 1.5; i < long; i += 3) {
      const [x, z] = at(i, 0);
      sleepers.push({ what: 'tiles/06_l663600', at: [x, up - 1, z], turn: across ? 1 : 0, colour: WOOD[Math.floor(i) % 3] });
    }
    for (let i = 0; i < long;) {
      const piece = long - i >= 8 ? { what: 'tiles/08_l416200', long: 8 } as const : { what: 'tiles/00_l307000', long: 1 } as const;
      for (const side of [-GAUGE, GAUGE]) {
        const [x, z] = at(i + piece.long / 2, side);
        rails.push({ what: piece.what, at: [x, up, z], turn: across ? 0 : 1, colour: IRON });
      }
      i += piece.long;
    }
    // a buffer at the end that is not at the turntable
    const end = Math.hypot(x0 - TURN.x, z0 - TURN.z) > 6 ? [x0, z0] : [x1, z1], turn = across ? 1 : 0;
    rails.push(...moved(turnedBy([
      ...[-GAUGE, GAUGE].flatMap((side) => pile('basic/00_l300500', side, 0, 1, 1, '#a3241c')),
      { what: 'basic/12_l301000', at: [0, 1 + BRICK, 0], turn: 1, colour: '#cfcbbf' },
    ], turn), end[0], up, end[1]));
  }
  return { sleepers, rails };
}

/** the turntable, on which a cart is turned from one track to another: boards in the floor, and rails on them */
const BOARDS = 5;
const onTurntable = (x: number, z: number): boolean => Math.hypot(x + 0.5 - TURN.x, z + 0.5 - TURN.z) < BOARDS;

/** frames of timber that hold up the galleries: two posts and a beam to each */
function frames(): Brick[] {
  return GALLERIES.flatMap(({ area, along, floor }) => {
    const long = along === 'z' ? area.d : area.w, from = along === 'z' ? area.z : area.x, broad = along === 'z' ? area.w : area.d;
    const middle = along === 'z' ? area.x + broad / 2 : area.z + broad / 2, bricks: Brick[] = [];
    for (let i = FRAMES - 2; i < long; i += FRAMES) {
      const at = from + i + 1, course = Math.min(floor(at - 1), floor(at)), high = HIGH - 1, up = upOf(course);
      // (on a flight of stairs there is one step under a post, half of it)
      if (floor(at - 1) !== floor(at)) continue;
      const put = (what: Brick['what'], aside: number, plate: number, off: number, turn: number, colour: string): Brick => ({
        what, at: along === 'z' ? [middle + aside, plate, at + off] : [at + off, plate, middle + aside], turn: along === 'z' ? turn : turn + 1, colour,
      });
      for (const side of [-1, 1]) for (let k = 0; k < high / 3; k++) bricks.push(put('basic/28_l3014500', side * (broad / 2 - 1), up + k * 9, 0, 0, WOOD[(i + k) % 3]));
      for (const off of [-0.5, 0.5]) bricks.push(put('basic/22_l611200', 0, up + high * BRICK, off, 1, WOOD[1]));
    }
    return bricks;
  });
}

/** the bridge over the lake: boards on piles, from shore to shore */
function bridge(rnd: () => number): Brick[] {
  const top = upOf(LAKE.floor), bed = (x: number, z: number): number => hollow(Math.floor(x), Math.floor(z))![0];
  return BRIDGE.flatMap((area) => {
    const bricks = lay(small(PLATES, 12, 2), area, top - 1, WOOD, rnd, (x, z) => bed(x, z) < LAKE.floor);
    for (let z = area.z + 2.5; z < area.z + area.d; z += 5) {
      for (const x of [area.x + 0.5, area.x + area.w - 0.5]) {
        if (bed(x, z) === LAKE.floor) continue;
        const high = top - 1 - upOf(bed(x, z)), bricked = Math.floor(high / BRICK);
        bricks.push(
          ...pile('cylindrical/02_l458900', x, z, upOf(bed(x, z)), bricked, DARK), ...pile('cylindrical/04_l614100', x, z, upOf(bed(x, z)) + bricked * BRICK, high % BRICK, DARK),
          ...pile('cylindrical/02_l458900', x, z, top, 2, WOOD[1]),
        );
      }
    }
    return bricks;
  });
}

/** stones that have grown from the roof, where that is level enough to hold one, and those under them */
function dripstones(rock: Rock, rnd: () => number): Brick[] {
  const bricks: Brick[] = [], taken: [number, number][] = [];
  for (const [name, many] of [['lake', 46], ['sapphire', 9], ['diamond', 12], ['hall', 10], ['emerald', 7], ['ruby', 6]] as const) {
    const room = CHAMBERS[name];
    for (let tries = 0, n = 0; n < many && tries < 900; tries++) {
      const way = rnd() * Math.PI * 2, far = 0.25 + rnd() * 0.62, x = Math.round(room.x + Math.cos(way) * room.rx * far), z = Math.round(room.z + Math.sin(way) * room.rz * far);
      const over = [[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([i, k]) => hollowAt(rock, x + i, z + k));
      if (over.some((one) => !one || one[1] !== over[0]![1]) || taken.some(([a, b]) => Math.hypot(a - x, b - z) < 5)) continue;
      if (GALLERIES.some(({ area }) => x > area.x - 2 && x < area.x + area.w + 2 && z > area.z - 2 && z < area.z + area.d + 2)) continue; // (its timbers are there)
      const [, ceil] = over[0]!, colours = name === 'lake' ? WET : name === 'hall' ? DEEP : NEAR[name], colour = pickWith(rnd, colours);
      if (ceil >= SHAFT.top || ceil - room.floor < 9) continue;
      const thick = 1 + Math.floor(rnd() * 2), thin = 1 + Math.floor(rnd() * 3), foot = upOf(ceil);
      bricks.push(...pile('cylindrical/06_l394100', x, z, foot - thick * BRICK, thick, colour), ...pile('cylindrical/02_l458900', x, z, foot - (thick + thin) * BRICK, thin, colour));
      taken.push([x, z]);
      n++;
    }
  }
  return bricks;
}

/** a cart for the ore: where its middle is, which way it stands, and what is in it. It stands on the rails on four wheels. */
export interface Cart { x: number; z: number; course: number; turn: number; jewels: readonly Stone[] }
export const CARTS: readonly Cart[] = [
  { x: TURN.x, z: 34, course: 0, turn: 0, jewels: ['ruby', 'sapphire', 'emerald', 'diamond'] },
  { x: -72, z: TURN.z, course: 0, turn: 1, jewels: ['ruby'] },
  // (two of them, one behind the other: on the turntable, one would be in the way of all who come in)
  { x: 21, z: TURN.z, course: 0, turn: 1, jewels: ['sapphire', 'diamond'] },
  { x: 30, z: TURN.z, course: 0, turn: 1, jewels: ['emerald', 'ruby'] },
];
/** how high the box of a cart stands over the floor, in plates: over the rail and the wheels */
export const CART_UP = 3;
const cart = ({ x, z, course, turn }: Cart): Brick[] => moved(turnedBy([
  ...[-1, 1].flatMap((side) => pile('cylindrical/04_l614100', side * GAUGE, 0, 1, 2, DARK)),
  { what: 'scenery/l301500', at: [0, CART_UP, 0] },
], turn), x, upOf(course), z);

/** crates, barrels and chests that stand about, on the floor of the course: as their files have them */
const GOODS: readonly [what: Brick['what'], x: number, z: number, course: number, turn: number][] = [
  // the quarry
  ['scenery/l248900', -38, 20, 0, 0], ['scenery/l248900', -38, 23, 0, 0], ['scenery/l248900', -35, 21, 0, 0], ['scenery/l301500', -8.5, 26, 0, 0], ['scenery/l301500', 17.5, 16, 0, 0],
  ['scenery/l301500', 40.5, 44, 0, 0], ['scenery/l473800', 36, 50.5, 0, 2], ['scenery/l248900', 23, 58, 0, 0],
  // the hall
  ['scenery/l248900', 40, -37, 0, 0], ['scenery/l248900', 43, -38, 0, 0], ['scenery/l301500', 9.5, -61, 0, 0], ['scenery/l301500', 35.5, -67, 0, 0], ['scenery/l248900', 32, -67, 0, 0],
  // by the jewels
  ['scenery/l473800', 88, -45.5, 3, 2], ['scenery/l248900', -84, -34, 0, 0], ['scenery/l301500', -67.5, -146, -12, 0], ['scenery/l473800', 26, -205.5, -18, 1], ['scenery/l473800', -2, -206.5, -18, 3],
];

/** the winding tower over the shaft: a wall round it, four posts, and a roof over the wheel, whose axle is so many plates up */
const TOWER_HIGH = 13, BEAMS = Math.ceil(TOWER_HIGH / 3) * 9;
export const TOWER = { x: SHAFT.x + SHAFT.w / 2, z: SHAFT.z + SHAFT.d / 2, high: TOWER_HIGH, axle: upOf(SHAFT.top) + BEAMS - 4.5 } as const;
function tower(rnd: () => number): Brick[] {
  const up = upOf(SHAFT.top), { x, z, high } = TOWER, out = SHAFT.w / 2, wall = { x: -out - 2, z: -out - 2, w: 2 * out + 4, d: 2 * out + 4 };
  const posts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([i, k]) => (
    Array.from({ length: Math.ceil(high / 3) }, (_, n): Brick => ({ what: 'basic/28_l3014500', at: [i * (out + 3), n * 9, k * (out + 3)], colour: WOOD[(n + i + 1) % 3] }))
  ));
  const top = BEAMS, over: Area = { x: -out - 4, z: -out - 4, w: 2 * out + 8, d: 2 * out + 8 };
  return moved([
    ...heap(small(BRICKS, 16, 2), wall, 0, 3, STONE, rnd, (sx, _, sz) => Math.max(Math.abs(sx + 0.5), Math.abs(sz + 0.5)) > out),
    ...posts, ...lay(small(BRICKS, 20, 2), over, top, WOOD, rnd, (sx, sz) => Math.max(Math.abs(sx + 0.5), Math.abs(sz + 0.5)) > out + 2),
    // two beams, and what hangs from them to hold the wheel's axle
    ...[-2, 2].flatMap((off) => pile('basic/00_l300500', off + (off < 0 ? 0.5 : -0.5), 0, top - 2 * BRICK, 2, DARK)),
    ...[-2, 2].map((off): Brick => ({ what: 'basic/22_l611200', at: [off + (off < 0 ? 0.5 : -0.5), top, 0], colour: DARK })),
    ...lay(PLATES, over, top + BRICK, [DARK], rnd), ...moved(hipRoof(over.w, over.d, '#8a3a24'), 0, top + BRICK + 1, 0),
  ], x, up, z);
}

/** the foreman's hut in the quarry: walls of stone, a door to the west and a roof of red tiles */
export const HUT = { x: 32, z: 34, w: 14, d: 12 } as const;
function hut(rnd: () => number): Brick[] {
  const { w, d } = HUT, high = 6, area: Area = { x: -w / 2, z: -d / 2, w, d };
  const isDoor = (x: number, y: number, z: number) => x < -w / 2 + 1 && Math.abs(z + 0.5) < 2 && y < 5, isWindow = (x: number, y: number, z: number) => z >= d / 2 - 1 && Math.abs(x + 0.5) < 2 && (y === 2 || y === 3);
  const walls = (x: number, y: number, z: number) => Math.max(Math.abs(x + 0.5) - w / 2, Math.abs(z + 0.5) - d / 2) > -1 && !isDoor(x, y, z) && !isWindow(x, y, z);
  const eaves: Area = { x: -w / 2 - 1, z: -d / 2 - 1, w: w + 2, d: d + 2 };
  return [
    ...Array.from({ length: high }, (_, y) => lay(small(BRICKS, 8, 1), area, y * BRICK, y ? OCHRE : STONE, rnd, (x, z) => walls(x, y, z), y % 2 === 1)).flat(),
    ...lay(PLATES, eaves, high * BRICK, WOOD, rnd), ...moved(hipRoof(eaves.w, eaves.d, '#8a3a24'), 0, high * BRICK + 1, 0),
    { what: 'slim/34_l303100', at: [0, high * BRICK + 1 + hipHigh(eaves.w, eaves.d), 0], colour: '#8a3a24' },
  ];
}

/** where the jewels are sorted: a roof on six posts, and under it a long table with a crate for each kind */
export const SORTING = { x: 6, z: 52, up: BRICK + 1, crates: [-7.5, -2.5, 2.5, 7.5] } as const;
function sorting(rnd: () => number): Brick[] {
  const high = 8;
  return [
    ...[-11, 0, 11].flatMap((x) => [-4, 4].flatMap((z) => pile('cylindrical/06_l394100', x, z, 0, high, WOOD[1]))),
    ...[-6, 6].flatMap((x) => [-4.5, -3.5, 3.5, 4.5].map((z): Brick => ({ what: 'basic/22_l611200', at: [x, high * BRICK, z], turn: 1, colour: WOOD[1] }))),
    ...[-10, -6, -2, 2, 6, 10].map((x, i): Brick => ({ what: 'slim/40_l303000', at: [x, (high + 1) * BRICK, 0], colour: i % 2 ? '#8a3a24' : '#7d3421' })),
    ...[-9, -3, 3, 9].flatMap((x) => [-1, 1].map((z): Brick => ({ what: 'basic/00_l300500', at: [x + 0.5, 0, z * 1.5], colour: DARK }))),
    ...lay(small(PLATES, 48, 4), { x: -11, z: -2, w: 22, d: 4 }, BRICK, WOOD, rnd),
    ...SORTING.crates.map((x): Brick => ({ what: 'scenery/l301500', at: [x, SORTING.up, 0] })),
  ];
}

/** beams that have been cut for the galleries, stacked crosswise */
const timber = (): Brick[] => [0, 1, 2].flatMap((course) => [-4.5, -1.5, 1.5, 4.5].map((off): Brick => (
  { what: 'basic/20_l611100', at: course % 2 ? [0, course * BRICK, off] : [off, course * BRICK, 0], turn: course % 2, colour: WOOD[(course + off + 4.5) % 3 | 0] }
)));

/** a heap of stones and earth, as high as it is wide */
const spoil = (r: number, colours: readonly string[], rnd: () => number): Brick[] => heap(
  small(BRICKS, 8, 2), { x: -r, z: -r, w: 2 * r, d: 2 * r }, 0, r, colours, rnd, (x, y, z) => Math.hypot(x + 0.5, z + 0.5) < (r - y) * (0.85 + 0.25 * rough(x, z, 2, r)),
);

/** the mushrooms of the emerald's chamber: where they stand, and how high */
const MUSHROOMS = [[76, -46, 2], [74, -61, 3], [92, -64, 2], [90, -40, 1], [78, -66, 1], [98, -56, 1]] as const;
const mushroom = (high: number, colour: string): Brick[] => [
  ...pile('cylindrical/02_l458900', 0, 0, 0, high, '#d9d2bd'), { what: 'cylindrical/08_l474000', at: [0, high * BRICK, 0], colour }, { what: 'cylindrical/04_l614100', at: [0, high * BRICK + 1, 0], colour },
];

/** what a table and two benches are laid of, in the middle of the hall */
const table = (): Brick[] => [
  ...[-3, 3].flatMap((x) => [-1, 1].map((z): Brick => ({ what: 'basic/00_l300500', at: [x + (x < 0 ? -0.5 : 0.5), 0, z * 0.5], colour: DARK }))),
  ...lay(small(PLATES, 16, 4), { x: -4, z: -2, w: 8, d: 4 }, BRICK, WOOD, mulberry32(2)),
];

/** All of the Jewel Deeps: the rock, the floors in it, what has been built there, and the crystals. */
export function deeps(): { rock: Rock; faces: Brick[]; floors: Brick[]; works: Brick[]; crystals: Brick[] } {
  const rnd = mulberry32(29), rock = deepRock(), { sleepers, rails } = tracks();
  const inFloor = new Set(sleepers.flatMap(({ at: [x, , z], turn }) => Array.from({ length: 6 }, (_, i) => (
    turn ? `${Math.floor(x)} ${z - 3 + i}` : `${x - 3 + i} ${Math.floor(z)}`
  ))));
  const bare = (x: number, z: number) => !inFloor.has(`${x} ${z}`) && !onTurntable(x, z);
  const inYard = (x: number, z: number): boolean => {
    if (z < 0 || cliff(x, z)) return false;
    return YARD.d - z > 6 * rough(x, z, 4, 31) || Math.abs(x + 0.5 - TURN.x) < 7;
  };
  const { faces, floors } = layRock(rock, small(BRICKS, 16, 2), LAID, { rock: seam, floor: ground }, rnd, bare), under = [
    ...floors,
    ...lay(PLATES, YARD, LAID - 1, [''], rnd, (x, z) => inYard(x, z) && bare(x, z)).map((one): Brick => ({ ...one, colour: pickWith(rnd, ground(0, 0, 0)) })),
    ...lay(small(PLATES, 24), { x: TURN.x - BOARDS, z: TURN.z - BOARDS, w: 2 * BOARDS, d: 2 * BOARDS }, LAID - 1, WOOD, rnd, onTurntable), ...sleepers,
  ];
  const put = (bricks: readonly Brick[], x: number, course: number, z: number): Brick[] => moved(bricks, x, upOf(course), z);
  // (each work by a chance of its own: or a stone more in the rock, and all of them are laid anew)
  const by = (work: number) => mulberry32(290 + work);
  return {
    rock,
    faces: inTorchlight(faces),
    floors: inTorchlight(under),
    crystals: CRYSTALS.flatMap(({ bricks }) => bricks),
    works: [
      ...rails, ...frames(), ...bridge(by(1)), ...dripstones(rock, by(2)), ...CARTS.flatMap(cart), ...tower(by(3)),
      ...GOODS.map(([what, x, z, course, turn]): Brick => ({ what, at: [x, upOf(course), z], turn })),
      // the rails on the turntable
      ...[-GAUGE, GAUGE].map((side): Brick => ({ what: 'tiles/08_l416200', at: [TURN.x, upOf(0), TURN.z + side], colour: IRON })),
      ...put(hut(by(4)), HUT.x, 0, HUT.z), ...put(spoil(6, OCHRE, by(5)), -36, 0, 46), ...put(sorting(by(6)), SORTING.x, 0, SORTING.z), ...put(timber(), 8, 0, 14), ...put(timber(), -40, 0, 8), ...put(spoil(4, RUST, by(7)), 38, 0, 12), ...put(spoil(4, DEEP, by(8)), 44, 0, -58),
      ...put(table(), 27, 0, -56), ...put(bench(WOOD[0], DARK), 27, 0, -60), ...put(turnedBy(bench(WOOD[2], DARK), 2), 27, 0, -52),
      ...MUSHROOMS.flatMap(([x, z, high]) => put(mushroom(high, high > 1 ? '#3fae5c' : '#8fd06a'), x + 0.5, CHAMBERS.emerald.floor, z + 0.5)),
    ],
  };
}

/** the colour of each jewel, as light shines through it */
export const COLOURS: Readonly<Record<Stone, string>> = { ruby: '#f01030', sapphire: '#1c58ff', emerald: '#0fb850', diamond: '#b4d0ea' };

/** A brick 2 by 2 studs wide that runs out into one stud, and one that is upright at one of its corners and runs up to that.
 *  Which corner that is, by its turns: north-east, north-west, south-west, south-east. */
const POINT = 'wedge/22_l368800', LEANS = 'wedge/28_l368500', BLOCK = 'basic/26_l300300', BUD = 'castle_accessories/00_l3015300';
const CORNERS: readonly (readonly [x: number, z: number])[] = [[1, -1], [-1, -1], [-1, 1], [1, 1]];
/** ...and such a one at (x, z) that leans towards (toX, toZ) */
const leaning = (x: number, up: number, z: number, toX: number, toZ: number): Brick => (
  { what: LEANS, at: [x, up, z], turn: CORNERS.findIndex(([i, k]) => i === (toX < x ? -1 : 1) && k === (toZ < z ? -1 : 1)), colour: '' }
);

/** A cluster of crystals in the rock: which jewel they are of, the middle of the highest of them (studs), and the course they
 *  stand on. They are laid of the original's steep slopes, and its jewels grow round their feet. */
export interface Cluster { jewel: Stone; x: number; z: number; course: number; bricks: readonly Brick[] }

/** The crystals of all four chambers: by the wall in clusters, and in each chamber a great one with others round it, the largest in
 *  the diamonds'. */
export const CRYSTALS: readonly Cluster[] = (() => {
  const rnd = mulberry32(41), found: Cluster[] = [], tint = new Color();
  // none grow where something else stands
  const taken = new Set([
    ...GOODS.flatMap(([what, x, z, , turn]) => studsUnder({ what, at: [x, 0, z], turn })).flatMap(([x, z]) => [0, 0.5].flatMap((i) => [0, 0.5].map((k) => `${Math.floor(x + i)} ${Math.floor(z + k)}`))),
    ...MUSHROOMS.flatMap(([x, z]) => Array.from({ length: 9 }, (_, i) => `${x - 1 + (i % 3)} ${z - 1 + Math.floor(i / 3)}`)),
  ]);
  /** whether there is room for one so many studs wide (their north-west corner: x, z), and so many courses high; if so, it is taken */
  const take = (x: number, z: number, wide: number, course: number, high: number): boolean => {
    const on = Array.from({ length: wide * wide }, (_, i) => [x + (i % wide), z + Math.floor(i / wide)] as const);
    if (on.some(([i, k]) => { const space = hollow(i, k); return !space || space[0] !== course || space[1] <= course + high || taken.has(`${i} ${k}`); })) return false;
    for (const [i, k] of on) taken.add(`${i} ${k}`);
    return true;
  };
  /** `high`: of the highest, which reaches `broad` studs to each side of its middle, and `many` stand round it */
  const cluster = (jewel: Stone, x: number, z: number, course: number, high: number, many: number, broad: 1 | 2 = 2) => {
    const bricks: Brick[] = [], up = upOf(course);
    /** (no two are as bright, and each is the brighter the nearer to its point) */
    const grown = (some: readonly Brick[], courses: number) => {
      const bright = 0.62 + rnd() * 0.38;
      bricks.push(...some.map((one): Brick => ({ ...one, colour: `#${tint.set(COLOURS[jewel]).multiplyScalar(bright * Math.min(1, 0.55 + 0.45 * (one.at[1] - up + BRICK) / (courses * BRICK))).getHexString()}` })));
    };
    if (!take(x - broad, z - broad, 2 * broad, course, high)) return;
    grown(broad === 1 ? [...pile(BLOCK, x, z, up, high - 2, ''), ...pile(POINT, x, z, up + (high - 2) * BRICK, 1, '')] : [
      ...CORNERS.flatMap(([i, k]) => [...pile(BLOCK, x + i, z + k, up, high - 5, ''), leaning(x + i, up + (high - 5) * BRICK, z + k, x, z)]), ...pile(POINT, x, z, up + (high - 2) * BRICK, 1, ''),
    ], high);
    for (let i = 0; i < many; i++) {
      // those that lean on it first, and the jewels last
      const share = i / many, what = share < 0.4 ? 'leaning' : share < 0.6 ? 'point' : 'bud', wide = what === 'bud' ? 1 : 2, on = what === 'bud' ? 0 : Math.floor(rnd() * Math.max(1, high - 3) * 0.6);
      for (let tries = 0; tries < 12; tries++) {
        const way = rnd() * Math.PI * 2, far = broad + (what === 'bud' ? 0.5 + rnd() * (1.5 + broad) : 1 + rnd() * tries * 0.25);
        const [mx, mz] = [x + Math.cos(way) * far, z + Math.sin(way) * far].map((v) => (wide === 1 ? Math.floor(v) + 0.5 : Math.round(v)));
        const courses = on + (what === 'leaning' ? 3 : what === 'point' ? 2 : 1);
        if (!take(mx - wide / 2, mz - wide / 2, wide, course, courses)) continue;
        const top = up + on * BRICK, foot = pile(BLOCK, mx, mz, up, on, '');
        grown(what === 'bud' ? pile(BUD, mx, mz, up, 1, '', i % 4) : [...foot, what === 'point' ? { what: POINT, at: [mx, top, mz], colour: '' } : leaning(mx, top, mz, x, z)], courses);
        break;
      }
    }
    found.push({ jewel, x, z, course, bricks });
  };
  const { ruby, sapphire, emerald, diamond } = CHAMBERS;
  cluster('diamond', diamond.x, diamond.z - 3, diamond.floor, 12, 26);
  cluster('sapphire', sapphire.x - 4, sapphire.z - 2, sapphire.floor, 8, 16);
  cluster('ruby', ruby.x - 6, ruby.z - 7, ruby.floor, 8, 16);
  cluster('emerald', emerald.x + 6, emerald.z - 5, emerald.floor, 8, 16);
  for (const jewel of JEWELLED) {
    const room = CHAMBERS[jewel], { x, z, rx, rz, floor } = room, many = jewel === 'diamond' ? 8 : 9;
    for (let i = 0; i < many; i++) {
      const way = (i + 0.5 + (rnd() - 0.5) * 0.5) / many * Math.PI * 2;
      // outwards from the middle to the wall
      let far = 0.5;
      while (outOf(room, x + Math.cos(way) * rx * far, z + Math.sin(way) * rz * far) < 0.87) far += 0.02;
      const at = [Math.round(x + Math.cos(way) * rx * far), Math.round(z + Math.sin(way) * rz * far)] as const;
      if (GALLERIES.some(({ area }) => at[0] > area.x - 4 && at[0] < area.x + area.w + 4 && at[1] > area.z - 3 && at[1] < area.z + area.d + 3)) continue;
      cluster(jewel, at[0], at[1], floor, 3 + Math.floor(rnd() * 5), 4 + Math.floor(rnd() * 5), 1);
    }
  }
  return found;
})();

/** the torches: x and z in studs, and the course they stand on */
export const TORCHES: readonly [x: number, z: number, course: number][] = [
  [-32, 3, 0], [-16, 3, 0], [22, 26, 0], [-28, -21, 0], [-20, -33, 0], [-33, -36, 0], [-50, -39, 0], [-6, -47, 0], [6, -40, 0], [16, -66, 0], [36, -36, 0], [47, -50, 0], [60, -50, 3],
  [8, -82, -6], [16, -94, -12], [8, -106, -12], [30, -106, -12], [-8, -108, -12], [-30, -131, -12], [7, -136, -12], [17, -144, -12], [-46, -143, -12], [54, -138, -12], [7, -171, -12], [17, -189, -18],
];

/** how much under the ground a spot is (metres): 0 in the open and at the mouth of the mine, 1 from its first turning on */
export function underAt(x: number, y: number, z: number): number {
  const [sx, sz] = [x / STUD, z / STUD];
  if (sz > 0 || sx < OVER.x || sx > OVER.x + OVER.w || sz < OVER.z || y > landAt(sx, sz) - 0.4) return 0;
  const aside = Math.abs(sx - TURN.x);
  return aside < 26 && sz > TURN.z - 12 ? 0.5 * clamp01((-3 - sz) / 32) + 0.5 * clamp01((aside - 9) / 15) : 1;
}

/** where the land over the mine is left open: over the shaft, and where the mouth goes in under the rock of the quarry */
export const openLand = (x: number, z: number): boolean => (
  (x === SHAFT.x && z === SHAFT.z) || (x >= -32 && x < -16 && z >= -3 * LAND.cell && z < 0)
);

/** Which part of the place a brick is seen in: the open, the mine, or the mouth of the mine, which is seen from both. */
export function partOf({ at: [x, up, z] }: Brick): 'open' | 'mouth' | 'deep' {
  const { x: tx, z: tz } = CHAMBERS.turning;
  if (z < 4 && z > tz - 14 && Math.abs(x - tx) < 16 && up < upOf(14)) return 'mouth';
  return z > -20 || up > upOf(SHAFT.top) - 1 || (z > -46 && up > upOf(22)) ? 'open' : 'deep';
}
