// What a settlement builds for itself as it grows (data/phases.ts), and what can be built at the homestead too. The original has none
// of it, so each is laid here brick by brick (laying.ts), its front where z is greatest.
import { GRID_UNIT, UNIT } from '@/lib/scale';
import { layOut, PLATE_UNITS, STUD_UNITS, type Brick, type Build } from './builds';
import { HAY_BALE } from './campBuilds';
import { BLUE, board, bricks, lay, plates, post, RED, steepRoof, STONE, upTo, WATER, WHITE, WOOD } from './laying';

const WINDOW = 'windows_doors/02_l3004500', BEAM = WOOD[2];
/** a quarter turned, so that what went from the back to the front goes from the left to the right: it was `wide` studs wide */
const turned = (of: readonly Brick[], wide: number): Brick[] => (
  of.map(({ at: [x, up, z], turn = 0, ...brick }) => ({ ...brick, at: [z, up, wide - x], turn: turn + 1 }))
);
const shift = (of: readonly Brick[], x: number, z: number, up = 0): Brick[] => of.map((b) => ({ ...b, at: [b.at[0] + x, b.at[1] + up, b.at[2] + z] as const }));

/** what a cottage is of: its foot and its walls (in turns), its posts, its roof and its door */
interface Looks { foot: readonly [string, string]; wall: readonly [string, string]; frame: string; roof: string; door: readonly [string, string]; panes: string }
/** A cottage, ten studs wide and six deep under a roof whose ridge goes along its front: a door between two windows, another in each
 *  gable, and a chimney on its right. */
const cottage = ({ foot, wall, frame, roof, door, panes }: Looks): Build => ({ unit: UNIT, of: [
  // the ends, each with a window
  ...[0, 9].flatMap((x) => [
    ...bricks('z', x, 0, 1, [4, foot[0]], [2, foot[1]]), ...bricks('z', x, 3, 1, [2, foot[1]], [4, foot[0]]),
    ...[1, 6].flatMap((z) => post(x, 6, z, 3, frame)), ...upTo(3).flatMap((i) => bricks('z', x, 6 + 3 * i, 2, [1, wall[i % 2]], [2], [1, wall[(i + 1) % 2]])),
    lay(WINDOW, x, 6, 3, panes), ...plates('z', x, 14, 3, [2, frame]), ...plates('z', x, 15, 1, [6, frame]),
    ...bricks('z', x, 16, 2, [4, wall[0]]), ...bricks('z', x, 19, 3, [2, wall[1]]),
  ]),
  // the back
  ...bricks('x', 1, 0, 1, [6, foot[1]], [2, foot[0]]), ...bricks('x', 1, 3, 1, [2, foot[0]], [6, foot[1]]),
  ...upTo(3).flatMap((i) => bricks('x', 1, 6 + 3 * i, 1, ...(i % 2 ? [[2, wall[0]], [6, wall[1]]] as const : [[4, wall[0]], [4, wall[1]]] as const))), ...plates('x', 1, 15, 1, [8, frame]),
  // the front: a window on either side of the door
  ...[1, 7].flatMap((x) => [...upTo(2).flatMap((i) => bricks('x', x, 3 * i, 6, [2, foot[i]])), lay(WINDOW, x, 6, 6, panes, 1), ...plates('x', x, 14, 6, [2, frame])]),
  ...[3, 6].flatMap((x) => post(x, 0, 6, 3, frame)), lay('arches/04_l618200', 3, 9, 6, frame, 1), ...[4, 5].map((x) => board(x, 0, 5, door[x % 2])), ...plates('x', 1, 15, 6, [8, frame]),
  ...turned(steepRoof(16, [8, roof], [2, roof]), 8),
  // the chimney
  ...upTo(3).map((i) => lay('basic/28_l3014500', 10, 9 * i, 3, STONE[i % 3])), lay('basic/26_l300300', 10, 27, 3, STONE[0]), lay('slim/14_l302200', 10, 30, 3, STONE[2]),
  // (across the inside, that nobody is caught there when it goes up: testing/traps.ts)
  ...[1, 3, 5, 7].map((x) => lay('basic/08_l245400', x, 0, 3, WOOD[2])),
] });
/** of daub between timbers, under red tiles... */
export const COTTAGE = cottage({ foot: [STONE[0], STONE[1]], wall: ['#e6d5a4', '#dcc68c'], frame: BEAM, roof: '#a1452a', door: ['#2f5a4a', '#376a57'], panes: WOOD[0] });
/** ...and of stone, under slate */
export const STONE_COTTAGE = cottage({ foot: [STONE[2], STONE[1]], wall: ['#b9b4a6', '#a9a497'], frame: '#7f7f7d', roof: '#3f5670', door: ['#7d2020', '#8c2a26'], panes: '#e8e4d8' });
/** their doors, in the face of the wall, at half a man's height */
export const COTTAGE_DOOR = (() => {
  const [wide, , deep] = layOut(COTTAGE).size, stud = STUD_UNITS * UNIT;
  return { x: 5 * stud - wide / 2, y: 4.5 * PLATE_UNITS * UNIT, z: 7 * stud - deep / 2 };
})();

/** A well: a ring of stone with water in it, and over that a roof on two posts, a beam, and a bucket on it. */
export const WELL: Build = { unit: UNIT, of: [
  ...upTo(2).flatMap((i) => [...[0, 3].flatMap((z) => bricks('x', 0, 3 * i, z, i ? [1, STONE[1]] : [4, STONE[2]], ...(i ? [[3, STONE[0]] as const] : []))), ...[0, 3].flatMap((x) => bricks('z', x, 3 * i, 1, [2, STONE[(x + i) % 3]]))]),
  lay('basic/26_l300300', 1, 0, 1, STONE[2]), lay('slim/14_l302200', 1, 3, 1, WATER),
  ...[0, 3].flatMap((x) => post(x, 6, 1.5, 4, WOOD[2])), ...plates('x', 0, 18, 1.5, [4, WOOD[0]]), lay('cylindrical/00_l306200', 1.5, 15, 1.5, WOOD[1]),
  ...[0, 2].flatMap((x) => [lay('wedge/14_l303900', x, 19, 0, '#a1452a', 3), lay('wedge/14_l303900', x, 19, 2, '#a1452a', 1)]),
] };

/** The bank of a pond by the stud, row by row from the back: `#` a stone, `o` a lower one, `r` reeds, `~` water. */
const BANK = [
  '....#oo##o......',
  '..oo~~~~~~#o....',
  '.#~~~~~~~~~~o#..',
  '.o~~~~~~~~~~~~o.',
  'r~~~~~~~~~~~~~~#',
  '#~~~~~~~~~~~~~~o',
  'o~~~~~~~~~~~~~~r',
  'r~~~~~~~~~~~~~#.',
  '.o~~~~~~~~~~~~o.',
  '..#o~~~~~~~~o#..',
  '....o#r~~#oo....',
  '......oo#.......',
];
const BLUES = [WATER, '#5aa0d0', '#468bbb'], REED = ['#3f7d2c', '#4b8f33'];
/** A pond, sixteen studs by twelve: water a plate high within a bank of stones and reeds. (Its swans: components/world/SwanPond.tsx.) */
export const SWAN_POND: Build = { unit: UNIT, of: BANK.flatMap((row, z) => {
  const of: Brick[] = [];
  for (let x = 0; x < row.length; x++) {
    const what = row[x], shade = STONE[(3 * x + 5 * z) % 3];
    if (what === '~') {
      // (as long as they go: a plate of four, two or one)
      const left = row.slice(x).search(/[^~]/), long = ([4, 2, 1] as const).find((n) => n <= left && (n < 4 || (x + 2 * z) % 4 !== 3))!;
      of.push(...plates('x', x, 0, z, [long, BLUES[(x + 7 * z) % 5 % 3]]));
      x += long - 1;
    } else if (what === '#') of.push(lay('cylindrical/00_l306200', x, 0, z, shade));
    else if (what === 'o') of.push(lay('cylindrical/04_l614100', x, 0, z, shade));
    else if (what === 'r') of.push(...upTo(2).map((i) => lay('cylindrical/00_l306200', x, 3 * i, z, REED[i])), lay('cylindrical/02_l458900', x, 6, z, REED[1]));
  }
  return of;
}) };
/** where its swans swim: round the middle of it, so far to the side and to the front (metres), and how high the water is */
export const SWIM = { x: 5 * STUD_UNITS * UNIT, z: 2.4 * STUD_UNITS * UNIT, y: PLATE_UNITS * UNIT };
/** A swan, looking to the front. */
export const SWAN: Build = { unit: 0.6 * UNIT, of: [
  lay('slim/20_l379500', 0, 0, 0, '#f4f2ea'), lay('basic/30_l300200', 0, 1, 0, '#f4f2ea'), lay('wedge/14_l303900', 0, 4, 0, '#ffffff', 3), lay('basic/00_l300500', 0.5, 1, 3, '#f4f2ea'),
  ...upTo(2).map((i) => lay('cylindrical/00_l306200', 0.5, 4 + 3 * i, 3, '#f4f2ea')), ...plates('z', 0.5, 10, 3, [2, '#e0821c']), lay('basic/00_l300500', 0.5, 11, 3, '#ffffff'),
] };

/** A paddock of rails, about six metres each way, with hay in it and a trough. (Its horses: components/world/Paddock.tsx.) */
export const PADDOCK: Build = { unit: UNIT, of: [
  ...[0, 17].flatMap((z) => [0, 8].map((x) => lay('scenery/l607900', x, 0, z, '#8a5a2c'))), ...[0, 15].flatMap((x) => [1, 9].map((z) => lay('scenery/l607900', x, 0, z, '#8a5a2c', 1))),
  ...shift(HAY_BALE.of, 2, 2), ...shift(HAY_BALE.of, 6, 2),
  ...[11, 13].flatMap((x) => plates('z', x, 0, 2, [4, WOOD[1]])), ...plates('z', 12, 0, 2, [4, WATER]), ...[11, 13].flatMap((x) => bricks('z', x, 1, 2, [4, WOOD[0]])),
] };

/** The way through a wall of stakes, as wide as a length of it: two posts of timber under a beam, with the King's colors over it. It has
 *  no leaf to shut. A rider comes through with room over his head, and those who walk find it (3.2 m between the posts: rules/solids.md). */
export const STAKE_GATE: Build = { unit: GRID_UNIT, of: [
  ...[0, 9].flatMap((x) => [
    lay('basic/04_l300400', x, 0, 0, STONE[x ? 1 : 0]), ...upTo(8).map((i) => lay('basic/04_l300400', x, 3 + 3 * i, 0, WOOD[(i + x) % 3])),
    ...[0, 1].map((z) => lay('cylindrical/02_l458900', x, 30, z, WOOD[2])),
  ]),
  ...[0, 1].flatMap((z) => bricks('x', 0, 27, z, [10, WOOD[z]])),
  ...[0, 1].flatMap((z) => bricks('x', 1, 30, z, [1, WHITE], [2, BLUE], [2, RED], [2, BLUE], [1, WHITE])),
  ...[0, 1].flatMap((z) => plates('x', 1, 33, z, [8, WOOD[2]])),
] };
