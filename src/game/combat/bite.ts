'use client';
// What a blow or a shot of the player's own does to a foe beyond the harm in it, by what the weapon is made of, set with and
// quenched in (crafting/numbers.ts): how much of it a shield keeps off, fire, frost and venom, lightning that leaps on to the next
// of them, and the health it gives back.
import { gameClock } from '../clock';
import { LEAPS, VENOM_FOR, WOUNDED } from '../crafting/elements';
import { BURNS_FOR, SLOWS_FOR } from '../crafting/jewels';
import type { Numbers } from '../crafting/numbers';
import { breakPoint } from '../data/enemies';
import { feetOf } from '../hitbox';
import { inSight } from '../nav/lineOfSight';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import { foesIn, type EnemyData } from './enemyStore';
import { resolveEnemyKill } from './kill';
import { stillStands } from './knockdown';
import { SHIELD_REDUCTION, isFrontalHit } from './shield';
import { combatState } from './state';
import { wayOf } from './ways';

/** what a weapon takes along to where it lands */
export type Bite = Pick<Numbers, 'undead' | 'pierce' | 'burn' | 'slow' | 'leap' | 'venom' | 'grim'>;

/** Where harm that is not a blow stops. (Cedric gets away from every fight but his last one, where he breaks off.) */
const leastOf = (e: EnemyData): number => (e.kind === 'cedric' ? breakPoint(e) : -Infinity);
/** does him so much of such harm, and gives back how much of it that was */
function hurt(e: EnemyData, harm: number): number {
  const done = Math.max(0, Math.min(harm, e.hp - leastOf(e)));
  e.hp -= done;
  return done;
}

/** Lightning that is in somebody and has still to leap on: how much harm it does, and where he stood as he was struck. */
export interface Leap { struck: EnemyData; from: ReturnType<typeof feetOf>; harm: number; by: 'melee' | 'ranged' }

/** It leaps to whoever is nearest, up or down as well, with nothing solid in between. No shield keeps it off. */
export function leapOn({ struck, from, harm, by }: Leap): void {
  let next: EnemyData | null = null, near = LEAPS;
  for (const e of foesIn(struck.world)) {
    if (e === struck || e.kind === 'storm' || !stillStands(e)) continue;
    const at = feetOf(e.mob), far = Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z);
    if (far <= near && inSight(from, at, struck.world)) [next, near] = [e, far];
  }
  if (!next) return;
  hurt(next, harm);
  next.leapt = { at: gameClock.now(), from };
  if (next.hp <= 0) resolveEnemyKill(next, { by });
}

/** `harm` done to `e`, by hand or from afar, with a weapon that does so much besides (null: bare fists). Whether that was the
 *  end of him is for the caller to see. Only then, and once all have been struck whom one swing strikes, does what this gives
 *  back leap on (`leapOn`): whoever is struck himself is struck first. */
export function bite(e: EnemyData, harm: number, weapon: Bite | null, by: 'melee' | 'ranged'): Leap | null {
  const { x, z, yaw } = e.mob;
  // the Spear on a shield (mosaic/gifts.ts): more for the first one, at a foe who is still whole
  let dealt = e.hp >= e.maxHp ? harm * useGameStore.getState().gifts.firstBlowTimes : harm;
  if (weapon && e.kind === 'skeleton') dealt *= weapon.undead;
  if (weapon && e.hp < e.maxHp * WOUNDED) dealt *= 1 + weapon.grim;
  // a shield held before him blocks a shaft as it does a blade
  if (wayOf(e) === 'shield' && isFrontalHit(yaw, x, z, playerState.x, playerState.z)) {
    dealt *= SHIELD_REDUCTION + (1 - SHIELD_REDUCTION) * (weapon?.pierce ?? 0);
  }
  e.hp -= dealt;
  // (Storm's duel is to first blood: there is no more to it)
  if (!weapon || e.kind === 'storm') return null;
  if (weapon.burn) e.afire = { harm: (e.afire?.harm ?? 0) + dealt * weapon.burn, left: BURNS_FOR, by };
  if (weapon.slow) e.chilled = { by: Math.max(weapon.slow, e.chilled?.by ?? 0), left: SLOWS_FOR };
  // (there is no poisoning the dead)
  if (weapon.venom && e.kind !== 'skeleton') e.envenomed = { harm: Math.max(dealt * weapon.venom, e.envenomed?.harm ?? 0), left: VENOM_FOR, by };
  return weapon.leap ? { struck: e, from: feetOf(e.mob), harm: dealt * weapon.leap, by } : null;
}

/** the health a blow that lands gives back, however many it lands on */
export function refresh({ heal }: Pick<Numbers, 'heal'>): void {
  combatState.hp = Math.min(combatState.maxHp, combatState.hp + heal);
}

/** What fire, venom and frost do to `e` in `dt` seconds. The answer is how fast he goes about things meanwhile, 1 being as ever:
 *  somebody with frost in his limbs walks, aims and strikes the slower, and whom the fire or the venom has felled does nothing more. */
export function smart(e: EnemyData, dt: number): number {
  const { chilled } = e;
  for (const what of ['afire', 'envenomed'] as const) {
    const at = e[what];
    if (!at) continue;
    const done = hurt(e, at.harm * Math.min(1, dt / at.left));
    e.burnt = (e.burnt ?? 0) + done;
    at.harm -= done;
    at.left -= dt;
    if (at.left <= 0 || e.hp <= leastOf(e)) e[what] = undefined;
    if (e.hp <= 0) {
      resolveEnemyKill(e, { by: at.by });
      return 0;
    }
  }
  if (!chilled) return 1;
  chilled.left -= dt;
  if (chilled.left > 0) return 1 - chilled.by;
  e.chilled = undefined;
  return 1;
}
