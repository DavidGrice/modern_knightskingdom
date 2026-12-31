// The large buildings of a homestead that is doing well. The original has none of them, so each is laid here brick by brick
// (laying.ts), its front where z is greatest.
import { UNIT } from '@/lib/scale';
import { GATE, layOut, PLATE_UNITS, STUD_UNITS, type Brick, type Build } from './builds';
import { BLUE, board, bricks, HAY, lay, plates, post, STONE, steepRoof, upTo, WHITE, WOOD } from './laying';

/** a window, a log four studs long, a corbel (a brick that slopes outward from below), and a window twice as tall */
const WINDOW = 'windows_doors/02_l3004500', LOG = 'castle/06_l3013700', CORBEL = 'wedge/18_l366000', TALL = 'windows_doors/00_l3004400';
const [, , BEAM] = WOOD, DAUB = '#e0cd98', GOLD = '#d9a92e', SLATE = '#3f5670';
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

/** four corner pieces that make a steep roof of 4 x 4, and a point on it */
const spire = (x: number, up: number, z: number, colour: string): Brick[] => [
  ...([[0, 2], [2, 2], [2, 0], [0, 0]] as const).map(([a, b], t) => lay('wedge/28_l368500', x + a, up, z + b, colour, t)),
  lay('cylindrical/12_l603700', x + 1, up + 9, z + 1, colour), lay('cylindrical/04_l614100', x + 1.5, up + 19, z + 1.5, GOLD), lay('cylindrical/02_l458900', x + 1.5, up + 20, z + 1.5, GOLD),
];
/** the pale stone of a chapel, above its foot */
const c = (i: number): string => ['#b9b4a6', '#c4bfb1', '#aea99b'][i % 3];
/** A chapel: a nave with three tall windows to either side and buttresses between them, and before it a tower with a bell, whose foot
 *  is the porch. */
export const CHAPEL: Build = { unit: UNIT, of: [
  ...[2, 7].flatMap((x) => [
    ...bricks('z', x, 0, 1, [4, s(0)], [6, s(1)]), ...bricks('z', x, 3, 1, [6, s(2)], [4, s(0)]),
    ...[1, 4, 7, 10].flatMap((z) => post(x, 6, z, 3, c(z))), ...[2, 5, 8].flatMap((z) => [lay(TALL, x, 6, z, WHITE), ...plates('z', x, 14, z, [2, WHITE])]),
    ...bricks('z', x, 15, 1, [6, c(0)], [4, c(1)]), ...bricks('z', x, 18, 1, [4, c(2)], [6, c(0)]), ...plates('z', x, 21, 1, [4, BEAM], [6, BEAM]),
  ]),
  ...[1, 4, 7, 10].flatMap((z) => [lay('wedge/08_l446000', 0, 0, z, s(z)), lay('wedge/08_l446000', 8, 0, z, s(z + 1), 2)]),
  // behind the altar: two windows side by side
  ...upTo(2).flatMap((i) => bricks('x', 3, 3 * i, 1, [4, s(i)])), ...[3, 5].flatMap((x) => [lay(TALL, x, 6, 1, WHITE, 1), ...plates('x', x, 14, 1, [2, WHITE])]), ...upTo(2).flatMap((i) => bricks('x', 3, 15 + 3 * i, 1, [4, c(i)])),
  ...[1, 10].flatMap((z) => [...plates('x', 3, 21, z, [4, BEAM]), ...bricks('x', 3, 22, z, [4, c(z)]), ...bricks('x', 4, 25, z, [2, c(z + 1)])]),
  ...shift(steepRoof(22, [8, SLATE], [2, SLATE]).filter((b) => b.at[2] < 11), 1, 1),
  // the tower
  ...upTo(6).flatMap((i) => (i < 3 ? [...[3, 6].flatMap((x) => bricks('z', x, 3 * i, 11, i % 2 ? [3, s(i)] : [1, s(i)], i % 2 ? [1, s(i + 1)] : [3, s(i + 1)]))] : i === 3 || i === 4 ? [3, 6].flatMap((x) => bricks('z', x, 3 * i, 11, [3, c(i)])) : [...[3, 6].flatMap((x) => bricks('z', x, 15, 11, [4, c(1)])), ...bricks('x', 4, 15, 14, [2, c(2)])])),
  lay('arches/04_l618200', 3, 9, 14, c(1), 1),
  ...[4, 5].map((x) => board(x, 0, 12, x % 2 ? '#7d2020' : '#8c2a26')), ...bricks('x', 4, 15, 11, [2, c(0)]),
  ...upTo(6).flatMap((i) => [...[3, 6].flatMap((x) => bricks('z', x, 18 + 3 * i, 11, i % 2 ? [4, c(i)] : [2, c(i)], ...(i % 2 ? [] : [[2, c(i + 1)] as const]))), ...[11, 14].flatMap((z) => bricks('x', 4, 18 + 3 * i, z, [2, c(i + 2)]))]),
  // (across the inside, that nobody is caught there when it goes up: testing/traps.ts)
  lay('basic/16_l375400', 4.5, 0, 2, WOOD[2], 1), ...[8, 10].map((z) => lay('basic/08_l245400', 4.5, 0, z, WOOD[2], 1)), ...[18, 27].map((up) => lay('basic/28_l3014500', 4, up, 12, BEAM)),
  // where the bell hangs
  lay('slim/34_l303100', 3, 36, 11, BEAM), ...[3, 6].flatMap((x) => [11, 14].flatMap((z) => post(x, 37, z, 3, WHITE))),
  lay('slim/34_l303100', 3, 46, 11, BEAM), ...spire(3, 47, 11, SLATE),
  lay('scenery/l374100', 0, 0, 12), lay('scenery/l374100', 7.3, 0, 12),
] };

/** a course of an eight-sided tower, 8 studs across; `gap` is laid between its corners to the back, left, right and front */
const eight = (up: number, colour: string, gap: readonly (string | null)[]): Brick[] => [
  lay('castle/16_l246200', 0, up, 0, colour, 0), lay('castle/16_l246200', 0, up, 5, colour, 1), lay('castle/16_l246200', 5, up, 5, colour, 2), lay('castle/16_l246200', 5, up, 0, colour, 3),
  ...(gap[0] ? bricks('x', 3, up, 0, [2, gap[0]]) : []), ...(gap[1] ? bricks('z', 0, up, 3, [2, gap[1]]) : []), ...(gap[2] ? bricks('z', 7, up, 3, [2, gap[2]]) : []), ...(gap[3] ? bricks('x', 3, up, 7, [2, gap[3]]) : []),
];
/** the battlement that goes round the top of one */
const crown = (up: number, colour: string): Brick[] => [lay('castle/20_l606600', 0, up, 4, colour, 0), lay('castle/20_l606600', 0, up, 0, colour, 2)];
/** what fills the inside of a tower, four studs square and so many courses high */
const core = (x: number, up: number, z: number, high: number): Brick[] => [0, 2].flatMap((a) => [0, 2].flatMap((b) => [
  ...upTo(Math.floor(high / 3)).map((i) => lay('basic/28_l3014500', x + a, up + 9 * i, z + b, BEAM)),
  ...upTo(high % 3).map((i) => lay('basic/26_l300300', x + a, up + 9 * Math.floor(high / 3) + 3 * i, z + b, BEAM)),
]));
/** the dark stone of the tower */
const d = (i: number): string => ['#7f7f7d', '#8c8c89', '#73736f'][i % 3];
/** a pointed roof of 6 x 6 on a floor of its own, flat on top for two studs either way */
const pointedRoof = (x: number, up: number, z: number, colour: string): Brick[] => [
  lay('slim/44_l395800', x, up, z, BEAM),
  ...([[0, 3], [3, 3], [3, 0], [0, 0]] as const).map(([a, b], t) => lay('wedge/46_l367500', x + a, up + 1, z + b, colour, t)),
  ...([[0, 2], [2, 2], [2, 0], [0, 0]] as const).map(([a, b], t) => lay('wedge/28_l368500', x + 1 + a, up + 4, z + 1 + b, colour, t)),
];
/** which sides of a course are left open, for the door and the windows */
const OPEN: Readonly<Record<number, readonly number[]>> = { 0: [3], 1: [3], 2: [3, 1], 3: [3, 1], 4: [3, 1], 6: [2, 3], 7: [2, 3], 8: [2, 3], 10: [1], 11: [1], 12: [1] };
/** A tower for ravens: slim and eight-sided, eight studs across, with a loft on top of it that is open to all sides, under its own roof. */
export const RAVEN_TOWER: Build = { unit: UNIT, of: [
  ...upTo(14).flatMap((i) => eight(3 * i, i % 4 === 3 ? '#a9a59b' : d(i), [0, 1, 2, 3].map((k) => (OPEN[i]?.includes(k) ? null : d(i + k))))),
  ...[3, 4].map((x) => board(x, 0, 7, x % 2 ? w(0) : w(2))),
  lay(WINDOW, 0, 6, 3, WHITE), ...plates('z', 0, 14, 3, [2, WHITE]), lay(WINDOW, 7, 18, 3, WHITE), ...plates('z', 7, 26, 3, [2, WHITE]), lay(WINDOW, 3, 18, 7, WHITE, 1), ...plates('x', 3, 26, 7, [2, WHITE]), lay(WINDOW, 0, 30, 3, WHITE), ...plates('z', 0, 38, 3, [2, WHITE]),
  ...[0, 4].map((x) => lay('slim/38_l303500', x, 42, 0, BEAM)), ...crown(43, '#a9a59b'),
  // (filled, that nobody is caught in it when it goes up: testing/traps.ts)
  ...core(2, 0, 2, 14),
  // the loft: a floor on four posts, open to all sides, under its roof
  ...[2, 5].flatMap((x) => [2, 5].map((z) => lay('basic/02_l245300', x, 43, z, BEAM))), lay('basic/28_l3014500', 3, 43, 3, BEAM), ...[52, 55].map((up) => lay('basic/26_l300300', 3, up, 3, BEAM)), lay('slim/34_l303100', 2, 58, 2, w(0)),
  ...[2, 5].flatMap((x) => [2, 5].flatMap((z) => post(x, 59, z, 3, BEAM))), ...[3].flatMap((x) => [2, 5].flatMap((z) => plates('x', x, 59, z, [2, HAY]))),
  ...pointedRoof(1, 68, 1, '#2f3b4c'), lay('cylindrical/02_l458900', 3, 81, 3, GOLD), lay('cylindrical/02_l458900', 4, 81, 4, GOLD),
] };

/** the light stone of the gate */
const l = (i: number): string => ['#a4a49f', '#b0b0ab', '#989893'][i % 3];
/** One of its towers, eight-sided and eight studs across, with its left side at `x`: a lion's head looks out of its front, and over
 *  the battlement is a roof on four posts, with room for a guard under it. */
const lionTower = (x: number): Brick[] => shift([
  ...upTo(12).flatMap((i) => eight(3 * i, i % 5 === 4 ? BLUE : l(i), [l(i), i > 6 && i < 10 ? null : l(i + 1), i > 6 && i < 10 ? null : l(i + 2), i > 1 && i < 5 ? null : l(i)])),
  lay('castle/12_l3027400', 3, 6, 5, GOLD, 2), ...[0, 7].flatMap((a) => [lay(WINDOW, a, 21, 3, WHITE), ...plates('z', a, 29, 3, [2, WHITE])]),
  // (filled, that nobody is caught in it when it goes up: testing/traps.ts)
  ...core(2, 0, 1, 12), ...[0, 3, 33].map((up) => lay('basic/26_l300300', 3, up, 5, BEAM)), ...[15, 24].map((up) => lay('basic/28_l3014500', 3, up, 5, BEAM)),
  ...[0, 4].map((a) => lay('slim/38_l303500', a, 36, 0, '#8f8f8c')), ...crown(37, '#c4c4be'),
  ...[1, 6].flatMap((a) => [1, 6].flatMap((z) => post(a, 44, z, 4, '#b0b0ab'))), ...pointedRoof(1, 56, 1, BLUE), lay('cylindrical/12_l603700', 3, 69, 3, BLUE), lay('cylindrical/04_l614100', 3.5, 79, 3.5, GOLD), lay('cylindrical/02_l458900', 3.5, 80, 3.5, GOLD),
], x, 0);
/** what looked to the front looks to the back: so wide and so deep it is, in studs */
const turnedAbout = (of: readonly Brick[], wide: number, deep: number): Brick[] => (
  of.map(({ at: [x, up, z], turn = 0, ...brick }) => ({ ...brick, at: [wide - x, up, deep - z], turn: turn + 2 }))
);
/** The strongest of gates: the one in the front of King Leo's castle (builds.ts), between two towers. As with a wall its outside is at
 *  the back. It is drawn a little larger than life, so that it fills five squares of the building grid between two walls. */
export const LION_GATE: Build = { unit: 10 / (26 * STUD_UNITS), of: [
  ...GATE.of.map((frame) => ({ ...frame, at: [13, 0, 4] as const })), ...turnedAbout([...lionTower(0), ...lionTower(18)], 26, 8),
] };

/** A house for whoever writes the chronicle: one room, open to the front under a wide arch, with books along the back wall and the desk
 *  between them where the chronicle lies. */
export const SCRIBES_HOUSE: Build = { unit: UNIT, of: [
  ...upTo(6).flatMap((i) => [
    ...[0, 11].flatMap((x) => (i > 1 && i < 5 ? [...post(x, 3 * i, 1, 1, BEAM), ...bricks('z', x, 3 * i, 2, [2, DAUB]), ...bricks('z', x, 3 * i, 6, [2, DAUB]), ...post(x, 3 * i, 8, 1, BEAM)] : i < 2 ? bricks('z', x, 3 * i, 1, i ? [2, s(1)] : [6, s(0)], i ? [6, s(2)] : [2, s(1)]) : bricks('z', x, 3 * i, 1, [8, BEAM]))),
    ...bricks('x', 1, 3 * i, 1, [4, i < 2 ? s(i) : DAUB], [6, i < 2 ? s(i + 1) : DAUB]),
  ]),
  ...[0, 11].flatMap((x) => [lay(WINDOW, x, 6, 4, WHITE), ...plates('z', x, 14, 4, [2, BEAM])]),
  // the arch: two halves
  ...[1, 10].flatMap((x) => post(x, 0, 8, 2, s(x))), lay('arches/06_l233900', 1, 6, 8, '#c4bfb1', 1), lay('arches/06_l233900', 6, 6, 8, '#c4bfb1', 3),
  // cupboards against the back wall, books on them, and between them the desk where the chronicle lies open
  ...[1.5, 7.5].flatMap((x) => [0, 6].map((up) => lay('windows_doors/14_l453201', x, up, 2.1, WOOD[2], 1))),
  ...[2, 3, 8, 9].map((x, i) => lay('basic/00_l300500', x, 12, 2.6, ['#8c2a26', '#1c3fa8', '#3d5c33', '#d9a92e'][i])),
  ...[0, 3].map((up) => lay('basic/26_l300300', 5, up, 2, WOOD[1])), lay('slim/14_l302200', 5, 6, 2, WOOD[0]), lay('tiles/10_l306800', 5, 7, 2, WHITE),
  // the gables and the roof
  ...[0, 11].flatMap((x) => bricks('z', x, 18, 3, [4, DAUB])),
  ...upTo(3).flatMap((k) => [...upTo(2).flatMap((i) => [lay('wedge/50_l329700', 4 * k, 18 + 3 * i, 2 * i, '#3d6b5c', 1), lay('wedge/50_l329700', 4 * k, 18 + 3 * i, 7 - 2 * i, '#3d6b5c', 3)]), lay('wedge/42_l329900', 4 * k, 24, 4, '#3d6b5c', 1)]),
] };

/** The mill's four sails, as they lie on the ground about their hub: a spar of plates and a lath beside it, and slats of white cloth on both. */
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
const inMill = spotsIn(WINDMILL), inChapel = spotsIn(CHAPEL), inTower = spotsIn(RAVEN_TOWER);
/** where the door of each is, in its front, at half a man's height */
export const MILL_DOOR = inMill(6, 4.5, 10), CHAPEL_DOOR = inChapel(5, 4.5, 14);
/** ...and the end of the mill's axle, which the hub of its sails is on */
export const MILL_AXLE = inMill(6, 42.5, 13);
/** ...and what the bell of the chapel hangs from, under the floor of its spire. The bell itself swings (components/world/Chapel.tsx) */
export const CHAPEL_BELL = inChapel(5, 46, 13);
/** where ravens sit in their loft: on its floor, at its corners between the posts */
export const PERCHES = [[4, 2.6], [2.6, 4], [5.4, 4]].map(([x, z]) => inTower(x, z < 3 ? 60 : 59, z));
