// Whom somebody who plays with their fingers fights: a thumb on a pane of glass does not aim as a mouse does, so the game picks
// the foe that is meant, and turns the player to him (guide.ts).
import { activeMelee, activeRanged, foesIn, type EnemyData } from '@/game/combat';
import { stillStands } from '@/game/combat/knockdown';
import { numbersInHand } from '@/game/combat/readied';
import { MELEE } from '@/game/data/melee';
import { standingY } from '@/game/hitbox';
import { hasLineOfSight } from '@/game/navgrid';
import { playerState } from '@/game/playerState';
import { eyeHeight } from '@/game/riding';
import { wrapAngle } from '@/lib/math';

/** how high a foe's chest is over his feet */
export const CHEST = 1.15;
/** a foe a step out of a blade's reach is meant as well: the blow is on its way when he has come */
const A_STEP = 0.7;
/** as wide as this to either side of where they look, a blade is meant for whoever is there, and a shot (radians) */
const ABOUT = 2, AHEAD = 0.35;
/** so far a shot is helped to its mark (metres) */
const SHOT = 45;

/** (Storm is a horse, and nobody's by mistake: only a tap chooses him) */
const isMeant = (e: EnemyData): boolean => e.kind !== 'storm' && stillStands(e);
export const farOf = ({ mob }: EnemyData): number => Math.hypot(mob.x - playerState.x, mob.z - playerState.z);
/** which way somebody looks from the player to a spot */
export const yawTo = (x: number, z: number): number => Math.atan2(playerState.x - x, playerState.z - z);
/** how far a blow with what they hold reaches (metres) */
export const reachOf = (): number => (numbersInHand(activeMelee()) ?? MELEE.sword).reach;

/** no wall and no hill is between the player's eyes and him */
export function inSightOf(e: EnemyData, world: string | null): boolean {
  const { x, y, z } = playerState;
  return hasLineOfSight(x, y + eyeHeight(), z, e.mob.x, standingY(e.mob) + CHEST, e.mob.z, world);
}

/** the nearest of them, within so many metres */
export function nearestFoe(world: string | null, within: number): EnemyData | null {
  let best: EnemyData | null = null, far = within;
  for (const e of foesIn(world)) if (isMeant(e) && farOf(e) <= far) far = farOf(best = e);
  return best;
}

/** Whom a blow or a shot would be for, if it were struck now: with a blade the nearest in reach who is not behind them, with
 *  a bow the one nearest to where they look whom they can see. */
export function foeMeant(world: string | null): EnemyData | null {
  const off = (e: EnemyData) => Math.abs(wrapAngle(yawTo(e.mob.x, e.mob.z) - playerState.yaw));
  if (!activeRanged()) {
    return foesIn(world).filter((e) => isMeant(e) && farOf(e) <= reachOf() + A_STEP && off(e) <= ABOUT).sort((a, b) => farOf(a) - farOf(b))[0] ?? null;
  }
  return foesIn(world).filter((e) => isMeant(e) && farOf(e) <= SHOT && off(e) <= AHEAD).sort((a, b) => off(a) - off(b)).slice(0, 3).find((e) => inSightOf(e, world)) ?? null;
}
