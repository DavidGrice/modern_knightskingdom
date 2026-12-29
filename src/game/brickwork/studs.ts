// The studs on top of laid bricks that nothing stands on. A brick's file has a picture of them on its top, which from near
// looks as flat as it is: round the player they are drawn in the round (components/world/Brickwork.tsx).
import { UNIT } from '@/lib/scale';
import type { Brick } from '../data/builds';
import { measured } from '../data/modelSizes';

/** in units of the models' files: how far a stud is from the next, how thick and how high it is, and a plate */
const APART = 8, PLATE = 3.2;
export const STUD = { r: 2.4 * UNIT, h: 1.7 * UNIT } as const;

/** which bricks have studs all over their top, and which of them are round */
const STUDDED = /^(basic|slim)\//, ROUND = /^cylindrical\/(00|02|04|06|14|16|08)_/;

/** where a stud stands (metres), and its colour */
export interface Stud { x: number; y: number; z: number; colour: string }

export function studsOn(bricks: readonly Brick[]): Stud[] {
  const spots = bricks.map(({ what, at: [x, up, z], turn = 0, colour }) => {
    const [w, h, d] = measured(what), across = turn % 2 === 1;
    return { what, x, z, colour, up, top: up + h / PLATE, w: (across ? d : w) / APART, d: (across ? w : d) / APART };
  });
  // what lies on what: the half studs that are covered at each height, in tenths of a plate
  const level = (up: number) => Math.round(up * 10), spot = (x: number, z: number) => (Math.floor(x * 2) + 4096) * 8192 + Math.floor(z * 2) + 4096;
  const covered = new Map<number, Set<number>>(spots.map(({ top }) => [level(top), new Set()]));
  for (const { x, z, w, d, up } of spots) {
    const over = covered.get(level(up));
    if (!over) continue;
    for (let i = 0.25; i < w; i += 0.5) for (let k = 0.25; k < d; k += 0.5) over.add(spot(x - w / 2 + i, z - d / 2 + k));
  }
  return spots.flatMap(({ what, x, z, w, d, top, colour }) => {
    const round = ROUND.test(what);
    if (!colour || !(round || STUDDED.test(what))) return [];
    const over = covered.get(level(top))!, studs: Stud[] = [];
    for (let i = 0.5; i < w; i++) {
      for (let k = 0.5; k < d; k++) {
        const [sx, sz] = [x - w / 2 + i, z - d / 2 + k];
        if (round && Math.hypot(sx - x, sz - z) > w / 2 + 0.1) continue;
        if (!over.has(spot(sx, sz))) studs.push({ x: sx * APART * UNIT, y: top * PLATE * UNIT, z: sz * APART * UNIT, colour });
      }
    }
    return studs;
  });
}
