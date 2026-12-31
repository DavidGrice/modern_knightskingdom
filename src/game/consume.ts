// Eating and drinking out of the satchel.
import { audio } from '@/lib/audio';
import { gameClock } from './clock';
import { combatState } from './combat';
import { consumeVerb, EDIBLES, ITEMS } from './data/items';
import { worldEnv } from './env';
import { useGameStore } from './store/gameStore';
import type { ItemId } from './types';

/** so long one sees in the dark after a Night-Vision Brew (milliseconds) */
export const NIGHT_VISION = 60_000;

/** What it does for whoever eats or drinks it, and what is said then; null for one to whom it would do nothing now, who keeps it. */
function doneBy(id: ItemId): { does: () => void; says: string } | string | null {
  const vigour = EDIBLES[id];
  if (vigour) {
    if (combatState.hp >= combatState.maxHp) return 'You have all your vigour. Keep it for later.';
    const back = Math.min(vigour, combatState.maxHp - combatState.hp);
    return {
      does: () => { combatState.hp = Math.min(combatState.maxHp, combatState.hp + vigour); },
      says: `You ${consumeVerb(id)} the ${ITEMS[id].name} and ${back < vigour ? 'have all your vigour back' : `get ${vigour} vigour back`}.`,
    };
  }
  if (id === 'potion_stamina') {
    if (combatState.stamina >= combatState.maxStamina) return 'You have all your stamina. Keep it for later.';
    return { does: () => { combatState.stamina = combatState.maxStamina; }, says: 'You have all your stamina back.' };
  }
  if (id === 'potion_nightvision') {
    return { does: () => { worldEnv.nightVisionUntil = gameClock.now() + NIGHT_VISION; }, says: 'For a minute you see well in the dark.' };
  }
  return null;
}

/** Eats or drinks one of them, if there is one and it can be; one that would do nothing now stays in the satchel. */
export function consume(id: ItemId): void {
  const { inventory, addItems, notify } = useGameStore.getState();
  if (!((inventory[id] ?? 0) > 0)) return;
  const done = doneBy(id);
  if (!done) return;
  if (typeof done === 'string') { notify(done); return; }
  addItems({ [id]: -1 });
  done.does();
  audio.play('villager', 0.4);
  notify(done.says);
}
