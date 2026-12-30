// The little tower of a rook on the living chessboard: four walls and a battlement, open below and above, for whoever stands in
// it looks out between the battlements and carries it along when they go.
import { mulberry32 } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import { BRICK, BRICKS, heap, small } from '../brickwork/lay';
import type { Build } from '../data/builds';
import type { Side } from './position';

/** so many studs to a side, with walls one stud thick, and so many courses to the battlement */
const WIDE = 6, HIGH = 3;

function towerOf(stone: readonly string[], band: string, seed: number): Build {
  const rnd = mulberry32(seed), area = { x: -WIDE / 2, z: -WIDE / 2, w: WIDE, d: WIDE }, long = small(BRICKS, 6, 1);
  const inWall = (x: number, _: number, z: number) => Math.max(Math.abs(x + 0.5), Math.abs(z + 0.5)) > WIDE / 2 - 1;
  return {
    unit: UNIT,
    of: [
      ...heap(long, area, 0, HIGH, (y) => (y === 1 ? [band] : stone), rnd, inWall),
      // two studs of every four, and so one sees the face behind it
      ...heap(long, area, HIGH * BRICK, 1, stone, rnd, (x, y, z) => inWall(x, y, z) && Math.min(Math.abs(x + 0.5), Math.abs(z + 0.5)) > 1),
    ],
  };
}

export const TOWERS: Readonly<Record<Side, Build>> = {
  white: towerOf(['#d9d6cc', '#cfcbbf', '#e2dfd6'], '#1d49a8', 1), black: towerOf(['#3a3b40', '#33343a', '#42434a'], '#8e1b18', 2),
};
