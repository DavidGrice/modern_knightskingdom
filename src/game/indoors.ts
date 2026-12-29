// Where the villagers are who went into a house, for a player who comes in after them (villagerMobs.ts's `indoors`): on
// their bed if it is their own at night, and else about the room, out of each other's way. From outside nobody sees them.
import { memoFor } from '@/lib/memo';
import { INTERIOR_RESIDENTS } from './data/cast/interiorResidents';
import { INTERIORS, KEEP_OFF_WALLS, enterSpawnFor, pocketFor } from './data/interiors';
import { frameOf } from './playerPhysics/body';
import { roomFor } from './solidGeometry';
import { furnitureOf } from './solids';
import type { PlacedBuilding } from './types';
import { villagerMobs } from './villagerMobs';

type Spot = { x: number; z: number };

/** how far apart they stand, and how far from whoever lives there and from where the player comes in (metres) */
const APART = 0.75, CLEAR_OF = 0.9;

/** the spots of a room where somebody can stand, the innermost first */
const spotsOf = memoFor((b: PlacedBuilding): Spot[] => {
  const def = INTERIORS[b.type], room = pocketFor(b.type, b.id), solids = furnitureOf(b), { r, step, tall } = frameOf(false);
  const [halfX, halfZ] = [def.halfX - KEEP_OFF_WALLS, def.halfZ - KEEP_OFF_WALLS], host = INTERIOR_RESIDENTS[b.type];
  const taken: Spot[] = [enterSpawnFor(def, room), ...(host ? [{ x: room.x + host.localX, z: room.z + host.localZ }] : [])];
  const spots: Spot[] = [];
  for (let z = halfZ; z >= -halfZ; z -= APART) {
    for (let x = -halfX; x <= halfX; x += APART) {
      const at = { x: room.x + x, z: room.z + z };
      const isClear = taken.every((other) => Math.hypot(at.x - other.x, at.z - other.z) >= CLEAR_OF);
      if (isClear && roomFor(solids, [], at.x, at.z, { r, low: step, high: tall })) spots.push(at);
    }
  }
  return spots;
});

/** Where somebody stands in the house `b` that they are in, looking to its door; null if it is too full of others. */
export function standingIn(b: PlacedBuilding, id: string): Spot | null {
  const inside = Object.keys(villagerMobs).filter((one) => villagerMobs[one].indoors === b.id && !villagerMobs[one].abed);
  return spotsOf(b)[inside.indexOf(id)] ?? null;
}
