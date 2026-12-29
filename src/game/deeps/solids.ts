// What is solid at the Jewel Deeps: their rock and all that has been built there, as measured. (The hill over the mine is
// ground, a second one over the mine's own: ground.ts.)
import type { Brick } from '../data/builds';
import { overTheFloors, type Rock } from '../brickwork/rock';
import { solidsOf } from '../brickwork/solid';
import type { Solid } from '../solidGeometry';
import { LAID } from './land';

/** the rock, what has been built and the crystals, for a place whose middle is at `at` */
export const rockAndWorks = (
  { rock, faces, works, crystals }: { rock: Rock } & Record<'faces' | 'works' | 'crystals', readonly Brick[]>, at: { x: number; y?: number; z: number },
): Solid[] => [overTheFloors(rock, faces, LAID), [...works, ...crystals]].flatMap((bricks) => solidsOf(bricks, at, -Infinity));
