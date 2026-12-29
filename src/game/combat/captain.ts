// An outlaw band's captain as a foe: the figure, the arms and the name are the captain's own (data/captains.ts), and the
// strength is their rank's (game/captains.ts), on top of what the player's progress makes of every raider (enemyStore.ts).
import { captainStrength, type Captain } from '../captains';
import { KIND_HP } from '../data/enemies';
import { foesIn, type EnemyData } from './enemyStore';

/** Makes this foe, a 'captain' just spawned, the captain `who` of the band at `band`. */
export function asCaptain(foe: EnemyData, { called, look, arms, rank }: Captain, band: string): EnemyData {
  const { health, blow } = captainStrength(rank), maxHp = Math.round(KIND_HP.captain * foe.scale * health);
  return Object.assign(foe, { who: { name: called, look, arms }, leads: band, maxHp, hp: maxHp, scale: foe.scale * blow });
}

/** whether a band's captain is in the fight at home: on their feet, and not on the run */
export const captainFights = (): boolean => foesIn(null).some((e) => e.leads && e.mob.state !== 'dying' && !e.mob.fleeing);
