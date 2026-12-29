// What people set down where they camp, on the road, in the woods or before a stronghold: a fire, tents, a bench, hay. The
// original has none of it, so it is laid here of its loose bricks (laying.ts), and so is what is left of it once it has burnt.
// The front, where a tent is open, is where z is greatest.
import { memoEach } from '@/lib/memo';
import { UNIT } from '@/lib/scale';
import type { Build } from './builds';
import { BLUE, bricks, HAY, lay, plates, RED, steepRoof, STONE, upTo, WOOD } from './laying';

/** plain cloth, and the paler one that is sewn into it, and white */
const CANVAS = '#b9a47c', PALE = '#d9ccae', WHITE = '#e8e4d8';
/** what was in a fire: coal, wood, and ash */
const COAL = '#26211e', CHARRED = '#38302b', ASH = '#5f5a54';

/** the round plate and the round brick that a fire's ring is of */
const STONE_LOW = 'cylindrical/04_l614100', STONE_TALL = 'cylindrical/00_l306200';
/** A campfire: eight stones in a ring, and over the coals two logs crossed, whose ends lie on four of the stones. (Its flames:
 *  components/world/Campfire.tsx.) */
export const CAMPFIRE: Build = { unit: UNIT, of: [
  ...[0, 4].map((z, i) => lay(STONE_LOW, 2, 0, z, STONE[i])),
  ...[0, 4].flatMap((x, i) => upTo(2).map((up) => lay(STONE_LOW, x, up, 2, STONE[i + up]))),
  ...[[0.55, 0.55], [3.45, 3.45]].flatMap(([x, z]) => upTo(2).map((up) => lay(STONE_LOW, x, up, z, STONE[up]))),
  ...[[3.45, 0.55], [0.55, 3.45]].map(([x, z], i) => lay(STONE_TALL, x, 0, z, STONE[i])),
  lay('slim/14_l302200', 1.5, 0, 1.5, COAL),
  ...plates('z', 2, 1, 0.5, [4, WOOD[2]]), lay('tiles/04_l243100', 0.5, 2, 2, WOOD[0]),
] };

/** the cloth of a tent that burns */
export const SMOKED = '#4a3a2a';
const tentsOf = memoEach((cloth: string): Build => ({ unit: UNIT, of: [
  ...steepRoof(0, [4, cloth], [2, cloth === SMOKED ? CHARRED : PALE], [4, cloth]),
  ...bricks('x', 2, 0, 0, [4, cloth]), ...bricks('x', 3, 3, 0, [2, cloth]),
  lay('slim/20_l379500', 3, 0, 2, RED), lay('tiles/10_l306800', 3, 1, 1.5, WHITE),
] }));
/** A ridge tent of cloth of a colour, with a strip of a paler one across: shut behind, and in it somebody's bed. */
export const ridgeTent = (cloth = CANVAS): Build => tentsOf(cloth);

/** a cloth that hangs in a slope from all sides: for a corner, for between two of them, and for the top */
const CORNER = 'wedge/28_l368500', SIDE = 'wedge/26_l368400', PEAK = 'wedge/22_l368800';
/** A knight's round tent, in King Leo's colours, nearly twice as high as a man, and open between the two corners in front. */
export const ROUND_TENT: Build = { unit: UNIT, of: [
  ...[[0, 4], [4, 4], [4, 0], [0, 0]].map(([x, z], turn) => lay(CORNER, x, 0, z, BLUE, turn)),
  ...[[0, 2, 0], [4, 2, 2], [2, 0, 3]].map(([x, z, turn]) => lay(SIDE, x, 0, z, WHITE, turn)),
  ...[[1, 3], [3, 3], [3, 1], [1, 1]].map(([x, z], turn) => lay(CORNER, x, 9, z, turn % 2 ? BLUE : WHITE, turn)),
  lay(PEAK, 2, 18, 2, BLUE),
] };

/** two planks on two feet, for two */
export const BENCH: Build = { unit: UNIT, of: [
  ...[0.5, 6.5].flatMap((z) => upTo(2).flatMap((up) => plates('x', 0, up, z, [2, WOOD[2]]))),
  ...upTo(2).map((x) => lay('tiles/08_l416200', x, 2, 0, WOOD[x], 1)),
] };

/** a bale of hay with a cord round it */
export const HAY_BALE: Build = { unit: UNIT, of: upTo(3).flatMap((x) => [
  ...bricks('z', x, 0, 0, [3, x === 1 ? WOOD[1] : HAY]), ...plates('z', x, 3, 0, [3, x === 1 ? WOOD[1] : HAY]),
]) };

/** what is left of a ridge tent: some of its lowest courses, and what was in it */
export const BURNT_TENT: Build = { unit: UNIT, of: [
  ...[[0, 0, 0, 0], [1, 3, 0, 0], [0, 0, 6, 0], [6, 0, 0, 2], [6, 0, 3, 2]].map(([x, up, z, turn], i) => lay('wedge/30_l303800', x, up, z, i % 2 ? CHARRED : COAL, turn)),
  ...bricks('x', 2, 0, 0, [4, COAL]), ...bricks('x', 3, 3, 0, [2, CHARRED]),
  lay('slim/20_l379500', 3, 0, 1, ASH), lay('slim/14_l302200', 3, 1, 3, CHARRED), lay(STONE_LOW, 4, 1, 6, COAL),
  ...plates('x', 5, 0, 7, [3, COAL]), ...plates('z', 2, 0, 5, [2, CHARRED]),
] };

/** ...and of a pile of crates and barrels */
export const BURNT_STORES: Build = { unit: UNIT, of: [
  lay('slim/34_l303100', 1, 0, 1, ASH), ...plates('z', 0, 0, 2, [3, CHARRED]), ...plates('z', 5, 0, 1, [2, COAL]),
  ...plates('x', 2, 0, 0, [2, ASH]), ...plates('x', 3, 0, 5, [2, CHARRED]),
  lay('cylindrical/06_l394100', 1, 1, 1, COAL), lay(STONE_LOW, 1.5, 4, 1.5, ASH), lay('wedge/14_l303900', 3, 1, 3, CHARRED, 2),
  ...plates('x', 1, 1, 4, [2, COAL]), lay('cylindrical/02_l458900', 4, 1, 1, CHARRED), lay(STONE_LOW, 1, 1, 3, COAL),
] };

/** the smoke of a great fire is of round bricks, each of them of one of these colours */
export const PUFF: Build = { unit: UNIT, of: [lay('cylindrical/06_l394100', 0, 0, 0, '#ffffff')] };
export const SMOKE = [COAL, ASH, '#3f3a36'];
