// Where the people of a homestead work, laid of the original's loose bricks (laying.ts): a smithy, a market stall, and a field
// whose wheat grows brick by brick. The front is where z is greatest.
import { memoEach } from '@/lib/memo';
import { UNIT } from '@/lib/scale';
import { BROWN, type Brick, type Build } from './builds';
import { bricks, lay, plates, post, RED, STONE, upTo, WHITE, WOOD } from './laying';

/** iron, coal that is out and coal that glows, leather, and water */
const IRON = '#3a3a40', COAL = '#26211e', GLOWING = '#ff6a1e', LEATHER = '#8a4f2f', WATER = '#4f93c4';

/** A hearth under a hood with a chimney, bellows beside it, and before it an anvil and a trough of water to cool the iron in. */
export const SMITHY: Build = { unit: UNIT, of: [
  // the hearth: two courses of stone, and a third round the coals
  ...upTo(2).flatMap((i) => [
    ...[0, 2].flatMap((z) => upTo(2).map((x) => lay('basic/34_l300100', 4 * x, 3 * i, z, STONE[(i + x + z / 2) % 3], 1))),
    ...(i ? bricks('x', 0, 3, 4, [2, STONE[1]], [4, STONE[0]], [2, STONE[2]]) : bricks('x', 0, 0, 4, [4, STONE[2]], [4, STONE[1]])),
  ]),
  ...plates('x', 0, 6, 4, [1, STONE[0]], [6, STONE[1]], [1, STONE[0]]), ...plates('x', 1, 6, 0, [6, STONE[2]]),
  ...[0, 7].flatMap((x) => plates('z', x, 6, 0, [4, STONE[2]])),
  ...upTo(3).flatMap((z) => upTo(6).map((x) => lay('cylindrical/04_l614100', x + 1, 6, z + 1, (3 * x + 5 * z) % 4 === 1 ? GLOWING : COAL))),
  // the wall behind it, a pillar to either side, and an arch between them
  ...upTo(3).flatMap((i) => (i % 2 ? bricks('x', 0, 7 + 3 * i, 0, [2, STONE[1]], [4, STONE[0]], [2, STONE[1]]) : bricks('x', 0, 7 + 3 * i, 0, [4, STONE[(i + 1) % 3]], [4, STONE[(i + 2) % 3]]))),
  ...[0, 7].flatMap((x) => upTo(3).flatMap((i) => bricks('z', x, 7 + 3 * i, 3, [1, STONE[(i + x) % 3]]))),
  lay('arches/08_l345500', 1, 13, 3, STONE[1], 1),
  // the hood, and the chimney
  ...[0, 7].flatMap((x) => plates('z', x, 16, 0, [4, BROWN])), ...[0, 3].flatMap((z) => plates('x', 1, 16, z, [6, BROWN])),
  ...bricks('x', 0, 17, 0, [4, STONE[1]], [4, STONE[2]]), ...bricks('x', 0, 17, 1, [4, STONE[2]], [4, STONE[0]]),
  ...upTo(4).map((x) => lay('wedge/14_l303900', 2 * x, 17, 2, STONE[x % 3], 1)),
  lay('wedge/14_l303900', 0, 20, 0, STONE[0]), lay('wedge/14_l303900', 6, 20, 0, STONE[1], 2),
  ...upTo(2).map((i) => lay('basic/34_l300100', 2, 20 + 3 * i, 0, STONE[(i + 1) % 3], 1)), lay('slim/18_l302000', 2, 26, 0, BROWN, 1),
  // the bellows: leather between boards, on a stand
  lay('basic/26_l300300', 8.5, 0, 1.5, WOOD[2]), ...upTo(3).map((i) => lay('slim/30_l245000', 8, 3 + 2 * i, 1, i === 1 ? LEATHER : WOOD[0])),
  ...upTo(2).map((i) => lay('slim/14_l302200', 8.5, 4 + 2 * i, 1.5, LEATHER)), ...plates('z', 9, 8, 2, [4, WOOD[2]]),
  // the anvil on its log
  lay('cylindrical/06_l394100', 8, 0, 7, WOOD[0]), lay('slim/14_l302200', 8, 3, 7, IRON), ...plates('z', 8.5, 4, 7, [2, IRON]),
  lay('tiles/04_l243100', 8.5, 5, 6, IRON, 1),
  // the trough
  ...upTo(3).flatMap((z) => plates('x', 0, 0, 7 + z, [4, WOOD[2]])), ...[0, 2].flatMap((z) => bricks('x', 0, 1, 7 + z, [4, WOOD[z / 2]])),
  ...[0, 3].flatMap((x) => bricks('z', x, 1, 8, [1, WOOD[1]])), ...plates('x', 1, 1, 8, [2, WATER]), lay('tiles/02_l306900', 1, 2, 8, WATER),
] };
/** where the fire is on its coals (metres, from the middle of the ground it takes) */
export const HEARTH = [-1.5 * 8 * UNIT, 7 * 3.2 * UNIT, -2.5 * 8 * UNIT] as const;

/** A counter, and over it an awning in red and white that falls to the front. Behind the counter there is room for whoever sells
 *  there, and one gets in from the back and at the right, where no barrel stands. */
export const MARKET_STALL: Build = { unit: UNIT, of: [
  ...bricks('x', 1, 0, 4, [2, WOOD[1]], [3, WOOD[0]]), ...plates('x', 1, 3, 4, [3, WOOD[2]], [2, WOOD[2]]), ...plates('x', 1, 4, 4, [2, WOOD[2]], [3, WOOD[2]]),
  lay('tiles/04_l243100', 1, 5, 4, WOOD[1]), lay('tiles/00_l307000', 5, 5, 4, WOOD[1]), lay('scenery/l248900', 0, 0, 1),
  ...[0, 6].flatMap((x) => [0, 4].flatMap((z) => [...post(x, 0, z, 4, WOOD[2]), ...plates('z', x, 12, z, [1, WOOD[2]])])),
  ...[0, 4].flatMap((z) => plates('x', 0, 13, z, [4, WOOD[2]], [3, WOOD[2]])), ...bricks('x', 0, 14, 0, [4, WOOD[1]], [3, WOOD[1]]),
  ...upTo(7).flatMap((x) => [[14, 2], [17, 0]].map(([up, z]) => lay('wedge/10_l428600', x, up, z, x % 2 ? WHITE : RED, 3))),
] };
/** how high the top of its counter is (metres) */
export const COUNTER = 6 * 3.2 * UNIT;

const SOIL = ['#4a3320', '#5d4426'], GREEN = ['#3f7f2c', '#4f9437'], STRAW = '#c9a544', EARS = ['#d8b23c', '#e3c452'];
/** a stalk of wheat: a sprout, then higher and higher, and gold once it is ripe */
function stalk(x: number, z: number, stage: number): Brick[] {
  const shade = ((x + z) / 2) % 2, green = GREEN[shade];
  if (stage < 3) return stage ? [lay(stage === 1 ? 'cylindrical/04_l614100' : 'cylindrical/02_l458900', x, 2, z, green)] : [];
  // (some stand a little higher than the rest)
  const more = (3 * x + z) % 4 === 2 ? 1 : 0, [stem, ear] = stage === 3 ? [green, green] : [STRAW, EARS[shade]];
  return [
    ...(more ? [lay('cylindrical/04_l614100', x, 2, z, stem)] : []),
    lay('cylindrical/00_l306200', x, 2 + more, z, stem), lay('cylindrical/02_l458900', x, 5 + more, z, ear),
  ];
}
/** three furrows of dark soil, and what grows in them: nothing at 0, then in three steps the green wheat, and at 4 the ripe */
export const fieldAt = memoEach((stage: number): Build => ({ unit: UNIT, of: [
  ...upTo(5).flatMap((z) => (z % 2 ? plates('x', 0, 0, z, [2, SOIL[1]], [3, SOIL[0]]) : plates('x', 0, 0, z, [3, SOIL[0]], [2, SOIL[1]]))),
  ...[0, 2, 4].flatMap((z) => (z === 2 ? plates('x', 0, 1, z, [1, SOIL[1]], [4, SOIL[0]]) : plates('x', 0, 1, z, [4, SOIL[0]], [1, SOIL[1]]))),
  ...[0, 2, 4].flatMap((x) => [0, 2, 4].flatMap((z) => stalk(x, z, stage))),
] }));
export const RIPE = 4;
/** how far the wheat is, by the seconds it still needs of the `all` that it takes; undefined where none was sown */
export const wheatStage = (left: number | undefined, all: number): number => (
  left === undefined ? 0 : left <= 0 ? RIPE : Math.min(RIPE - 1, 1 + Math.floor((1 - Math.min(1, left / all)) * (RIPE - 1)))
);
