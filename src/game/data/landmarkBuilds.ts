// The large buildings of a homestead that is doing well. The original has none of them, so each is laid here brick by brick
// (laying.ts), its front where z is greatest.
import { UNIT } from '@/lib/scale';
import { layOut, PLATE_UNITS, STUD_UNITS, type Brick, type Build } from './builds';
import { board, bricks, lay, plates, post, STONE, steepRoof, upTo, WHITE, WOOD } from './laying';

/** a window, a log four studs long, and a corbel: a brick that slopes outward from below */
const WINDOW = 'windows_doors/02_l3004500', LOG = 'castle/06_l3013700', CORBEL = 'wedge/18_l366000';
const [, , BEAM] = WOOD, DAUB = '#e0cd98', GOLD = '#d9a92e';
/** one of the three shades of stone, and of wood */
const s = (i: number): string => STONE[i % 3], w = (i: number): string => WOOD[i % 3];
/** something that is laid already, moved */
const shift = (of: readonly Brick[], x: number, z: number, up = 0): Brick[] => of.map((b) => ({ ...b, at: [b.at[0] + x, b.at[1] + up, b.at[2] + z] as const }));

/** A windmill, twelve studs square: a foot of stone, a gallery on corbels all round it, and over that a narrower room of logs under
 *  a cap. Its sails are no part of it, for they turn (components/world/Windmill.tsx). */
export const WINDMILL: Build = { unit: UNIT, of: [
  ...upTo(5).flatMap((i) => [
    ...[2, 9].flatMap((x) => (i > 1 && i < 5 ? [...bricks('z', x, 3 * i, 2, [2, s(i)]), ...(i === 2 ? [lay(WINDOW, x, 6, 5, WHITE)] : []), ...bricks('z', x, 3 * i, 7, [3, s(i + 1)]), ...bricks('z', x, 3 * i, 4, [1, s(i + 2)])] : bricks('z', x, 3 * i, 2, i % 2 ? [6, s(i)] : [2, s(i)], i % 2 ? [2, s(i + 1)] : [6, s(i + 1)]))),
    ...bricks('x', 3, 3 * i, 2, i % 2 ? [4, s(i)] : [2, s(i + 1)], i % 2 ? [2, s(i + 2)] : [4, s(i)]),
  ]),
  ...[2, 9].flatMap((x) => plates('z', x, 14, 5, [2, s(x)])),
  // the front, with the door under its arch
  ...upTo(5).flatMap((i) => [...bricks('x', 3, 3 * i, 9, [1, s(i)]), ...bricks('x', 8, 3 * i, 9, [1, s(i + 1)])]),
  ...[4, 7].flatMap((x) => post(x, 0, 9, 3, s(x))), lay('arches/04_l618200', 4, 9, 9, s(1), 1), ...[5, 6].map((x) => board(x, 0, 8, x % 2 ? '#3d5c33' : '#466a3a')),
  // corbels
  ...[2, 9].flatMap((x) => [2, 9].map((z) => lay('basic/00_l300500', x, 15, z, s(1)))),
  ...[3, 5, 7].flatMap((a) => [lay(CORBEL, a, 15, 9, w(a), 0), lay(CORBEL, a, 15, 1, w(a), 2), lay(CORBEL, 1, 15, a, w(a + 1), 3), lay(CORBEL, 9, 15, a, w(a + 1), 1)]),
  // the gallery and its railing
  ...[0, 6].flatMap((x) => [0, 6].map((z) => lay('slim/44_l395800', x, 18, z, (x + z) % 12 ? w(0) : w(1)))),
  ...[0, 4, 8].flatMap((a) => [lay('windows_doors/04_l3005500', a, 19, 11, WHITE), lay('windows_doors/04_l3005500', a, 19, 0, WHITE)]),
  ...[0, 11].flatMap((x) => [1, 5].map((z) => lay('windows_doors/04_l3005500', x, 19, z, WHITE, 1))), ...[0, 11].map((x) => lay('basic/06_l324500', x, 19, 9, WHITE)),
  // the room of logs
  ...upTo(6).flatMap((i) => [
    ...[3, 8].flatMap((a) => [3, 8].map((b) => lay('basic/00_l300500', a, 19 + 3 * i, b, BEAM))),
    ...[3, 8].flatMap((x) => (x === 8 && i > 0 && i < 4 ? [...bricks('z', x, 19 + 3 * i, 4, [1, w(i)]), ...bricks('z', x, 19 + 3 * i, 7, [1, w(i)])] : [lay(LOG, x, 19 + 3 * i, 4, w(i))])),
    lay(LOG, 4, 19 + 3 * i, 3, w(i + 1), 1), ...(i > 0 && i < 4 ? [...bricks('x', 4, 19 + 3 * i, 8, [1, w(i)]), ...bricks('x', 7, 19 + 3 * i, 8, [1, w(i)])] : [lay(LOG, 4, 19 + 3 * i, 8, w(i + 1), 1)]),
  ]),
  lay(WINDOW, 8, 22, 5, WHITE), ...plates('z', 8, 30, 5, [2, WHITE]), lay(WINDOW, 5, 22, 8, WHITE, 1), ...plates('x', 5, 30, 8, [2, WHITE]),
  // the cap, and the axle that looks out of it
  ...[2, 6].map((x) => lay('slim/38_l303500', x, 37, 2, BEAM)),
  ...shift([...steepRoof(38, [8, '#a1452a']), ...bricks('x', 2, 38, 1, [4, DAUB]), ...bricks('x', 2, 38, 6, [4, DAUB]), ...bricks('x', 3, 41, 1, [2, DAUB]), lay('basic/36_l245600', 3, 41, 5, BEAM)], 2, 2),
  // across the inside, below and above, that nobody is caught there when it goes up (testing/traps.ts)
  ...[4.5, 6.5].flatMap((x) => [3, 5].map((z) => lay('basic/08_l245400', x, 0, z, WOOD[2], 1))), ...[4, 6].map((z) => lay('basic/08_l245400', 5.5, 19, z, WOOD[2], 1)),
  // sacks before the door
  lay('cylindrical/06_l394100', 10, 0, 10, '#c59567'), lay('cylindrical/06_l394100', 9.5, 3, 10, '#d0a374'), lay('scenery/l248900', 0, 0, 10),
] };
/** Its four sails, as they lie on the ground about their hub: a spar of plates and a lath beside it, and slats of white cloth on both. */
const sail: readonly Brick[] = [
  ...plates('z', -0.5, 0, 1, [8, BEAM], [1, BEAM]), ...plates('z', 2.5, 0, 2, [8, BEAM]),
  ...upTo(4).flatMap((i) => [
    lay('tiles/04_l243100', -0.5, 1, 2 + 2 * i, WHITE), lay('tiles/02_l306900', -0.5, 1, 3 + 2 * i, '#f2eee0'), lay('tiles/02_l306900', 1.5, 1, 3 + 2 * i, '#e2dccb'),
  ]),
];
/** something about the origin, a quarter turned to the left as often as that */
const quarters = (of: readonly Brick[], times: number): Brick[] => (
  of.map(({ at: [x, up, z], turn = 0, ...brick }) => ({
    ...brick, at: ([[x, up, z], [z, up, -x], [-x, up, -z], [-z, up, x]] as const)[times], turn: turn + times,
  }))
);
export const SAILS: Build = { unit: UNIT, of: [
  ...upTo(4).flatMap((times) => quarters(sail, times)), lay('cylindrical/06_l394100', -1, 0, -1, BEAM), lay('cylindrical/04_l614100', -0.5, 3, -0.5, GOLD),
] };

/** two stones, one on the other, and the shaft that turns the upper one: they stand in the room of the mill */
export const MILLSTONES: Build = { unit: UNIT, of: [
  lay('cylindrical/14_l257700', 0, 0, 0, STONE[2]), lay('cylindrical/16_l622200', 0, 3, 0, STONE[1]),
  lay('basic/28_l3014500', 1, 6, 1, w(0)), lay('basic/26_l300300', 1, 15, 1, w(1)),
] };

/** a spot in a build by the stud and by the plate, as its bricks are told, in metres from the middle of its foot */
const spotsIn = (build: Build) => {
  const { bricks: [first] } = layOut(build), [{ at: [x0, , z0] }] = build.of, stud = STUD_UNITS * build.unit;
  return (x: number, up: number, z: number) => ({ x: (x - x0) * stud + first.x, y: up * PLATE_UNITS * build.unit, z: (z - z0) * stud + first.z });
};
const inMill = spotsIn(WINDMILL);
/** where the door of each is, in its front, at half a man's height */
export const MILL_DOOR = inMill(6, 4.5, 10);
/** ...and the end of the mill's axle, which the hub of its sails is on */
export const MILL_AXLE = inMill(6, 42.5, 13);
