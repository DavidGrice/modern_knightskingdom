// The jewels that can be dug out of the Jewel Deeps. The crystals sit fast, and the miners leave them alone; but in each of the
// four chambers one jewel has come loose, at the foot of one of its clusters, and glints. Whoever has a pickaxe can have it.
// Some days later the next one is loose, by whichever cluster chance has it. By a small cluster it is a flawed one, by the great
// one in the middle a clear one.
import { hashId, mulberry32 } from '@/lib/rng';
import { memoEach, memoLast } from '@/lib/memo';
import { studsUnder } from '../brickwork/lay';
import { hollowAt } from '../brickwork/rock';
import { STONES, type Jewel, type Stone } from '../crafting/jewels';
import type { Brick } from '../data/builds';
import { theDeeps } from '../ownPlaces';
import type { PlacesMemory } from '../types';
import { CHAMBERS, CRYSTALS, heightOf, PLATE, STUD, type Cluster } from './plan';

type Dug = Pick<PlacesMemory, 'dug'>;

/** so many days until the next one is loose */
export const GROWS_FOR = 3;
/** in how many days there is one again in some chamber (0: there is one) */
export const nextLoose = ({ dug }: Dug, today: number): number => Math.max(0, Math.min(...STONES.map((stone) => (dug[stone] ?? -Infinity) + GROWS_FOR - today)));
export const isLoose = (stone: Stone, { dug }: Dug, today: number): boolean => today - (dug[stone] ?? -Infinity) >= GROWS_FOR;

/** The jewel that is loose in the chamber of `stone`, or will be next, and by which cluster: by the day of the last one, so that
 *  it does not move before it is dug out. */
export function looseIn(stone: Stone, { dug }: Dug): { jewel: Jewel; by: Cluster } {
  const there = CRYSTALS.filter((cluster) => cluster.jewel === stone && spotBy(cluster)), by = there[Math.floor(mulberry32(hashId(`the loose ${stone} after day ${dug[stone] ?? 'none'}`))() * there.length)];
  return { jewel: { stone, cut: by.great ? 'clear' : 'flawed' }, by };
}

/** what stands on the floor, by the stud it stands on: nobody can lie or stand there */
const takenUp = memoLast((): ReadonlySet<string> => {
  const { works, crystals } = theDeeps();
  return new Set([...works, ...crystals].flatMap((brick) => studsUnder(brick).flatMap(([x, z]) => (
    [0, 0.5].flatMap((i) => [0, 0.5].map((k) => `${Math.floor(x + i)} ${Math.floor(z + k)}`))
  ))));
});

const isBare = (x: number, z: number, floor: number): boolean => hollowAt(theDeeps().rock, x, z)?.[0] === floor && !takenUp().has(`${x} ${z}`);

/** a stud and the eight round it */
const ROUND = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((k) => [i, k] as const));
/** The studs of a chamber on which the player can stand, and that they get to: with bare ones all round, and the most that hang
 *  together, for between the crystals and the wall there may be room that nobody comes to. */
const standsIn = memoEach((stone: Stone): ReadonlySet<string> => {
  const { x, z, rx, rz, floor } = CHAMBERS[stone], free = new Map<string, readonly [number, number]>(), all: Set<string>[] = [];
  for (let sx = x - rx; sx < x + rx; sx++) {
    for (let sz = z - rz; sz < z + rz; sz++) if (ROUND.every(([i, k]) => isBare(sx + i, sz + k, floor))) free.set(`${sx} ${sz}`, [sx, sz]);
  }
  for (const [key, from] of free) {
    if (all.some((some) => some.has(key))) continue;
    const some = new Map([[key, from]]);
    for (const [sx, sz] of some.values()) {
      for (const next of [[sx + 1, sz], [sx - 1, sz], [sx, sz + 1], [sx, sz - 1]] as const) if (free.has(next.join(' '))) some.set(next.join(' '), next);
    }
    all.push(new Set(some.keys()));
  }
  return all.reduce((most, some) => (some.size > most.size ? some : most));
});

/** how far from the middle of the cluster a jewel lies at the most, and how far off whoever digs for it stands (studs) */
const NEAR = 7, BESIDE = 3;

/** Where a jewel lies that has come loose from a cluster, in metres from the middle of the place: on the nearest bare stud on the
 *  side of the open chamber that has bare ones all round, and that one can stand before with nothing in between. Null: there is
 *  none, so none comes loose there. */
export const spotBy = memoEach((cluster: Cluster): { x: number; y: number; z: number } | null => {
  const { x, z, course } = cluster, room = CHAMBERS[cluster.jewel], stands = standsIn(cluster.jewel);
  const inwards = (mx: number, mz: number) => cluster.great || Math.hypot(mx - room.x, mz - room.z) < Math.hypot(x - room.x, z - room.z);
  const canDig = (mx: number, mz: number) => Array.from({ length: 8 }, (_, turn) => turn * Math.PI / 4).some((way) => {
    const at = (far: number) => [Math.floor(mx + Math.sin(way) * far), Math.floor(mz + Math.cos(way) * far)] as const;
    return stands.has(at(BESIDE).join(' ')) && isBare(...at(1), course) && isBare(...at(2), course);
  });
  const [spot] = Array.from({ length: (2 * NEAR) ** 2 }, (_, i) => [x - NEAR + (i % (2 * NEAR)) + 0.5, z - NEAR + Math.floor(i / (2 * NEAR)) + 0.5] as const)
    .filter(([mx, mz]) => Math.hypot(mx - x, mz - z) < NEAR && stands.has(`${Math.floor(mx)} ${Math.floor(mz)}`) && inwards(mx, mz) && canDig(mx, mz))
    .sort(([a, b], [c, d]) => Math.hypot(a - x, b - z) - Math.hypot(c - x, d - z));
  return spot ? { x: spot[0] * STUD, y: heightOf(course), z: spot[1] * STUD } : null;
});

/** What a jewel broke out of, about where it lies: round studs of the rock, one on top. */
const RUBBLE = [[-0.55, 0, -0.35, '#7d6245'], [0.5, 0, -0.5, '#695138'], [0.1, 0, 0.6, '#8a6d4c'], [-0.1, 1, -0.2, '#695138']] as const;
export const rubbleAt = ({ x, y, z }: { x: number; y: number; z: number }): Brick[] => (
  RUBBLE.map(([dx, up, dz, colour]) => ({ what: 'cylindrical/04_l614100', at: [x / STUD + dx, y / PLATE + up, z / STUD + dz], colour }))
);

/** all that glint there today */
export const looseToday = memoLast((places: Dug, today: number): { stone: Stone; x: number; y: number; z: number }[] => (
  STONES.filter((stone) => isLoose(stone, places, today)).map((stone) => ({ stone, ...spotBy(looseIn(stone, places).by)! }))
));
