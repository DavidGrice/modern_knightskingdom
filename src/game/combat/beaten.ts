'use client';
// Whoever the player beats, once there is a jail to put them in. The blow that would be the end of a raider leaves them lying on
// the ground: the player binds them there (prisoners/bind.ts), or strikes again to end it, or they get up after a while and run.
// They lie as anybody lies who is knocked flat (knockdown.ts), only longer, and nobody else touches them meanwhile.
import { playerState } from '../playerState';
import { unregisterHorse } from '../hitbox';
import { BINDABLE, jailsOf, ledOne, takesOneMore } from '../prisoners/rules';
import type { GameState } from '../store/gameStore';
import { useEnemyStore, type EnemyData } from './enemyStore';
import type { KillCause } from './kill';
import { KNOCK_FALL_S, isBeaten, knockDown } from './knockdown';
import { bolts } from './riderless';

/** so many seconds they lie there */
export const BEATEN_FOR = 6;
/** ...in the first of which nothing harms them: the next blow of a chain is on its way as they fall */
const SPARED_FOR = 0.6;

/** whose hand it was: the player's own, by blade or shot, or his engine's or a charge of his */
const BY_HAND: ReadonlySet<KillCause['by']> = new Set(['melee', 'ranged']), HIS: ReadonlySet<KillCause['by']> = new Set([...BY_HAND, 'cannonball', 'charge']);

/** Whether this blow of the player's leaves `e` beaten and no worse. Only a raider at home, or a prisoner who has broken out, with
 *  a jail for them: a captain always, and the others while there is one that takes one more. One at a time, so that a fight does
 *  not come to a stop. */
function givesUp({ kind, raid, world, who, leads, escaped, mob }: EnemyData, by: KillCause['by'], st: GameState): boolean {
  if (!BY_HAND.has(by) || !raid || (world ?? null) !== null || !BINDABLE.has(kind) || (who && !leads && !escaped)) return false;
  if (mob.elevated || mob.state === 'climbing' || ledOne(st.prisoners) || useEnemyStore.getState().enemies.some(isBeaten)) return false;
  const jails = jailsOf(st.buildings);
  return jails.length > 0 && (!!leads || jails.some((jail) => takesOneMore(jail, st.prisoners)));
}

function spare(e: EnemyData): void {
  e.hp = 1;
  e.afire = e.envenomed = undefined;
}

/** Whether `e`, whose health is at its end, is not at an end for all that: beaten by this blow, or beaten before and spared. */
export function livesOn(e: EnemyData, by: KillCause['by'], st: GameState): boolean {
  if (by === 'captured') return false;
  const lies = e.mob.knock?.lies;
  if (lies !== undefined) {
    if (HIS.has(by) && lies < BEATEN_FOR + st.gifts.liePlus - SPARED_FOR) return false;
    spare(e);
    return true;
  }
  if (!givesUp(e, by, st)) return false;
  spare(e);
  if (e.mountAsset) {
    bolts(e.mountAsset, e.mob);
    unregisterHorse(String(e.id));
    e.mountAsset = undefined;
  }
  // (down again, if they were just getting up)
  e.mob.knockGuardT = 0;
  if ((e.mob.knock?.t ?? KNOCK_FALL_S) >= KNOCK_FALL_S) {
    e.mob.knock = undefined;
    knockDown(e, playerState.x, playerState.z);
  }
  e.mob.knock!.lies = BEATEN_FOR + st.gifts.liePlus;
  return true;
}
