// The land that Richard's challenge grounds lie in: a level field as far as one can walk there (a circle round its middle), a
// ring of wooded hills round that, and one way in from the north, between two of the hills. Worked out, not drawn, as that of
// the Queen's Gardens is (gardens/land.ts).
//
// In metres from the middle of a ground. Nobody asks this for the height of the ground but the mesh that is made of it
// (components/places/ChallengeGround.tsx): everybody else stands on that.
import { MathUtils } from 'three';
import { memoEach, memoLast } from '@/lib/memo';
import { mulberry32 } from '@/lib/rng';
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { CLAIM_RADIUS } from '../data/buildables/region';
import { CAMPAIGN } from '../data/campaign';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { arrivalOf, coursesOf, PLATFORM, PLATFORM_GROUND, markersOf, planOf } from './plan';

const { smoothstep } = MathUtils;
interface Spot { x: number; z: number }

/** a side of a square of the land's mesh, how far the hills go on past the field, and how much lower than that they end */
export const FINE = 5;
const HILLS = 95;
export const LAND_ENDS = -3;
/** the land is a square of so many metres to each side of the middle */
export const halfOf = memoEach((ground: string): number => Math.ceil((WORLD_DESTINATION_BY_ID[ground].radius + HILLS) / FINE) * FINE);
/** the field is level so far past where one can walk: farther than a square of the mesh is wide from corner to corner */
const LEVEL = 8;

/** each ground has hills of its own: they are the same waves, seen from somewhere else */
const shiftOf = (ground: string): number => Number(ground.slice(-1)) * 37;

/** the middle of the way in, so far to the north: it winds, so that nobody looks out along it */
export const wayInX = memoEach((ground: string) => {
  const from = planOf(ground).roadEnd, side = Number(ground.slice(-1)) % 2 ? 1 : -1;
  return (z: number): number => side * 17 * Math.sin(Math.max(0, from - z) / 38);
});

/** three long waves across each other: -1 to 1, and never the same twice in here */
const rolling = (x: number, z: number): number => (
  0.45 * Math.sin(x * 0.037 + 1.3 * Math.sin(z * 0.017)) + 0.35 * Math.sin(z * 0.045 + 1.7 + 0.9 * Math.sin(x * 0.023)) + 0.2 * Math.sin((x + z) * 0.083 + 4)
);

/** how high the land of a ground is at a spot */
export const landOf = memoEach((ground: string) => {
  const { radius } = WORLD_DESTINATION_BY_ID[ground], half = halfOf(ground), way = wayInX(ground), shift = shiftOf(ground);
  return (x: number, z: number): number => {
    const far = Math.hypot(x, z), out = far - radius - LEVEL;
    if (out <= 0) return 0;
    const hill = smoothstep(out, 0, 52) * (14 + 7 * rolling(x + shift, z - shift));
    const open = z < 0 ? 1 - smoothstep(Math.abs(x - way(z)), 5, 30) : 0; // (the way in climbs over a low saddle)
    const ends = 1 - smoothstep(far, half - 40, half - 4); // beyond its crest the land falls away again, to the plain that is all round
    return hill * (1 - open * 0.68) * ends + LAND_ENDS * (1 - ends);
  };
});

/** a tree: where it stands, which way it is turned, and how large (times its model at the size of a brick) */
interface Grown extends Spot { y: number; yaw: number; scale: number }
export interface Woods { tall: readonly Grown[]; low: readonly Grown[] }

/** a round piece of a ground that is to stay clear */
interface Clear extends Spot { r: number }
/** What a ground needs its room for: every place where a challenge has somebody stand, set something up or go to, the markers of
 *  its trials, and all that stands about. */
const clearOf = (ground: string): Clear[] => {
  const { cast, engines = [], bench, cedric, model, tower, column, gates, steps } = CAMPAIGN[ground], { about, foot } = planOf(ground);
  const along = (a: Spot, b: Spot, r: number): Clear[] => {
    const many = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 6);
    return Array.from({ length: many + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / many, z: a.z + (b.z - a.z) * i / many, r }));
  };
  return [
    ...[...Object.values(cast), ...engines, bench, cedric, model, ...Object.values(gates ?? {})].flatMap((at) => (at ? [{ x: at.x, z: at.z, r: 10 }] : [])),
    ...steps.flatMap(({ trigger }) => {
      const to = trigger && ('reach' in trigger ? trigger.reach : 'site' in trigger ? trigger.site : undefined);
      return to ? [{ ...to, r: to.r + 10 }] : [];
    }),
    ...(tower ? along(tower.from, tower.to, 12) : []), ...(column ? along(column.from, column.to, 6) : []),
    ...markersOf(ground).map((at) => ({ ...at, r: 5 })), ...coursesOf(ground).flatMap((course) => course.slice(1).flatMap((ring, i) => along(course[i], ring, 7))),
    ...about.flatMap(({ x, z, of }) => of.map((thing) => ({ x: x + thing.x, z: z + thing.z, r: 5 }))),
    ...along({ x: 0, z: planOf(ground).roadEnd }, { x: 0, z: foot }, 13), { x: 0, z: arrivalOf(ground), r: 22 }, { x: 0, z: foot + 7, r: 24 },
    ...(ground === PLATFORM_GROUND ? along({ x: PLATFORM.x - PLATFORM.halfX - PLATFORM.ramp.long, z: PLATFORM.z }, PLATFORM, 13) : []),
  ];
};

const grown = (rnd: () => number, x: number, y: number, z: number): Grown => ({ x, y: y - 0.05, z, yaw: rnd() * Math.PI * 2, scale: (0.85 + rnd() * 0.6) * WORLD_SCALE / UNIT });
/** how many trees there are to so many square metres of the hills, and how many groves in the field, each with up to so many trees */
const THICK = 1 / 330, GROVES = 15, TREES = 9;

/** The woods of a ground: `hills` round it, where nobody gets to, and groves in the field, out of the way of all that goes on there. */
export const woodsOf = memoEach((ground: string): { hills: Woods; field: Woods } => {
  const { radius } = WORLD_DESTINATION_BY_ID[ground], half = halfOf(ground), landAt = landOf(ground), way = wayInX(ground), clear = clearOf(ground);
  const rnd = mulberry32(90 + shiftOf(ground)), hills = { tall: [] as Grown[], low: [] as Grown[] }, field = { tall: [] as Grown[], low: [] as Grown[] };
  const inTheWay = (x: number, z: number, room: number) => z < 0 && Math.abs(x - way(z)) < room;
  const outer = half - 30, many = Math.round(Math.PI * (outer ** 2 - radius ** 2) * THICK);
  for (let i = 0; i < many; i++) {
    const far = Math.sqrt(radius ** 2 + rnd() * (outer ** 2 - radius ** 2)), round = rnd() * Math.PI * 2, x = Math.sin(round) * far, z = Math.cos(round) * far;
    if (far > radius + LEVEL + 3 && !inTheWay(x, z, 9)) (rnd() < 0.72 ? hills.tall : hills.low).push(grown(rnd, x, landAt(x, z), z));
  }
  const free = (x: number, z: number) => Math.hypot(x, z) < radius - 4 && !inTheWay(x, z, 9) && clear.every((it) => Math.hypot(x - it.x, z - it.z) > it.r);
  const stand = (x: number, z: number) => [...field.tall, ...field.low].every((tree) => Math.hypot(tree.x - x, tree.z - z) > 2.6);
  for (let grove = 0, tries = 0; grove < GROVES && tries < 400; tries++) {
    // (farther out there are more of them)
    const far = radius * (0.3 + 0.66 * Math.sqrt(rnd())), round = rnd() * Math.PI * 2, gx = Math.sin(round) * far, gz = Math.cos(round) * far;
    if (!free(gx, gz)) continue;
    grove++;
    for (let i = 0; i < TREES; i++) {
      const x = gx + (rnd() - 0.5) * 17, z = gz + (rnd() - 0.5) * 17;
      if (free(x, z) && stand(x, z)) (rnd() < 0.6 ? field.tall : field.low).push(grown(rnd, x, 0, z));
    }
  }
  return { hills, field };
});

/** as far past the edge of a plot no tree of the field stands: its crown would hang over it */
const CROWN = 2.5;
const without = memoEach((ground: string) => memoLast((x: number | undefined, z: number | undefined): Woods => {
  const { field } = woodsOf(ground), { origin } = WORLD_DESTINATION_BY_ID[ground];
  if (x === undefined || z === undefined) return field;
  const stays = (tree: Grown) => Math.max(Math.abs(origin.x + tree.x - x), Math.abs(origin.z + tree.z - z)) > CLAIM_RADIUS + CROWN;
  return { tall: field.tall.filter(stays), low: field.low.filter(stays) };
}));
/** The groves of a ground as they are now. On the plot that the player has claimed there they are cut down, for whatever is built on it. */
export const grovesOf = (ground: string, plot: Spot | undefined): Woods => without(ground)(plot?.x, plot?.z);
