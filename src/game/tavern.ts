// The tavern at home: when the day's work is done, that is where the homestead's folk go. They have their supper there and stay
// until it is time for bed (ai/actions/goToTavern.ts), at the tables in its room (data/interiors.ts), whatever the weather. Whoever
// has no seat in there, but one at a table outside, has supper at that first when it is dry.
//
// Without one they have supper at a table or by the fire (ai/actions/eatSupper.ts), and spend the evening round that.
import { memoLast } from '@/lib/memo';
import { isEvening } from './data/villagers';
import { worldEnv } from './env';
import { feastCalls } from './feast/now';
import { getNavGridOrNull } from './navgrid';
import type { Solid } from './solidGeometry';
import { solidsIn } from './solids';
import type { GameState } from './store/gameStore';
import { eatsHere, hasSupped, isSupperTime, mealsIn, seatFor, tavernAt, turnOf } from './supper';
import type { PlacedBuilding, Villager } from './types';
import { villagerMobs } from './villagerMobs';
import { wayIn } from './wayOut';

type Spot = { x: number; z: number };
/** as much rain as nobody minds at table */
const DRY = 0.05;
/** At bedtime they come out one after the other, so many seconds apart: there is but the one door. */
const APART = 2;

const doorOf = memoLast((tavern: PlacedBuilding, solids: readonly Solid[]): Spot => wayIn(tavern, solids));

/** whether somebody who is in there still waits for their turn at the door, when it is time for bed */
const waits = (who: Villager, tavern: PlacedBuilding, villagers: readonly Villager[]): boolean => (
  villagerMobs[who.id]?.indoors === tavern.id && isEvening(worldEnv.time - (turnOf(who, villagers) * APART) / worldEnv.dayLength)
);

/** The tavern that somebody goes to now, or stays in, and where its door is, for whoever is at `from`; null if it is not the hour,
 *  or there is none, or no way to it, or they are called to a feast (feast/). */
export function eveningAt(id: string, from: Spot, { villagers, buildings, inventory }: Pick<GameState, 'villagers' | 'buildings' | 'inventory'>): { tavern: PlacedBuilding; door: Spot } | null {
  const tavern = tavernAt(buildings), who = tavern && villagers.find((v) => v.id === id);
  if (!who || feastCalls() || !eatsHere(who) || !(isSupperTime(id) || waits(who, tavern, villagers))) return null;
  if (seatFor(who, { villagers, buildings }) && !hasSupped(who) && mealsIn(inventory) && worldEnv.rain <= DRY) return null;
  const door = doorOf(tavern, solidsIn(null));
  return getNavGridOrNull(null)?.ownReachable(from.x, from.z, door.x, door.z) === false ? null : { tavern, door };
}
