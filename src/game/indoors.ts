// Where the villagers are who went into a house, for a player who comes in after them (villagerMobs.ts's `indoors`): on
// their bed if it is their own at night, and else at a table that stands there (tables.ts), or about the room, out of each
// other's way. From outside nobody sees them.
import { memoFor } from '@/lib/memo';
import { INTERIOR_RESIDENTS } from './data/cast/interiorResidents';
import { INTERIORS, KEEP_OFF_WALLS, enterSpawnFor, pocketFor } from './data/interiors';
import { frameOf } from './playerPhysics/body';
import { roomFor } from './solidGeometry';
import { furnitureOf } from './solids';
import { seatsIn, type Seat } from './seats';
import { useGameStore } from './store/gameStore';
import { seatInside } from './supper';
import type { PlacedBuilding, Prisoner } from './types';
import { villagerMobs } from './villagerMobs';

/** a place in a room; with a seat, they sit there */
type Spot = { x: number; z: number; seat?: Seat };

/** how far apart they stand, and how far from whoever lives there and from where the player comes in (metres) */
const APART = 0.75, CLEAR_OF = 0.9;

/** the spots of a room that are to be had: the seats, and then where somebody can stand, the innermost first */
const spotsOf = memoFor((b: PlacedBuilding): Spot[] => {
  const def = INTERIORS[b.type], room = pocketFor(b.type, b.id), solids = furnitureOf(b), { r, step, tall } = frameOf(false);
  const [halfX, halfZ] = [def.halfX - KEEP_OFF_WALLS, def.halfZ - KEEP_OFF_WALLS], host = INTERIOR_RESIDENTS[b.type];
  const taken: Spot[] = [enterSpawnFor(def, room), ...(host ? [{ x: room.x + host.localX, z: room.z + host.localZ }] : [])];
  const spots: Spot[] = seatsIn(b).map((seat) => ({ x: seat.x, z: seat.z, seat }));
  for (let z = halfZ; z >= -halfZ; z -= APART) {
    for (let x = -halfX; x <= halfX; x += APART) {
      const at = { x: room.x + x, z: room.z + z };
      const isClear = taken.every((other) => Math.hypot(at.x - other.x, at.z - other.z) >= CLEAR_OF);
      if (isClear && roomFor(solids, [], at.x, at.z, { r, low: step, high: tall })) spots.push(at);
    }
  }
  return spots;
});

/** Where the prisoners of a jail stand in its room: at the back of it, behind the bars if it has any, and the first of them where
 *  one sees them through the door in those. */
export const cellSpots = memoFor((b: PlacedBuilding): Spot[] => {
  const middle = pocketFor(b.type, b.id), { bars = -Infinity, furniture, cell } = INTERIORS[b.type];
  if (cell) return cell.map(({ x, z }) => ({ x: middle.x + x, z: middle.z + z }));
  const seenAt = middle.x + (furniture.find(({ what }) => what === 'barredDoor')?.x ?? 0), aside = ({ x, z }: Spot) => Math.abs(x - seenAt) - z;
  return spotsOf(b).filter(({ z }) => z - middle.z > bars).sort((a, c) => aside(a) - aside(c));
});

/** ...and which of them stands where */
export const inTheCell = (jail: PlacedBuilding, prisoners: readonly Prisoner[]): { p: Prisoner; at: Spot }[] => {
  const spots = cellSpots(jail);
  return prisoners.filter((p) => p.jail === jail.id).slice(0, spots.length).map((p, i) => ({ p, at: spots[i] }));
};

/** Where somebody is in the house `b`: on their own seat, if it is the tavern and they have one there (supper.ts), or on their feet and
 *  looking to its door; null if they are not in there, or it is too full of others.
 *  They keep the first spot that is free for as long as they stay, whoever comes or goes: the player may be talking to them. */
export function standingIn(b: PlacedBuilding, id: string): Spot | null {
  const mob = villagerMobs[id], spots = spotsOf(b);
  if (mob?.indoors !== b.id || mob.abed) return null;
  if (mob.spot === undefined) {
    const taken = new Set(Object.values(villagerMobs).flatMap((m) => (m.indoors === b.id && !m.abed ? [m.spot] : [])));
    const own = spots[0]?.seat ? seatInside({ id }, useGameStore.getState()) : null;
    const free = own !== null && !taken.has(own) ? own : spots.findIndex(({ seat }, n) => !seat && !taken.has(n));
    if (free < 0) return null;
    mob.spot = free;
  }
  return spots[mob.spot] ?? null;
}
