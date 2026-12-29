// What the colours are called that a figure's limbs can have, how they lie side by side to be picked from, and which of them
// go together. Their numbers are those of the original's palette (/assets/palette.json); which of them anybody may pick from
// the start says minifigs.ts (PALETTE_SWATCHES), and which come with a dye dyes.ts.
import type { FigureLook } from '../types';

export const COLOUR_NAMES: Readonly<Record<number, string>> = {
  18: 'Brick yellow', 19: 'Old gold',
  20: 'Bright red', 21: 'Banner red', 22: 'Blood red', 23: 'Oxblood',
  24: 'Bright blue', 25: 'Royal blue', 26: "King's blue", 27: 'Midnight blue',
  28: 'Meadow green', 29: 'Leaf green', 30: 'Forest green', 31: 'Fir green',
  32: 'White', 150: 'Chalk', 33: 'Pale gray', 34: 'Silver gray', 35: 'Steel gray', 40: 'Stone gray', 44: 'Old stone',
  36: 'Soot', 37: 'Charcoal', 38: 'Black',
  48: 'Sea green', 52: 'Old rose', 56: 'Blossom', 60: 'Straw', 64: 'Lime', 68: 'Lavender',
  // with a dye
  116: 'Morning sky', 117: 'Sky blue', 118: 'Woad', 119: 'Deep woad',
  76: 'Saffron', 77: 'Marigold', 78: 'Orange', 79: 'Ember',
  80: 'Orchid', 81: 'Foxglove', 82: 'Royal purple', 83: 'Plum',
  226: 'Tan', 72: 'Leather', 73: 'Bark', 75: 'Bog oak',
};

/** Those anybody may pick, as they lie side by side, ten in a row: yellows, reds and blues; greens and light colours; and
 *  from white to black. */
export const PAINTS: readonly number[] = [
  18, 19, 20, 21, 22, 23, 24, 25, 26, 27,
  28, 29, 30, 31, 48, 64, 60, 56, 52, 68,
  32, 150, 33, 34, 35, 40, 44, 36, 37, 38,
];

export type Limbs = Required<Pick<FigureLook, 'armColor' | 'handColor' | 'hipColor' | 'legColor'>>;

const livery = (name: string, armColor: number, handColor: number, hipColor: number, legColor: number) => ({ name, armColor, handColor, hipColor, legColor });

/** Colours that go together: what the original's own people wear, as near as the free colours come to it, and some of the
 *  game's. */
export const LIVERIES: readonly ({ name: string } & Limbs)[] = [
  livery('King Leo', 26, 18, 38, 40),
  livery('Richard', 22, 18, 38, 38),
  livery('Princess Storm', 38, 18, 38, 22),
  livery('Cedric', 44, 22, 38, 38),
  livery('Outlaws', 38, 18, 22, 38),
  livery('Foresters', 30, 18, 44, 31),
  livery('Harvest', 60, 18, 52, 44),
  livery('Winter', 32, 68, 34, 150),
];
