// Where people walk. All that happens on the road asks here, and nowhere else, which ways there are in a world: at home the
// road from each of its ends to each other (data/road.ts), in the other worlds from where a traveler arrives to whoever
// lives there, and from one of those to the next (data/places.ts). When there are roads of another kind,
// this is what has to know of them.
import { inSentence } from '@/lib/words';
import { GROUNDS } from '../data/grounds';
import { isNpcRevealed, NPCS } from '../data/npcs';
import { roadWays } from '../data/road';
import { MERCHANT_SPOT } from '../data/trade';
import { POND } from '../data/world';
import { isOpenWorld, isOwnPlace, TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { ROADS } from '../realm/lines.data';
import type { Spot } from './types';

/** whether anybody travels there at all: not under the ground, nor in a ring, nor on a challenge ground, nor (so far) where the
 *  game has laid a place of its own */
export const traveled = (world: string | null): boolean => world === null || (isOpenWorld(world) && !isOwnPlace(world));

/** who lives in a world, and where */
const residentsOf = (world: string) => NPCS.filter((n) => n.world === world);

const known = new Map<string | null, Spot[][]>();

/** home is the middle of the open country, whose roads go on from its own as far as the edge of every place (realm/) */
const openRoads = (): Spot[][] => ROADS.map((line) => line.map(([x, z]) => ({ x, z })));

/** the ways people take in `world` (null: home), each a list of the points where it turns */
export function waysIn(world: string | null): readonly Spot[][] {
  let ways = known.get(world);
  if (!ways) known.set(world, ways = world === null ? [...roadWays(), ...openRoads()] : traveled(world) ? betweenPlaces(world) : []);
  return ways;
}

function betweenPlaces(world: string): Spot[][] {
  const spot = ({ x, z }: Spot): Spot => ({ x, z });
  const places = [TEMPLATE_ARRIVAL_SPAWN[world], ...residentsOf(world)].map(spot);
  const [arrival, ...homes] = places;
  return [...homes.map((home) => [arrival, home]), ...homes.slice(1).map((home, i) => [homes[i], home])];
}

/** a place somebody may ask the way to, by the name one has for it in a sentence */
export interface Landmark extends Spot { name: string }

/** those of `world` that somebody can know of who has done these quests */
export function landmarksIn(world: string | null, quests: readonly string[]): Landmark[] {
  if (world === null) {
    return [
      ...GROUNDS.map(({ name, x, z }) => ({ name: inSentence(name), x, z })),
      { name: "the merchant's camp", x: MERCHANT_SPOT.x, z: MERCHANT_SPOT.z },
      { name: 'the pond', x: POND.x, z: POND.z },
    ];
  }
  const arrival = TEMPLATE_ARRIVAL_SPAWN[world];
  return [
    ...residentsOf(world).filter((n) => isNpcRevealed(n, quests)).map(({ name, x, z }) => ({ name, x, z })),
    ...(arrival ? [{ name: 'the road out of this valley', x: arrival.x, z: arrival.z }] : []),
  ];
}

/** what a world is called in a sentence: "the River Landing" */
export const nameOfWorld = (world: string | null): string => (world === null ? 'your homestead' : inSentence(WORLD_DESTINATION_BY_ID[world].name));

/** ...and where it is, for somebody in `here`: "at the River Landing" */
export const whereIs = (world: string, here: string | null): string => (world === here ? 'in this very valley' : `at ${nameOfWorld(world)}`);

const POINTS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] as const;
export type Bearing = (typeof POINTS)[number];
/** the point of the compass at which `to` lies from `from` (north is -z, east +x: facing.ts) */
export const bearing = (from: Spot, to: Spot): Bearing => POINTS[(Math.round(Math.atan2(to.x - from.x, from.z - to.z) / (Math.PI / 4)) + 8) % 8];
/** ...and so many eighths of a turn further round */
export const turned = (b: Bearing, by: number): Bearing => POINTS[(POINTS.indexOf(b) + by + 8) % 8];

/** The spot `s` metres along a way, the way's direction there, and what is left of it on either side. */
export function alongWay(way: readonly Spot[], s: number): { x: number; z: number; along: Spot; onward: Spot[]; back: Spot[] } | null {
  let left = s;
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1], way[i]], long = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= long && long > 0) {
      const along = { x: (b.x - a.x) / long, z: (b.z - a.z) / long };
      return { x: a.x + along.x * left, z: a.z + along.z * left, along, onward: way.slice(i), back: way.slice(0, i).reverse() };
    }
    left -= long;
  }
  return null;
}

export const lengthOf = (way: readonly Spot[]): number => way.slice(1).reduce((sum, b, i) => sum + Math.hypot(b.x - way[i].x, b.z - way[i].z), 0);

/** how far (x, z) is from the nearest way in `world` */
export function fromAnyWay(world: string | null, x: number, z: number): number {
  let best = Infinity;
  for (const way of waysIn(world)) {
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1], way[i]], dx = b.x - a.x, dz = b.z - a.z, long2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / long2));
      best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
    }
  }
  return best;
}
