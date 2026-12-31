// The tower for ravens at home. With one, word of an attack on a settlement comes on the day before it (garrisonDays.ts), while there
// is still time to send guards. And while raiders lie around a settlement a raven can be sent from it for help: riders come by the
// next dawn and drive them off. That costs gold, and the raven has to rest before it flies so far again.
import { nameOfPlace } from './garrisons';
import { standsIn } from './standing';
import type { GameState } from './store/gameStore';
import type { PlacedBuilding } from './types';
import type { Landmarks } from './types/save';

/** what the riders ask (gold), and so many days after it was sent a raven can fly for help again */
export const HELP_COSTS = 30, RESTS_FOR = 3;

export const hasRavenTower = (buildings: readonly PlacedBuilding[]): boolean => standsIn(buildings, 'raven_tower');

/** whether riders who were sent for come to that settlement as `day` dawns */
export const helpComes = ({ raven }: Landmarks, world: string, day: number): boolean => raven?.to === world && raven.day === day - 1;

/** The settlement that a raven can be sent for: of those that are surrounded the one that has held out the longest. `not` says why
 *  none can fly just now. Null while there is nobody to help. */
export function helpFor({ settlements, landmarks: { raven }, inventory }: Pick<GameState, 'settlements' | 'landmarks' | 'inventory'>, day: number): { world: string; not?: string } | null {
  const [first] = Object.entries(settlements).filter(([, s]) => s.siege).sort(([, a], [, b]) => a.siege!.day - b.siege!.day);
  if (!first) return null;
  const [world] = first, left = raven ? raven.day + RESTS_FOR - day : 0;
  if (raven && helpComes({ raven }, world, day + 1)) return { world, not: `Help is on its way to ${nameOfPlace(world)}` };
  if (left > 0) return { world, not: `The raven is worn out. It can fly for help again ${left === 1 ? 'tomorrow' : `in ${left} days`}` };
  return (inventory.gold ?? 0) < HELP_COSTS ? { world, not: `To send a raven for help takes ${HELP_COSTS} gold` } : { world };
}
