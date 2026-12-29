// What is solid at the Jewel Deeps: their rock and all that has been built there, as measured, and the hill over the mine.
// That is no ground, for there is another floor under it (whoever is down there stands on that): it is a roof, as thick as
// a man, that one walks on up there.
import type { Brick } from '../data/builds';
import { shapeFrom, type Block } from '../data/shapes';
import { columnAt, COVERED, type Rock } from '../brickwork/rock';
import { solidsOf } from '../brickwork/solid';
import { solidAt, type Solid } from '../solidGeometry';
import { landAt, OVER } from './land';
import { STUD } from './plan';

/** the side of a step of the hill, and of what is one thing together, in studs; and how thick the hill is (metres) */
const FINE = 4, PATCH = 24, THICK = 1.75;

/** the hill over the mine, as one walks on it */
export const hillOver = (rock: Rock, at: { x: number; y?: number; z: number }): Solid[] => {
  const solids: Solid[] = [], isLand = (x: number, z: number) => rock.top[columnAt(rock, x, z)] === COVERED;
  for (let z0 = OVER.z; z0 < OVER.z + OVER.d; z0 += PATCH) {
    for (let x0 = OVER.x; x0 < OVER.x + OVER.w; x0 += PATCH) {
      const blocks: Block[] = [], mx = x0 + PATCH / 2, mz = z0 + PATCH / 2;
      for (let z = z0; z < z0 + PATCH; z += FINE) {
        for (let x = x0; x < x0 + PATCH; x += FINE) {
          if (![[0, 0], [FINE - 1, 0], [0, FINE - 1], [FINE - 1, FINE - 1]].some(([i, k]) => isLand(x + i, z + k))) continue;
          const y = landAt(x + FINE / 2, z + FINE / 2);
          blocks.push([(x - mx) * STUD, y - THICK, (z - mz) * STUD, (x + FINE - mx) * STUD, y, (z + FINE - mz) * STUD]);
        }
      }
      if (blocks.length) solids.push(solidAt(shapeFrom(blocks), { x: at.x + mx * STUD, y: at.y, z: at.z + mz * STUD }));
    }
  }
  return solids;
};

/** the rock and what has been built, for a place whose middle is at `at` */
export const rockAndWorks = ({ faces, works }: { faces: readonly Brick[]; works: readonly Brick[] }, at: { x: number; y?: number; z: number }): Solid[] => (
  [...solidsOf(faces, at, -Infinity), ...solidsOf(works, at, -Infinity)]
);
