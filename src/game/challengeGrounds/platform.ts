// The raised platform on Richard's third challenge ground, which his cannon is to stand on: laid of the original's own bricks, with
// a ramp up to it from the road and battlements on the two sides that the enemy would come from.
//
// In studs and plates from the middle of its top (plan.ts, PLATFORM), as all brickwork is told (brickwork/lay.ts).
import { memoLast } from '@/lib/memo';
import { mulberry32 } from '@/lib/rng';
import { BRICK, BRICKS, heap, lay, PLATES, type Area } from '../brickwork/lay';
import type { Brick } from '../data/builds';
import { UNIT } from '@/lib/scale';
import { PLATFORM } from './plan';

const STUD = 8 * UNIT, PLATE = 3.2 * UNIT, studs = (metres: number) => Math.round(metres / STUD);
/** half its breadth and half its depth, the ramp's length and half that one's breadth, and how many plates high it is */
const [HALF_X, HALF_Z, LONG, HALF] = [PLATFORM.halfX, PLATFORM.halfZ, PLATFORM.ramp.long, PLATFORM.ramp.half].map(studs), HIGH = Math.round(PLATFORM.top / PLATE);
/** every so many studs the ramp is a plate higher */
const STEP = LONG / HIGH;
/** its courses of bricks, and the one course of plates on top of them */
const COURSES = (HIGH - 1) / BRICK;

const ALL: Area = { x: -HALF_X - LONG, z: -HALF_Z, w: LONG + 2 * HALF_X, d: 2 * HALF_Z };
const onTop = (x: number) => x >= -HALF_X;
/** how many plates high it is over a stud (told by its north-west corner), and 0 beside it */
const highAt = (x: number, z: number): number => (
  onTop(x) ? HIGH : z >= -HALF && z < HALF ? Math.floor((x - ALL.x) / STEP) + 1 : 0
);

const STONE = ['#9b9a94', '#a6a5a0', '#8f8e89'], DARK = ['#77766f', '#6d6c67'], PAVING = ['#b3aea1', '#a9a497', '#b9b4a8'];
/** the battlements: on the north side and on the east one, two studs thick, so many courses high, and every other so many studs higher */
const THICK = 2, WALL = 2, MERLON = 4;
const inWall = (x: number, z: number) => onTop(x) && (z < -HALF_Z + THICK || x >= HALF_X - THICK);
const isMerlon = (x: number, z: number) => {
  const along = z < -HALF_Z + THICK ? x + HALF_X : z + HALF_Z;
  return Math.floor(along / MERLON) % 2 === 0 || (z < -HALF_Z + THICK && x >= HALF_X - THICK);
};

/** (they are laid when somebody asks for them first) */
export const platform = memoLast((): readonly Brick[] => {
  const rnd = mulberry32(33), top: Area = { x: -HALF_X, z: -HALF_Z, w: 2 * HALF_X, d: 2 * HALF_Z };
  const body = heap(BRICKS, ALL, 0, COURSES, (course) => (course === 0 ? DARK : STONE), rnd, (x, course, z) => highAt(x, z) >= (course + 1) * BRICK);
  // (what a whole course would be too much for)
  const plates = Array.from({ length: HIGH }, (_, up) => (
    lay(PLATES, ALL, up, PAVING, rnd, (x, z) => { const high = highAt(x, z); return up < high && up >= Math.floor(high / BRICK) * BRICK; }, up % 2 === 1)
  )).flat();
  const battlements = Array.from({ length: 2 * WALL }, (_, course) => (
    lay(BRICKS, top, HIGH + course * BRICK, STONE, rnd, (x, z) => inWall(x, z) && (course < WALL || isMerlon(x, z)), course % 2 === 1)
  )).flat();
  return [...body, ...plates, ...battlements];
});
