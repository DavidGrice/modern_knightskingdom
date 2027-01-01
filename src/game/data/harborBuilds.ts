// What a settlement lays by the water (data/phases.ts): the river itself, for none of their places has one, its quay, the ships on it, and
// what stands beside it. All of it can be built at the homestead too. A river runs from the back to the front.
import { GRID_UNIT, UNIT } from '@/lib/scale';
import { mulberry32 } from '@/lib/rng';
import { BRICK, BRICKS, hanging, lay as fill, moved, pile, PLATES, small, type Area } from '../brickwork/lay';
import { hipRoof } from '../brickwork/things';
import { PLATE_UNITS, STUD_UNITS, type Brick, type Build } from './builds';
import { bricks, lay, plates, post, STONE, upTo, WOOD } from './laying';
import { layDeck, layHull, rig, type Hull } from '../wilds/ship';

const STUD = STUD_UNITS * UNIT, PLATE = PLATE_UNITS * UNIT, BED = ['#3f7ca8', '#386f98', '#4685b2'], BANK = ['#8f8b80', '#9c988c', '#827e74', '#a5a195'];

/** how wide the river is with its banks, how wide each of those is, and how long a length of it (studs) */
const RIVER_IS = { wide: 26, bank: 2, long: 24, end: 14 };
/** a length of river, its bed a plate high, between two banks a plate higher; `isWet`: where the water is, of its studs */
const river = (long: number, seed: number, isWet: (x: number, z: number) => boolean, isThere: (x: number, z: number) => boolean = () => true): Brick[] => {
  const { wide } = RIVER_IS, rnd = mulberry32(seed), all: Area = { x: 0, z: 0, w: wide, d: long };
  return [
    ...fill(small(PLATES, 48), all, 0, BED, rnd, isWet), ...fill(small(PLATES, 12), all, 0, BANK, rnd, (x, z) => isThere(x, z) && !isWet(x, z)),
    ...hanging(fill(small(PLATES, 8), all, 1, BANK, rnd, (x, z) => isThere(x, z) && !isWet(x, z), true), () => true),
  ];
};
const { wide: ACROSS, bank, long: LENGTH, end: END } = RIVER_IS;
export const RIVER: Build = { unit: UNIT, of: river(LENGTH, 71, (x) => x >= bank && x < ACROSS - bank) };
/** how far a stud is from the middle of the end of a river, which is at its front: 1 on the line of the round */
const round = (x: number, z: number, less: number): number => Math.hypot((x + 0.5 - ACROSS / 2) / (ACROSS / 2 - less), (END - z - 0.5) / (END - less));
/** ...and where it ends, or comes out of the ground: round, and open to the front */
export const RIVER_END: Build = { unit: UNIT, of: river(END, 72, (x, z) => round(x, z, bank) < 1, (x, z) => round(x, z, 0) < 1) };
/** A length of a moat, narrower than a river, with a bank all round it. */
const DITCH = { wide: 14, bank: 1 };
export const MOAT: Build = { unit: UNIT, of: (() => {
  const { wide, bank: rim } = DITCH, rnd = mulberry32(78), all: Area = { x: 0, z: 0, w: wide, d: LENGTH }, isWet = (x: number, z: number) => Math.min(x, z, wide - 1 - x, LENGTH - 1 - z) >= rim;
  return [
    ...fill(small(PLATES, 48), all, 0, BED, rnd, isWet), ...fill(small(PLATES, 8), all, 0, BANK, rnd, (x, z) => !isWet(x, z)), ...fill(small(PLATES, 6), all, 1, BANK, rnd, (x, z) => !isWet(x, z), true),
  ];
})() };
/** the water in it (metres) */
export const DITCH_WATER = { wide: (DITCH.wide - 2 * DITCH.bank) * STUD, long: (LENGTH - 2 * DITCH.bank) * STUD };
/** the water in them: how high it stands, and how wide and long it is (metres) */
export const FLOWS = { y: 1.65 * PLATE, wide: (ACROSS - 2 * bank) * STUD, long: LENGTH * STUD, end: (END - bank) * STUD };

/** The bridge over a river or a moat: the original's with its torches, as large as a castle's pieces. That begins with a step too high for a
 *  horse at one end, and breaks off at the other, as high as one's belt: so both get a ramp, a plate higher with every stud. */
export const TOWN_BRIDGE: Build = (() => {
  const row = (z: number, from: number, to: number): Brick[] => upTo(to - from).flatMap((i) => plates('x', -3.5, from + i, z, [6, '#3a3a3f']));
  return { unit: GRID_UNIT, of: [
    { what: 'buildings/oc6096b5', at: [0, 0, 0] }, ...row(-13.5, 0, 1), ...row(-12.5, 0, 2), ...row(10.5, 4, 8), ...upTo(7).flatMap((i) => row(11.5 + i, 0, 7 - i)),
  ] };
})();

/** A length of quay: slabs, two bollards, a crate and a barrel, and a crane. The river is on its right. */
export const QUAY: Build = { unit: UNIT, of: [
  ...fill(small(PLATES, 24), { x: 0, z: 0, w: 9, d: LENGTH }, 0, BANK, mulberry32(73)),
  ...[3, 20].flatMap((z) => [lay('cylindrical/00_l306200', 7.5, 1, z, '#3a3a3f'), lay('cylindrical/04_l614100', 7.5, 4, z, '#3a3a3f')]),
  // the crane: a post on a foot, a beam out over the water, and a hook
  lay('basic/26_l300300', 5, 1, 11, STONE[2]), ...upTo(6).map((i) => lay('basic/26_l300300', 5, 4 + BRICK * i, 11, WOOD[i % 3])), ...[11, 12].flatMap((z) => bricks('x', 3, 22, z, [6, WOOD[2]])),
  lay('cylindrical/00_l306200', 8, 19, 11, '#3a3a3f'), ...[11, 12].flatMap((z) => bricks('x', 3, 19, z, [2, STONE[2]])),
  // what has been unloaded
  ...upTo(2).map((i) => lay('basic/30_l300200', 1, 1 + BRICK * i, 4, WOOD[i])), ...upTo(2).map((i) => lay('basic/26_l300300', 1.5, 1 + BRICK * i, 17, WOOD[2 - i])),
] };

const SHIP: Hull = { long: 36, wide: 14, courses: 7, colours: ['#7a5532', '#6d4a2b', '#87603a'], rim: '#a3352b' }, DECK = 4;
/** A trader's ship, its bow to the right: a deck in its hull, and a mast with a striped sail. */
export const TRADE_SHIP: Build = (() => {
  const rnd = mulberry32(74), mast = 2, under = (x: number, z: number): boolean => Math.abs(x - mast + 0.5) < 1 && Math.abs(z + 0.5) < 1;
  // (where the deck lies on its walls the next course of those begins two plates higher, as in the Lantern Harbor: harbor/plan.ts)
  const below = layHull({ ...SHIP, gone: (_x, course) => course > DECK }, 0, rnd), above = layHull({ ...SHIP, gone: (_x, course) => course <= DECK + 1 }, 0, rnd).map((b): Brick => ({ ...b, at: [b.at[0], b.at[1] + 2 - BRICK, b.at[2]] }));
  return { unit: UNIT, of: hanging([
    ...below, ...layDeck(SHIP, DECK, -SHIP.long / 2, SHIP.long / 2, 0, WOOD, rnd, under), ...above,
    ...rig(mast, BRICK, 20, { wide: 12, from: 9, courses: 8, colour: '#efe8d6', stripe: '#b03a30' }, rnd),
  ], ({ at }) => at[1] === 0) };
})();
/** how high its mast is (metres) */
export const MAST = 21 * BRICK * PLATE;
/** A boat to cross the river in, with two benches. */
export const ROWBOAT: Build = (() => {
  const hull: Hull = { long: 18, wide: 8, courses: 2, colours: ['#5f6f6a', '#566560', '#6b7a75'], rim: '#d8c9a0' }, rnd = mulberry32(75);
  return { unit: UNIT, of: [...layHull(hull, 0, rnd), ...[-4, 1].flatMap((x) => [...[-2, 1].map((z) => lay('basic/00_l300500', x, BRICK, z, WOOD[2])), ...plates('z', x, 2 * BRICK, -2, [4, WOOD[0]])])] };
})();

/** A lighthouse for a river: a round tower in red and white, a gallery round its top, and a roof over the fire. */
const TALL = 22, FULL = 18, WIDE = (course: number): number => 5.6 - (course / TALL) * 1.6;
export const LIGHTHOUSE: Build = (() => {
  const rnd = mulberry32(76), R = 6, area: Area = { x: -R, z: -R, w: 2 * R, d: 2 * R }, far = (x: number, z: number) => Math.hypot(x + 0.5, z + 0.5), top = TALL * BRICK;
  return { unit: UNIT, of: hanging([
    ...upTo(TALL).flatMap((course) => fill(small(BRICKS, 8, 2), area, course * BRICK, [Math.floor(course / 4) % 2 ? '#b03a30' : '#e8e2d2'], rnd, (x, z) => far(x, z) < WIDE(course) && (course >= FULL || far(x, z) > WIDE(course) - 2.2), course % 2 === 1)),
    // (its inside is full, for nobody goes up there)
    ...[-2, 0].flatMap((x) => [-2, 0].flatMap((z) => upTo(6).map((i) => lay('basic/28_l3014500', x, 9 * i, z, STONE[i % 3])))),
    ...[0, 1].flatMap((n) => fill(PLATES, area, top + n, ['#5e6165'], rnd, (x, z) => far(x, z) < 5.6, n === 1)),
    ...fill(small(BRICKS, 4, 1), area, top + 2, ['#e8e2d2'], rnd, (x, z) => far(x, z) < 5.6 && far(x, z) >= 4.5),
    ...[-3, 2].flatMap((x) => [-3, 2].flatMap((z) => post(x, top + 2, z, 5, '#5e6165'))),
    ...fill(PLATES, { x: -3, z: -3, w: 6, d: 6 }, top + 2 + 5 * BRICK, ['#5e6165'], rnd), ...moved(hipRoof(6, 6, '#b03a30'), 0, top + 3 + 5 * BRICK, 0),
  ], ({ at }) => at[1] === 0) };
})();
/** where its fire burns (metres) */
export const BEACON = (TALL * BRICK + 2) * PLATE;

/** The wheel of a water mill, laid flat: a ring of two courses on four spokes, with boards across it that the water pushes. */
export const WHEEL: Build = (() => {
  const rnd = mulberry32(77), R = 6, area: Area = { x: -R, z: -R, w: 2 * R, d: 2 * R }, far = (x: number, z: number) => Math.hypot(x + 0.5, z + 0.5);
  const isSpoke = (x: number, z: number) => Math.min(Math.abs(x + 0.5), Math.abs(z + 0.5)) < 1, isRing = (x: number, z: number) => far(x, z) < 6 && far(x, z) > 4.4;
  return { unit: UNIT, of: [
    ...[0, 1].flatMap((n) => fill(small(PLATES, 12, 2), area, n, WOOD, rnd, (x, z) => isSpoke(x, z) ? far(x, z) < 6 : isRing(x, z), n === 1)),
    ...fill(small(PLATES, 4, 1), area, 2, [WOOD[2]], rnd, (x, z) => isRing(x, z) && (Math.abs(x + 0.5) < 1 || Math.abs(z + 0.5) < 1 || Math.abs(Math.abs(x + 0.5) - Math.abs(z + 0.5)) < 1)),
    ...pile('basic/26_l300300', 0, 0, 2, 1, STONE[2]),
  ] };
})();
export const WHEEL_WIDE = 12 * STUD;
