// What the large button does (One button): what fits what is before the player. A foe in reach is struck; what is worked on is
// worked on; else it does what the prompt says; and with nothing there it strikes the air.
//
// What can be done all the while (get off the horse, go home) is not for it: a blow into the air would send somebody home. That
// is done by pressing the words themselves (hud/Prompt.tsx).
import { activeRanged, CLICK_HELD_TARGET_KINDS, ownsMeleeSlot, weaponInHand } from '@/game/combat';
import { crewState } from '@/game/crew';
import { ITEMS } from '@/game/data/items';
import { found } from '@/game/interaction/found';
import type { InteractKind } from '@/game/interaction/types';
import type { GameState } from '@/game/store/gameStore';
import { joustNow } from '@/game/tilt/now';
import type { MarkName } from '@/lib/marks';
import { foeMeant } from './foes';

export interface MainDoes { act: 'attack' | 'interact'; mark: MarkName; words: string }

const MARKS: Partial<Record<InteractKind, MarkName>> = {
  tree: 'axe', rock: 'pick', fishing: 'rod', herb: 'herb', dig: 'pail', construct: 'hammer', keep_work: 'hammer', keep_socket: 'keep', repair: 'hammer', set_part: 'hammer', workshop: 'hammer',
  npc: 'people', villager: 'people', wayfarer: 'people', prisoner: 'people', talk_companion: 'people', horse: 'horse', gate: 'gate', campaign_gate: 'gate', interior_enter: 'gate',
  travel_board: 'map', merchant: 'coin', draw_water: 'pail', water_plot: 'pail', plant_plot: 'wheat', plot: 'wheat', torch: 'flame', detonate: 'flame', bed: 'moon', chest: 'key', buy_ground: 'scroll',
  climb: 'arrow', climb_down: 'arrow',
};

export function mainDoes(st: Pick<GameState, 'destination' | 'inventory'>): MainDoes {
  // (the sword's place is never empty: without one it is the bare fists)
  const slot = weaponInHand(), fists = slot === 'sword' && !ownsMeleeSlot(slot, st.inventory);
  const strike: MainDoes = { act: 'attack', mark: fists ? 'hand' : ITEMS[slot].mark, words: activeRanged() ? 'Shoot' : 'Strike' };
  if (crewState.engineId || joustNow() || foeMeant(st.destination ?? null)) return strike;
  const { target } = found;
  if (!target || target.aside || !target.actionable) return strike;
  return { act: CLICK_HELD_TARGET_KINDS.has(target.kind) ? 'attack' : 'interact', mark: MARKS[target.kind] ?? 'hand', words: target.label };
}
