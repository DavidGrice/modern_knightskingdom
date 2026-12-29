// What a homestead builds for itself, of the original's loose bricks: a stable, a storehouse, a stockpile and a palisade; and
// the huts of the village. The original has none of these, so each is laid here brick by brick (builds.ts).
//
// A brick is told by its corner: at the left (x), on the ground (up), at the back (z), in studs and in plates. The front is
// where z is greatest (fronts.ts), and there the doors are.
import { GRID_UNIT, UNIT } from '@/lib/scale';
import { BROWN, GREY, PLATE_UNITS, STUD_UNITS, layOut, type Brick, type Build } from './builds';
import { measured, type ModelFile } from './modelSizes';

/** stone and timber, in three shades each; the posts and beams that frame a wall, and the daub between those of a hut */
const STONE = [GREY, '#8f8f8f', '#6f6f6f'], WOOD = ['#7a4d22', '#6b4d2f', '#5c3b1b'], BEAM = BROWN, DAUB = '#e0cd98';
/** hay, the thatch of a hut, sackcloth, and the roofs: red for the stable, and King Leo's blue for the storehouse */
const HAY = '#ddc763', THATCH = '#cfa73a', SACK = '#c59567', RED = '#980000', BLUE = '#00169e';

const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
const studs = (units: number): number => Math.round(units / STUD_UNITS);

/** a model with its corner at (x, up, z), whichever way it is turned */
function lay(what: ModelFile, x: number, up: number, z: number, colour?: string, turn = 0): Brick {
  const [w, , d] = measured(what).map(studs), [across, deep] = turn % 2 ? [d, w] : [w, d];
  return { what, at: [x + across / 2, up, z + deep / 2], turn, colour };
}

/** bricks and plates a stud wide, by how many studs they are long */
const BRICKS = {
  1: 'basic/00_l300500', 2: 'basic/04_l300400', 3: 'basic/10_l362200', 4: 'basic/12_l301000', 6: 'basic/14_l300900',
  8: 'basic/18_l300800', 10: 'basic/20_l611100', 12: 'basic/22_l611200',
} as const satisfies Record<number, ModelFile>;
const PLATES = {
  1: 'slim/00_l302400', 2: 'slim/02_l302300', 3: 'slim/06_l362300', 4: 'slim/08_l371000', 6: 'slim/10_l366600', 8: 'slim/12_l346000',
} as const satisfies Record<number, ModelFile>;

/** End to end from (x, up, z) along x or z: how long each is, and its colour. One without a colour leaves room for something. */
function row<Long extends number>(kind: Readonly<Record<Long, ModelFile>>, way: 'x' | 'z', x: number, up: number, z: number, of: readonly (readonly [Long, string?])[]): Brick[] {
  let along = 0;
  return of.flatMap(([long, colour]) => {
    const from = along;
    along += long;
    if (!colour) return [];
    return way === 'x' ? lay(kind[long], x + from, up, z, colour, 1) : lay(kind[long], x, up, z + from, colour);
  });
}
const bricks = (way: 'x' | 'z', x: number, up: number, z: number, ...of: (readonly [keyof typeof BRICKS, string?])[]) => row(BRICKS, way, x, up, z, of);
const plates = (way: 'x' | 'z', x: number, up: number, z: number, ...of: (readonly [keyof typeof PLATES, string?])[]) => row(PLATES, way, x, up, z, of);
/** a post one stud thick, of so many bricks on one another */
const post = (x: number, up: number, z: number, high: number, colour: string): Brick[] => upTo(high).map((i) => lay(BRICKS[1], x, up + 3 * i, z, colour));
/** a steep roof eight studs wide, its ridge along z: how long the slopes are that lie end to end from the back, a few on one
 *  another to either side */
const SLOPES = { 3: 'wedge/30_l303800', 8: 'wedge/44_l444500' } as const satisfies Record<number, ModelFile>;
const steepRoof = (up: number, colour: string, ...of: (keyof typeof SLOPES)[]): Brick[] => {
  const from = of.map((_, i) => of.slice(0, i).reduce((sum, long) => sum + long, 0)), long = of.reduce((sum, n) => sum + n, 0);
  return [
    ...upTo(3).flatMap((i) => of.flatMap((n, k) => [lay(SLOPES[n], i, up + 3 * i, from[k], colour), lay(SLOPES[n], 6 - i, up + 3 * i, from[k], colour, 2)])),
    ...upTo(Math.floor(long / 2)).map((i) => lay('wedge/16_l304300', 3, up + 9, 2 * i, colour)),
    ...(long % 2 ? [lay('wedge/02_l304800', 3, up + 9, long - 1, colour)] : []),
  ];
};
/** a board that stands on its end, as tall as five bricks */
const board = (x: number, up: number, z: number, colour: string) => lay('basic/02_l245300', x, up, z, colour);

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
  ...steepRoof(16, BLUE, 8, 3),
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
  ...steepRoof(16, THATCH, 8),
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

/** a spot in one of them by the stud and by the plate, as its bricks are told, in metres from the middle of its foot */
const spotsIn = (build: Build) => {
  const [wide, , deep] = layOut(build).size, stud = STUD_UNITS * build.unit;
  return (x: number, up: number, z: number) => ({ x: x * stud - wide / 2, y: up * PLATE_UNITS * build.unit, z: z * stud - deep / 2 });
};
const inStable = spotsIn(STABLE), inHut = spotsIn(HUT);
/** Where a horse stands in each of its stalls, by its saddle, on the straw there: its head looks out under the arch. */
export const STALLS = [7, 13].map((x) => inStable(x, 1, 8));
/** Where the doors are, in the front of the walls, at half a man's height. (The hut's own boards stand a stud farther in,
 *  between two posts that nobody fits between.) */
export const STABLE_DOOR = inStable(2.5, 7.5, 13), HUT_DOOR = inHut(4, 4.5, 7);
