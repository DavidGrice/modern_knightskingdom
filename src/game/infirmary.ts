// The infirmary at home: whoever is knocked down there while the player's people fight for the place, a guard, a villager or
// Tam, is up again in half the time, and the wounds of a guard who still stands heal as long as he has nobody to fight. A
// garrison that was wounded in a settlement is well again a day sooner where one stands (garrisons.ts).
import { memoFor } from '@/lib/memo';
import { DOWNED_RECOVER_MS } from './defenders';
import { isBuilt, type PlacedBuilding } from './types';

/** how much of the time on the ground it leaves, and how much health a guard gets back in a second */
const TIMES = 0.5, HEALS = 0.4;

/** the worlds where one stands, finished */
const standing = memoFor((buildings: readonly PlacedBuilding[]): ReadonlySet<string | null> => (
  new Set(buildings.flatMap((b) => (b.type === 'infirmary' && isBuilt(b) ? [b.world ?? null] : [])))
));
export const infirmaryIn = (buildings: readonly PlacedBuilding[], world: string | null = null): boolean => standing(buildings).has(world);

/** How long somebody stays down who is knocked down in that world (ms of play). */
export const downedFor = (buildings: readonly PlacedBuilding[], world: string | null = null): number => (
  DOWNED_RECOVER_MS * (infirmaryIn(buildings, world) ? TIMES : 1)
);

/** How much health comes back to a guard at home in `dt` seconds in which he fights nobody. */
export const healsBy = (buildings: readonly PlacedBuilding[], dt: number): number => (infirmaryIn(buildings) ? HEALS * dt : 0);
