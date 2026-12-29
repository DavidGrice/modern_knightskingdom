'use client';
// What a blow or a shot of the player's own does to a foe beyond the harm in it, by what the weapon is made of and set with
// (crafting/numbers.ts): how much of it a shield keeps off, fire and frost, and the health it gives back.
import { BURNS_FOR, SLOWS_FOR } from '../crafting/jewels';
import type { Numbers } from '../crafting/numbers';
import { breakPoint } from '../data/enemies';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import type { EnemyData } from './enemyStore';
import { resolveEnemyKill } from './kill';
import { SHIELD_REDUCTION, isFrontalHit } from './shield';
import { combatState } from './state';
import { wayOf } from './ways';

/** what a weapon takes along to where it lands */
export type Bite = Pick<Numbers, 'undead' | 'pierce' | 'burn' | 'slow'>;

/** `harm` done to `e`, by hand or from afar, with a weapon that does so much besides (null: bare fists). Whether that was the
 *  end of him is for the caller to see. */
export function bite(e: EnemyData, harm: number, weapon: Bite | null, by: 'melee' | 'ranged'): void {
  const { x, z, yaw } = e.mob;
  // the Spear on a shield (mosaic/gifts.ts): more for the first one, at a foe who is still whole
  let dealt = e.hp >= e.maxHp ? harm * useGameStore.getState().gifts.firstBlowTimes : harm;
  if (weapon && e.kind === 'skeleton') dealt *= weapon.undead;
  // a shield held before him blocks a shaft as it does a blade
  if (wayOf(e) === 'shield' && isFrontalHit(yaw, x, z, playerState.x, playerState.z)) {
    dealt *= SHIELD_REDUCTION + (1 - SHIELD_REDUCTION) * (weapon?.pierce ?? 0);
  }
  e.hp -= dealt;
  // (Storm's duel is to first blood: there is no more to it)
  if (!weapon || e.kind === 'storm') return;
  if (weapon.burn) e.afire = { harm: (e.afire?.harm ?? 0) + dealt * weapon.burn, left: BURNS_FOR, by };
  if (weapon.slow) e.chilled = { by: Math.max(weapon.slow, e.chilled?.by ?? 0), left: SLOWS_FOR };
}

/** the health a blow that lands gives back, however many it lands on */
export function refresh({ heal }: Pick<Numbers, 'heal'>): void {
  combatState.hp = Math.min(combatState.maxHp, combatState.hp + heal);
}

/** What fire and frost do to `e` in `dt` seconds. The answer is how fast he goes about things meanwhile, 1 being as ever:
 *  somebody with frost in his limbs walks, aims and strikes the slower, and whom the fire has felled does nothing more. */
export function smart(e: EnemyData, dt: number): number {
  const { afire, chilled } = e;
  if (afire) {
    // (Cedric gets away from every fight but his last one, so it goes out where he breaks off)
    const least = e.kind === 'cedric' ? breakPoint(e) : -Infinity;
    const burnt = Math.max(0, Math.min(afire.harm * Math.min(1, dt / afire.left), e.hp - least));
    e.hp -= burnt;
    e.burnt = (e.burnt ?? 0) + burnt;
    afire.harm -= burnt;
    afire.left -= dt;
    if (afire.left <= 0 || e.hp <= least) e.afire = undefined;
    if (e.hp <= 0) {
      resolveEnemyKill(e, { by: afire.by });
      return 0;
    }
  }
  if (!chilled) return 1;
  chilled.left -= dt;
  if (chilled.left > 0) return 1 - chilled.by;
  e.chilled = undefined;
  return 1;
}
