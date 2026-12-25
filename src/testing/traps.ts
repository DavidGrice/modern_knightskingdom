// The places in a thing that somebody would be caught in who stood there as it was built round them, or fell in: with room for
// them, and no way out for whoever walks, jumps and drops as the player does (game/playerPhysics/).
import { frameOf } from '@/game/playerPhysics/body';
import { FOOTING } from '@/game/playerPhysics/floor';
import type { Block, Shape } from '@/game/data/shapes';
import { roomFor, solidAt, topUnder } from '@/game/solidGeometry';

/** how far apart the spots are that are looked at (metres) */
const APART = 0.1;
/** how high they are in the course of a jump, and in how many spots' distance they may come down */
const JUMP = [0, 0.3, 0.6, 0.89], LEAP = 12;
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function trapsIn(shape: Shape): { x: number; y: number; z: number }[] {
  const { r, tall, step } = frameOf(false), half = Math.ceil((shape.reach + r) / APART), wide = 2 * half + 1;
  const spots = Array.from({ length: wide * wide }, (_, nth) => {
    const x = (Math.floor(nth / wide) - half) * APART, z = (nth % wide - half) * APART;
    const near = ([x0, , z0, x1, , z1]: Block) => x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1;
    return { x, z, solids: [solidAt({ ...shape, blocks: shape.blocks.filter(near) }, { x: 0, z: 0 })], known: new Map<number, boolean>() };
  });
  /** whether there is room for them at a spot with their feet at the height `y` */
  const room = (spot: number, y: number): boolean => {
    const { x, z, solids, known } = spots[spot], key = Math.round(y * 1e3);
    let is = known.get(key);
    if (is === undefined) known.set(key, is = roomFor(solids, [], x, z, { r, low: y + step, high: y + tall }));
    return is;
  };

  // every place they can stand: a spot's are next to each other, the highest first (what is no more than a step under one is none:
  // they would be up on that)
  const places: { spot: number; y: number }[] = [], first: number[] = [];
  spots.forEach(({ x, z, solids }, spot) => {
    first.push(places.length);
    for (let y = Infinity; y > step;) {
      y = Math.max(0, topUnder(solids, x, z, FOOTING, y - step - 1e-3));
      if (room(spot, y)) places.push({ spot, y });
    }
  });
  first.push(places.length);

  const out = new Set<number>();
  const getsOut = ({ spot, y }: { spot: number; y: number }): boolean => {
    for (const up of JUMP) {
      if (up && !room(spot, y + up)) return false;
      for (const [dx, dz] of WAYS) for (let far = 1; far <= LEAP; far++) {
        const i = Math.floor(spot / wide) + far * dx, k = spot % wide + far * dz, to = i * wide + k;
        if (i < 0 || k < 0 || i >= wide || k >= wide) return true;
        if (!room(to, y + up)) break;
        let on = first[to];
        while (on < first[to + 1] && places[on].y > y + up + step) on++;
        if (on < first[to + 1] && out.has(on)) return true;
      }
    }
    return false;
  };
  // from outside inwards: whoever gets to a place that one gets out from is out
  let left = places.map((_, nth) => nth);
  for (let before = Infinity; left.length < before;) {
    before = left.length;
    left = left.reverse().filter((nth) => {
      if (getsOut(places[nth])) out.add(nth);
      return !out.has(nth);
    });
  }
  return left.map((nth) => ({ x: spots[places[nth].spot].x, y: places[nth].y, z: spots[places[nth].spot].z }));
}
