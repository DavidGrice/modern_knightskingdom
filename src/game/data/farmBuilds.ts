// What a homestead builds for itself, of the original's loose bricks: a stable, a storehouse, a stockpile and a palisade; and
// the huts of the village, and the table that it has supper at. The original has none of these, so each is laid here brick by brick (laying.ts). The front is where
// z is greatest (fronts.ts), and there the doors are.
import { GRID_UNIT, UNIT } from '@/lib/scale';
import { BROWN, PLATE_UNITS, STUD_UNITS, layOut, type Brick, type Build } from './builds';
import { BENCH } from './campBuilds';
import { TABLE } from './hallBuilds';
import { BLUE, board, bricks, HAY, lay, PLATES, plates, post, RED, SACK, steepRoof, STONE, upTo, WHITE, WOOD } from './laying';

/** something that is laid already, as a part of a larger thing: with its corner at (x, up, z) */
const within = ({ of }: Pick<Build, 'of'>, x: number, up: number, z: number): Brick[] => (
  of.map((brick) => ({ ...brick, at: [brick.at[0] + x, brick.at[1] + up, brick.at[2] + z] }))
);
/** ...and a quarter turned, so that what went from the back to the front goes from the left to the right: it was `wide` studs wide */
const turned = (of: readonly Brick[], wide: number): Brick[] => (
  of.map(({ at: [x, up, z], turn = 0, ...brick }) => ({ ...brick, at: [z, up, wide - x], turn: turn + 1 }))
);

/** the posts and beams that frame a wall, and the daub between those of a hut */
const BEAM = BROWN, DAUB = '#e0cd98';
/** the thatch of a hut (the stable's roof is red, and the storehouse's blue) */
const THATCH = '#cfa73a';
/** ...and the infirmary's roof */
const GREEN = '#3f6b4a';

/** A wall of stakes, 4 m wide, on a sill of stone: ten of them, a few a little taller than the rest, and each with a point. */
export const PALISADE: Build = { unit: GRID_UNIT, of: [
  ...plates('x', 0, 0, 0, [8, STONE[0]], [2, STONE[1]]),
  ...upTo(10).flatMap((x) => {
    const colour = WOOD[(2 * x) % 3], taller = [2, 4, 5, 8].includes(x);
    return [
      board(x, 1, 0, colour),
      ...(taller ? [lay('cylindrical/04_l614100', x, 16, 0, colour)] : []),
      lay('cylindrical/02_l458900', x, taller ? 17 : 16, 0, colour),
    ];
  }),
] };

/** What villagers have gathered, on a floor of planks: a crate with grain and firewood, timber laid crosswise, hewn stone. */
export const STOCKPILE: Build = { unit: UNIT, of: [
  lay('slim/16_l302100', 0, 0, 0, WOOD[1]), lay('slim/14_l302200', 0, 0, 3, WOOD[0]),
  lay('slim/14_l302200', 2, 0, 0, WOOD[2]), lay('slim/16_l302100', 2, 0, 2, WOOD[1]),
  lay('scenery/l301500', 0, 1, 0, undefined, 1), lay('basic/26_l300300', 0.5, 2, 0.5, HAY),
  ...upTo(2).flatMap((z) => [2, 5].map((up) => lay('cylindrical/00_l306200', 2.5, up, 0.5 + z, WOOD[z ? 0 : 2]))),
  ...[1, 3].flatMap((up, i) => [
    ...upTo(2).map((x) => lay(PLATES[2], x, up, 3, WOOD[(x + i) % 3])), ...upTo(2).map((z) => lay(PLATES[2], 0, up + 1, 3 + z, WOOD[z ? 2 : 0], 1)),
  ]),
  lay('tiles/02_l306900', 0, 5, 3, WOOD[1]),
  lay('basic/26_l300300', 2, 1, 3, STONE[0]), ...bricks('x', 2, 4, 3, [2, STONE[1]]), ...bricks('x', 3, 4, 4, [1, STONE[2]]),
] };

/** A house of one room under a steep roof that reaches out over its door, with a barrel and a sack in the dry beside that. Its
 *  walls are six studs apart from outside to outside, and eight long. */
export const STOREHOUSE: Build = { unit: UNIT, of: [
  // stone up to the sills, and before the door to the top of the wall
  ...bricks('z', 1, 0, 1, [3, STONE[0]], [4, STONE[2]], [1, STONE[1]]), ...bricks('z', 1, 3, 1, [2, STONE[1]], [6, STONE[0]]),
  ...bricks('z', 6, 0, 1, [4, STONE[0]], [3, STONE[1]], [1, STONE[2]]), ...bricks('z', 6, 3, 1, [6, STONE[2]], [2, STONE[0]]),
  ...bricks('x', 2, 0, 1, [4, STONE[1]]), ...bricks('x', 2, 3, 1, [3, STONE[0]], [1, STONE[2]]),
  ...post(1, 6, 8, 1, STONE[0]), ...post(6, 6, 8, 1, STONE[0]), lay('arches/10_l330700', 1, 9, 8, STONE[1], 1),
  // two leaves of boards in the arch
  ...upTo(4).map((i) => board(2 + i, 0, 7, WOOD[i % 2 ? 0 : 2])),
  // timber above, and a window on either side
  ...[1, 6].flatMap((x) => [
    ...post(x, 6, 1, 3, BEAM),
    ...upTo(3).flatMap((i) => bricks('z', x, 6 + 3 * i, 2, [2, WOOD[i % 2 ? 0 : 1]], [2], [2, WOOD[i % 2 ? 1 : 0]])),
    lay('windows_doors/02_l3004500', x, 6, 4, STONE[2]), ...plates('z', x, 14, 4, [2, BEAM]),
    ...plates('z', x, 15, 1, [8, BEAM]),
  ]),
  ...upTo(3).flatMap((i) => bricks('x', 2, 6 + 3 * i, 1, [4, WOOD[i % 2 ? 0 : 1]])),
  ...plates('x', 2, 15, 1, [4, BEAM]), ...plates('x', 2, 15, 8, [4, BEAM]),
  // the gables, with a hatch to the loft over the door
  ...bricks('x', 2, 16, 1, [4, WOOD[0]]), ...bricks('x', 2, 16, 8, [1, WOOD[0]], [2, WOOD[2]], [1, WOOD[0]]),
  ...[1, 8].flatMap((z) => bricks('x', 3, 19, z, [2, WOOD[1]])),
  ...steepRoof(16, [8, BLUE], [3, BLUE]),
  // beside the door (no higher than a step on the one side, or whoever is before it as something is built there is shut in)
  lay('scenery/l248900', 0, 0, 9), lay('cylindrical/06_l394100', 6, 0, 9, SACK),
  // (and across the inside, that nobody is caught there when it goes up: testing/traps.ts)
  lay('basic/08_l245400', 2, 0, 4, WOOD[2]), lay('basic/08_l245400', 4, 0, 4, WOOD[2]),
] };

/** Where a villager lives: a room six studs square between posts, of daub over stone, under a roof of thatch. */
export const HUT: Build = { unit: UNIT, of: [
  ...[1, 6].flatMap((x) => [
    ...bricks('z', x, 0, 1, [4, STONE[0]], [2, STONE[1]]), ...bricks('z', x, 3, 1, [2, STONE[2]], [4, STONE[0]]),
    ...[1, 6].flatMap((z) => post(x, 6, z, 3, WOOD[2])),
    ...upTo(3).flatMap((i) => bricks('z', x, 6 + 3 * i, 2, [1, DAUB], [2], [1, DAUB])),
    lay('windows_doors/02_l3004500', x, 6, 3, WOOD[0]), ...plates('z', x, 14, 3, [2, WOOD[2]]),
    ...plates('z', x, 15, 1, [6, WOOD[2]]),
  ]),
  ...bricks('x', 2, 0, 1, [4, STONE[2]]), ...bricks('x', 2, 3, 1, [4, STONE[1]]), ...upTo(3).flatMap((i) => bricks('x', 2, 6 + 3 * i, 1, [4, DAUB])),
  // the front, with a door between two posts of its own
  ...[2, 5].flatMap((x) => post(x, 0, 6, 3, WOOD[2])), lay('arches/04_l618200', 2, 9, 6, WOOD[2], 1), ...[3, 4].map((x) => board(x, 0, 5, WOOD[x % 2])),
  ...[1, 6].flatMap((z) => [...plates('x', 2, 15, z, [4, WOOD[2]]), ...bricks('x', 2, 16, z, [4, DAUB]), ...bricks('x', 3, 19, z, [2, DAUB])]),
  ...steepRoof(16, [8, THATCH]),
  // (and across the inside, as in the storehouse)
  lay('basic/08_l245400', 2, 0, 3, WOOD[2]), lay('basic/08_l245400', 4, 0, 3, WOOD[2]),
] };

/** Two stalls behind arches, high and wide enough for a horse, and a room for the harness behind a door, all under one roof.
 *  Before it are a manger and bales of hay. */
export const STABLE: Build = { unit: UNIT, of: [
  // three walls, stone below and timber above
  ...[0, 15].flatMap((x) => [
    ...bricks('z', x, 0, 1, [8, STONE[0]], [4, STONE[1]]), ...bricks('z', x, 3, 1, [4, STONE[2]], [8, STONE[0]]),
    ...post(x, 6, 1, 5, BEAM), ...post(x, 6, 12, 3, BEAM),
    ...upTo(5).flatMap((i) => bricks('z', x, 6 + 3 * i, 2, [10, WOOD[i % 2 ? 0 : 1]])),
  ]),
  ...post(0, 15, 12, 2, BEAM),
  ...bricks('x', 1, 0, 1, [8, STONE[1]], [6, STONE[0]]), ...bricks('x', 1, 3, 1, [6, STONE[0]], [8, STONE[2]]),
  ...upTo(5).flatMap((i) => bricks('x', 1, 6 + 3 * i, 1, ...(i % 2 ? [[4, WOOD[0]], [10, WOOD[1]]] as const : [[10, WOOD[0]], [4, WOOD[1]]] as const))),
  // the front: a door, and the two arches
  ...upTo(3).map((i) => board(1 + i, 0, 12, WOOD[i % 2 ? 2 : 0])), ...bricks('x', 1, 15, 12, [3, BEAM]), ...bricks('x', 1, 18, 12, [3, WOOD[0]]),
  ...[4, 9, 10].flatMap((x) => [...post(x, 0, 12, 1, STONE[0]), ...post(x, 3, 12, 1, STONE[1]), ...post(x, 6, 12, 3, BEAM)]),
  ...[4, 10].map((x) => lay('arches/10_l330700', x, 15, 12, BEAM, 1)),
  // a wall between the harness and the stalls, and a lower one between those
  ...bricks('z', 4, 0, 2, [10, STONE[0]]), ...upTo(6).flatMap((i) => bricks('z', 4, 3 + 3 * i, 2, [10, WOOD[i % 2 ? 0 : 1]])),
  ...[STONE[0], WOOD[0], WOOD[1]].map((colour, i) => lay('basic/40_l300600', 9, 3 * i, 2, colour)),
  // straw to stand on, and hay
  ...[5, 11].flatMap((x) => [lay('slim/40_l303000', x, 0, 2, HAY), lay('wedge/40_l303700', x, 1, 2, HAY, 1)]),
  // a beam all round, and the gables on it
  ...[1, 12].flatMap((z) => plates('x', 0, 21, z, [8, BEAM], [8, BEAM])),
  ...[0, 15].flatMap((x) => [...plates('z', x, 21, 2, [8, BEAM], [2, BEAM]), ...bricks('z', x, 22, 3, [8, WOOD[0]]), ...bricks('z', x, 25, 5, [4, WOOD[1]])]),
  // the roof
  ...upTo(4).flatMap((k) => [
    ...upTo(3).flatMap((i) => [lay('wedge/50_l329700', 4 * k, 22 + 3 * i, 2 * i, RED, 1), lay('wedge/50_l329700', 4 * k, 22 + 3 * i, 11 - 2 * i, RED, 3)]),
    lay('wedge/42_l329900', 4 * k, 31, 6, RED, 1),
  ]),
  // before it
  lay('scenery/l301500', 8, 0, 14, undefined, 1), lay('basic/30_l300200', 8.5, 1, 14.5, HAY, 1),
  lay('basic/30_l300200', 15, 0, 14, HAY), lay('basic/26_l300300', 15, 3, 14, HAY),
  // (and along the room for the harness, that nobody is caught in it when it goes up)
  lay('basic/16_l375400', 2, 0, 2, WOOD[2], 1), ...[8, 10].map((z) => lay('basic/08_l245400', 2, 0, z, WOOD[2], 1)), ...bricks('z', 2, 15, 2, [10, WOOD[2]]),
] };

/** The infirmary, on the ground of a storehouse: linen-white walls over stone, two windows on either side and one beside the
 *  door, and a green roof that reaches out over the door. A bush of herbs grows beside it. */
export const INFIRMARY: Build = { unit: UNIT, of: [
  ...[1, 6].flatMap((x) => [
    ...bricks('z', x, 0, 1, [4, STONE[0]], [3, STONE[1]], [1, STONE[0]]), ...bricks('z', x, 3, 1, [2, STONE[1]], [6, STONE[0]]),
    ...post(x, 6, 1, 3, BEAM), ...upTo(3).flatMap((i) => [2, 5].flatMap((z) => bricks('z', x, 6 + 3 * i, z, [1, WHITE]))),
    ...[3, 6].flatMap((z) => [lay('windows_doors/02_l3004500', x, 6, z, WOOD[0]), ...plates('z', x, 14, z, [2, BEAM])]),
    ...plates('z', x, 15, 1, [8, BEAM]),
  ]),
  ...bricks('x', 2, 0, 1, [4, STONE[1]]), ...bricks('x', 2, 3, 1, [4, STONE[0]]), ...upTo(3).flatMap((i) => bricks('x', 2, 6 + 3 * i, 1, [4, WHITE])),
  // the front: the door under its arch, and a window
  ...post(1, 6, 8, 1, STONE[0]), ...post(4, 0, 8, 3, STONE[0]), lay('arches/04_l618200', 1, 9, 8, STONE[1], 1), ...[2, 3, 4, 5].map((x) => board(x, 0, 7, WOOD[x % 2 ? 0 : 2])),
  ...upTo(2).flatMap((i) => bricks('x', 5, 3 * i, 8, [1, STONE[1 + i]])), lay('windows_doors/02_l3004500', 5, 6, 8, WOOD[0], 1), ...plates('x', 5, 14, 8, [2, BEAM]),
  ...[1, 8].flatMap((z) => [...plates('x', 2, 15, z, [4, BEAM]), ...bricks('x', 2, 16, z, [4, WHITE]), ...bricks('x', 3, 19, z, [2, WHITE])]),
  ...steepRoof(16, [8, GREEN], [3, GREEN]),
  // beside the door (no higher than a step on the one side: see the storehouse)
  lay('scenery/l374100', 0, 0, 9), lay('cylindrical/06_l394100', 6, 0, 9, SACK),
  // (and across the inside, as in the storehouse)
  lay('basic/08_l245400', 2, 0, 4, WOOD[2]), lay('basic/08_l245400', 4, 0, 4, WOOD[2]),
] };

/** the tiles of the tavern's roof */
const TILES = '#8a3d24';

/** The largest house of the village: a room of stone and daub with a door between two windows, and over it an upper floor that
 *  reaches out a stud farther to the front and to the back, as such houses do. Beside the door a bench, a barrel, and a goblet
 *  on a post, which is the sign that there is something to drink. */
export const TAVERN: Build = { unit: UNIT, of: [
  // corners of timber, and between them stone up to the sills and daub above
  ...[0, 11].flatMap((x) => [...[1, 6].map((z) => board(x, 0, z, BEAM)), ...upTo(5).flatMap((i) => bricks('z', x, 3 * i, 2, [4, i < 2 ? STONE[i] : DAUB]))]),
  ...upTo(5).flatMap((i) => bricks('x', 1, 3 * i, 1, [10, i < 2 ? STONE[2 - i] : DAUB])),
  // the front: a window on either side of the door
  ...[1, 9].flatMap((x) => [
    ...upTo(2).flatMap((i) => bricks('x', x, 3 * i, 6, [2, STONE[(i + (x >> 1)) % 3]])),
    lay('windows_doors/02_l3004500', x, 6, 6, WOOD[2], 1), ...plates('x', x, 14, 6, [2, BEAM]),
  ]),
  ...[3, 8].flatMap((x) => post(x, 0, 6, 3, STONE[0])), lay('arches/10_l330700', 3, 9, 6, STONE[1], 1), ...upTo(4).map((i) => board(4 + i, 0, 5, WOOD[i % 2 ? 0 : 2])),
  // the floor above, its walls, and the ceiling
  ...[15, 28].flatMap((up) => [0, 4].map((z) => lay('slim/42_l302900', 0, up, z, BEAM, 1))),
  ...[0, 11].flatMap((x) => [0, 7].flatMap((z) => post(x, 16, z, 4, BEAM))),
  ...upTo(4).flatMap((i) => [...bricks('x', 1, 16 + 3 * i, 0, [10, DAUB]), ...bricks('z', 11, 16 + 3 * i, 1, [6, DAUB])]),
  ...bricks('z', 0, 16, 1, [6, DAUB]), ...upTo(3).flatMap((i) => bricks('z', 0, 19 + 3 * i, 1, [2, DAUB], [2], [2, DAUB])),
  lay('windows_doors/02_l3004500', 0, 19, 3, WOOD[2]), ...plates('z', 0, 27, 3, [2, BEAM]),
  ...bricks('x', 1, 16, 7, [10, DAUB]), ...[1, 10].flatMap((x) => post(x, 19, 7, 3, DAUB)), ...[4, 7].flatMap((x) => post(x, 19, 7, 3, BEAM)),
  ...[2, 5, 8].flatMap((x) => [lay('windows_doors/02_l3004500', x, 19, 7, WOOD[2], 1), ...plates('x', x, 27, 7, [2, BEAM])]),
  // the gables, the roof, and a chimney
  ...[0, 11].flatMap((x) => [...bricks('z', x, 29, 2, [4, DAUB]), ...bricks('z', x, 32, 3, [2, DAUB])]), ...turned(steepRoof(29, [8, TILES], [4, TILES]), 8),
  ...upTo(5).map((i) => lay('basic/28_l3014500', 12, 9 * i, 3, STONE[i % 3])), lay('slim/14_l302200', 12, 45, 3, BROWN),
  // before the house
  lay('scenery/l248900', 1, 0, 8),
  ...[8, 11].flatMap((x) => upTo(2).flatMap((up) => plates('z', x, up, 8, [2, WOOD[2]]))), ...[8, 9].map((z) => lay('tiles/04_l243100', 8, 2, z, WOOD[z % 2])),
  board(13, 0, 8, WOOD[1]), lay('slim/14_l302200', 12.5, 15, 7.5, WOOD[2]), lay('castle_accessories/02_l626900', 13, 16, 8, '#d9a92e'),
  // (and across the inside, that nobody is caught there when it goes up: testing/traps.ts)
  lay('basic/16_l375400', 1, 0, 3, WOOD[2]), ...[7, 9].map((x) => lay('basic/08_l245400', x, 0, 3, WOOD[2])),
] };

/** A table with a bench on either side, so far off it that two can put their legs under it on each, and laid for the four of
 *  them: a dish for everybody, a loaf on a board, and a jug. */
export const LONG_TABLE: Build = { unit: UNIT, of: [
  ...within(BENCH, 0, 0, 0), ...within(TABLE, 3, 0, 0), ...within(BENCH, 7, 0, 0),
  ...[3, 5].flatMap((x) => [1.5, 5.5].map((z) => lay('cylindrical/04_l614100', x, 5, z, WHITE))),
  lay('tiles/10_l306800', 3.5, 5, 3, WOOD[2]), lay('wedge/16_l304300', 3.5, 6, 3, '#b8813f'),
  lay('cylindrical/00_l306200', 4, 5, 6, '#8a5a3a'),
] };

/** a spot in one of them by the stud and by the plate, as its bricks are told, in metres from the middle of its foot */
const spotsIn = (build: Build) => {
  const [wide, , deep] = layOut(build).size, stud = STUD_UNITS * build.unit;
  return (x: number, up: number, z: number) => ({ x: x * stud - wide / 2, y: up * PLATE_UNITS * build.unit, z: z * stud - deep / 2 });
};
const inStable = spotsIn(STABLE), inHut = spotsIn(HUT), atTable = spotsIn(LONG_TABLE), inTavern = spotsIn(TAVERN), inInfirmary = spotsIn(INFIRMARY);
/** Where a horse stands in each of its stalls, by its saddle, on the straw there: its head looks out under the arch. */
export const STALLS = [7, 13].map((x) => inStable(x, 1, 8));
/** Where the doors are, in the front of the walls, at half a man's height. (The hut's own boards stand a stud farther in,
 *  between two posts that nobody fits between.) */
export const STABLE_DOOR = inStable(2.5, 7.5, 13), HUT_DOOR = inHut(4, 4.5, 7), TAVERN_DOOR = inTavern(6, 4.5, 7), INFIRMARY_DOOR = inInfirmary(3, 4.5, 9);
/** Where one sits at the table, on the planks of the benches, in the order in which the places are taken: whoever comes second
 *  sits across from the first. */
export const TABLE_SEATS = [[1, 2], [8, 2], [1, 6], [8, 6]].map(([x, z]) => atTable(x, 3, z));
