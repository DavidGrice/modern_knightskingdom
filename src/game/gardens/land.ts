// The land the Queen's Gardens lie in: a level lawn as far as the outer hedge and a little beyond, a ring of hills round it
// that shelters them from the wind, and one way in from the south, between two of the hills. Worked out, not drawn.
//
// In metres from the middle of the place. Nobody asks this for the height of the ground but the mesh that is made of it
// (components/places/QueensGardens.tsx): everybody else stands on that.
import { MathUtils } from 'three';
import { mulberry32 } from '@/lib/rng';
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { GROUNDS, METRES } from './plan';

const { smoothstep } = MathUtils;

/** The land is a square of so many metres to each side of the middle, and lies as low as the lawn where it ends: there it goes on as the open country. */
export const LAND_HALF = 190, LAND_ENDS = 0;

/** the level ground: the gardens, and a strip round them wide enough to walk along the hedge */
const [WEST, EAST, NORTH, SOUTH] = [GROUNDS.x, GROUNDS.x + GROUNDS.w, GROUNDS.z, GROUNDS.z + GROUNDS.d].map((v, i) => v * METRES.stud + (i % 2 ? 8 : -8));

/** the middle of the way in, so far to the south: it winds, so that nobody looks out along it */
export const wayInX = (z: number): number => 16 * Math.sin(Math.max(0, z - SOUTH) / 34);

/** three long waves across each other: -1 to 1, and never the same twice in here */
const rolling = (x: number, z: number): number => (
  0.45 * Math.sin(x * 0.043 + 1.3 * Math.sin(z * 0.019)) + 0.35 * Math.sin(z * 0.051 + 1.7 + 0.9 * Math.sin(x * 0.027)) + 0.2 * Math.sin((x + z) * 0.093 + 4)
);

export function landAt(x: number, z: number): number {
  const out = Math.hypot(Math.max(WEST - x, 0, x - EAST), Math.max(NORTH - z, 0, z - SOUTH));
  if (!out) return 0;
  const hill = smoothstep(out, 0, 62) * (11 + 5 * rolling(x, z));
  // the way in climbs over a low saddle
  const beside = Math.abs(x - wayInX(z)), open = z > SOUTH ? 1 - smoothstep(beside, 4, 26) : 0;
  // beyond its crest the land falls away again, to the country that is all round
  const ends = 1 - smoothstep(Math.hypot(x, z), LAND_HALF - 45, LAND_HALF - 2);
  return (hill * (1 - open * 0.62)) * ends + LAND_ENDS * (1 - ends);
}

/** a tree of the hills: where it stands, which way it is turned, and how large (times its model at the size of a brick) */
interface Grown { x: number; y: number; z: number; yaw: number; scale: number }

/** The woods on the hills, thinner towards the gardens, and none on the way in: tall trees, and low ones. */
export const WOODS = ((): { tall: Grown[]; low: Grown[] } => {
  const rnd = mulberry32(5), tall: Grown[] = [], low: Grown[] = [], reach = LAND_HALF - 20;
  while (tall.length + low.length < 170) {
    const x = (rnd() * 2 - 1) * reach, z = (rnd() * 2 - 1) * reach, y = landAt(x, z);
    if (Math.hypot(x, z) > reach || y < 2 + rnd() * 6 || (z > 0 && Math.abs(x - wayInX(z)) < 10)) continue;
    (rnd() < 0.7 ? tall : low).push({ x, y: y - 0.1, z, yaw: rnd() * Math.PI * 2, scale: (0.9 + rnd() * 0.6) * WORLD_SCALE / UNIT });
  }
  return { tall, low };
})();
