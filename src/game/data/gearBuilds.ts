// What figures carry and hold that the original has none of, laid of its loose bricks (laying.ts): the goods of the village,
// what they are carried in, and parts of tools.
import { UNIT } from '@/lib/scale';
import type { CarrierTier, ItemId } from '../types';
import type { Brick, Build } from './builds';
import { bricks, HAY, lay, plates, SACK, STONE, upTo, WOOD } from './laying';

const ROUND = 'cylindrical/00_l306200', COIN = 'cylindrical/04_l614100', CONE = 'cylindrical/02_l458900', TILE = 'tiles/02_l306900';
const IRON = '#8a8a90', of = (...bricksOf: Brick[]): Build => ({ unit: UNIT, of: bricksOf });

/** A load in a hand. One that `lies` is told standing on its end: its foot is behind. What is not here is in a sack. */
interface Load { build: Build; lies?: true }
export const LOADS: Partial<Record<ItemId, Load>> = {
  wood: { lies: true, build: of(...upTo(3).map((i) => lay(ROUND, 0, 3 * i, 0, WOOD[i % 2 ? 1 : 2])), lay(COIN, 0, 9, 0, '#b98d55')) },
  plank: { build: of(lay('tiles/04_l243100', 0, 0, 0, '#a87b45', 1)) },
  stone: { build: of(lay('wedge/00_l304000', 0, 0, 0, STONE[1], 3)) },
  iron_ore: { build: of(lay('wedge/00_l304000', 0, 0, 0, '#4c4a52', 3), lay('slim/00_l302400', 0, 3, 1, '#9c5428')) },
  iron_bar: { build: of(...upTo(2).map((i) => lay(TILE, 0, i, 0, i ? '#c9ccd4' : '#b4b8c2', 1))) },
  wheat: { build: of(lay(ROUND, 0, 0, 0, '#c9a544'), lay(COIN, 0, 3, 0, WOOD[1]), lay(CONE, 0, 4, 0, '#e3c452')) },
  fish: { lies: true, build: of(lay('slim/00_l302400', 0, 0, 0, '#5f87a9'), lay(CONE, 0, 1, 0, '#7fa7c9')) },
  gold: { build: of(...upTo(4).map((i) => lay(COIN, 0, i, 0, i % 2 ? '#e8c750' : '#d4ae35'))) },
};
export const IN_A_SACK: Load = { build: of(lay(ROUND, 0, 0, 0, SACK), lay(CONE, 0, 3, 0, SACK)) };

/** what villagers have on their backs for more of it: a basket full of hay, or a hand cart, whose wheels go on beside it */
export const CARRIERS: Record<CarrierTier, Build> = {
  basket: of(...plates('x', 0, 0, 0, [2, WOOD[1]]), ...bricks('x', 0, 1, 0, [2, '#b98a4b']), ...plates('x', 0, 4, 0, [1, HAY], [1, HAY])),
  cart: of(...plates('x', 0, 0, 0, [2, IRON]), ...bricks('x', 0, 1, 0, [2, WOOD[0]]), ...plates('x', 0, 4, 0, [2, WOOD[1]]), ...upTo(2).map((x) => lay(COIN, x, 5, 0, '#b98d55'))),
};
export const WHEEL: Build = of(lay(COIN, 0, 0, 0, '#4a4640'));

/** the head of a mallet, on its end: wood between two hoops of iron. And the reel of a fishing rod, which lies on its side. */
export const MALLET: Build = of(lay(COIN, 0, 0, 0, IRON), lay(ROUND, 0, 1, 0, WOOD[0]), lay(COIN, 0, 4, 0, IRON));
export const REEL: Build = of(lay(COIN, 0, 0, 0, IRON));
