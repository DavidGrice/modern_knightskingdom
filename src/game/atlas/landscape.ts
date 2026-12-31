// The land of the landscapes that the original has painted (templateBake.ts), as a map has it: the pictures on them say what each
// spot of it is.
import type { Material } from 'three';
import { kindNumber, type HeightGrid, type KindGrid, type LandKind } from '@/lib/land';
import { pictureOn } from '@/lib/modelPictures';
import type { Survey } from '../groundIndex';

/** what the original's pictures of land show, by their numbers (lib/modelPictures.ts) */
const PICTURED: Readonly<Record<number, LandKind>> = {
  177: 'sand', 184: 'grass', 185: 'moss', 186: 'rock', 187: 'rock', 188: 'snow', 189: 'bank', 190: 'snow', 198: 'ochre', 199: 'water', 203: 'water',
};
/** What of a landscape wears this, or null for what stands on it, which is too small to be of any account. (Its roads are drawn as
 *  such: roads.ts.) */
const kindOf = (material: Material): LandKind | null => PICTURED[pictureOn(material) ?? NaN] ?? null;

/** What the plain is that goes on round an open world farther than one can see, grass or snow: as the meadow that is laid round
 *  its mountains (missingGround.ts), and so as the first of the ground, which is a corner of that. */
export function plainOf({ heights, on, wears }: Survey): LandKind {
  const corner = wears[on[heights.findIndex((y) => !Number.isNaN(y))]];
  return (corner && kindOf(corner)) ?? 'grass';
}

/** What the land of a survey is made of. `beyond`: what is where it has none. */
export function kindsOf({ x0, z0, cols, rows, heights, on, wears }: Survey, beyond: LandKind): KindGrid {
  const kinds = new Uint8Array(cols * rows), made = wears.map((material) => { const kind = kindOf(material); return kind && kindNumber(kind); });
  const none = kindNumber(beyond);
  let last = kindNumber('grass'); // (what is no land is as its neighbour: the brim of a road, a stone)
  for (let n = 0; n < kinds.length; n++) {
    kinds[n] = Number.isNaN(heights[n]) ? none : (last = made[on[n]] ?? last);
  }
  return { x0, z0, step: 1, cols, rows, kinds };
}

/** how high it is */
export const reliefOf = ({ x0, z0, cols, rows, heights }: Survey): HeightGrid => ({ x0, z0, step: 1, cols, rows, heights });
