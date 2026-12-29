// An outlaw band's captain as a foe: the figure, the arms and the name are the captain's own (data/captains.ts), and the
// strength is their rank's (game/captains.ts), on top of what the player's progress makes of every raider (enemyStore.ts).
import { captainStrength, leaderOf, type Captain } from '../captains';
import { KIND_HP } from '../data/enemies';
import { raidPlan } from '../directors/state';
import { hideoutOf } from '../hideouts';
import type { GameState } from '../store/gameStore';
import { foesIn, useEnemyStore, type EnemyData } from './enemyStore';
import { stillStands } from './knockdown';

/** Makes this foe, a 'captain' just spawned, the captain `who` of the band at `band`: on their horse, if they have one, only
 *  on a raid (there is no room to ride in a camp). */
export function asCaptain(foe: EnemyData, { called, look, arms, rank, way, horse }: Captain, band: string): EnemyData {
  const { health, blow } = captainStrength(rank), maxHp = Math.round(KIND_HP.captain * foe.scale * health);
  return Object.assign(foe, {
    who: { name: called, look, arms, crest: horse && 'lion' }, way, leads: band, mountAsset: foe.raid ? horse : undefined,
    maxHp, hp: maxHp, scale: foe.scale * blow,
  } satisfies Partial<EnemyData>);
}

/** a band's captain who is in the fight in this world: on their feet, and not on the run */
export const captainFights = (world: string | null): EnemyData | undefined =>
  foesIn(world).find((e) => e.leads && stillStands(e) && !e.mob.fleeing);

/** whether a captain of this band is out in the field, on a raid or at their camp */
export const isCaptainOut = (band: string): boolean => useEnemyStore.getState().enemies.some((e) => e.leads === band);

/** The player is struck down where he stands: a captain who is in that fight remembers it, whoever's blow it was. One on a raid
 *  rises for it as the raid is settled, one at their own camp now. */
export function captainSawYouFall({ destination, hideouts, captainReturns }: GameState): void {
  const captain = captainFights(destination);
  if (!captain) return;
  if (captain.raid) { if (raidPlan.captain) raidPlan.captain.deed = 'felled'; return; }
  const band = hideoutOf(hideouts, captain.leads!);
  if (band) captainReturns(band.destination, leaderOf(band).n, 'felled');
}
