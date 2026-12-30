// The jewels that lie loose in the Jewel Deeps (deeps/loose.ts), for whoever stands before one: dug out as a boulder is mined,
// with a pickaxe.
import { OF_STONE } from '@/game/crafting/jewels';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { looseToday } from '@/game/deeps/loose';
import { isBeneath } from '@/game/ground';
import type { GameState } from '@/game/store/gameStore';
import { aName } from '@/lib/words';
import type { Target } from './types';

const HERE = 'jewel-deeps';
/** seconds it takes, and so many times as long with a pickaxe that is worn out */
const DIGGING = 2.6, BLUNT = 1.4;

/** all of them that can be dug for where the player is, each at the height it is looked at */
export function looseJewels(st: Pick<GameState, 'destination' | 'places' | 'dayCount' | 'inventory' | 'durability'>): { x: number; y: number; z: number; t: Target }[] {
  // (from the hill nobody reaches down into the mine)
  if (st.destination !== HERE || !isBeneath()) return [];
  const { origin } = WORLD_DESTINATION_BY_ID[HERE], canDig = (st.inventory.pickaxe ?? 0) > 0;
  const duration = DIGGING * ((st.durability.pickaxe ?? 100) <= 0 ? BLUNT : 1);
  return looseToday(st.places, st.dayCount).map(({ stone, x, y, z }) => ({
    x: origin.x + x, y: y + 0.4, z: origin.z + z,
    t: { id: stone, kind: 'dig', duration, actionable: canDig, label: canDig ? `Dig out ${aName(OF_STONE[stone].name.toLowerCase())}` : 'You need a pickaxe' },
  }));
}
