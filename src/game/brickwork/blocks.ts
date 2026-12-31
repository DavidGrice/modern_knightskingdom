// Bricks as the blocks that they take up, in metres from the middle of their place: for whoever draws them flat (the pictures of
// the travel map, components/hud/placePicture.ts, and the maps, atlas/ownPlaces.ts).
import { UNIT } from '@/lib/scale';
import type { Brick } from '../data/builds';
import { modelShape, turned } from '../data/shapes';

/** a stud and a plate, in metres */
export const STUD = 8 * UNIT, PLATE = 3.2 * UNIT;

/** a block, and its colour */
export interface Block { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; colour: string }

export const blocksOf = (bricks: readonly Brick[]): Block[] => bricks.flatMap(({ what, at: [x, up, z], turn = 0, colour = '#9b9b9b' }) => (
  modelShape(what, UNIT).blocks.map((block): Block => {
    const [a, b, c, d, e, f] = turned(block, turn);
    return { x0: a + x * STUD, y0: b + up * PLATE, z0: c + z * STUD, x1: d + x * STUD, y1: e + up * PLATE, z1: f + z * STUD, colour };
  })
));
