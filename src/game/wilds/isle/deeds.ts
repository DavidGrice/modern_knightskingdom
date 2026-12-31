// What there is to do on the Ember Isle: to take something out of the dragon's bed.
import type { GameState } from '../../store/gameStore';
import type { Deed } from '../deeds';
import { heldBy, isThere, type Goods } from '../finds';
import { PLATE } from '../helpers';
import { dragon, GOLD_SLIDES, rouse } from './dragon';
import { BED, HOARD } from './plan';

/** so many days it takes the dragon to carry as much together again */
export const HOARDS_AGAIN = 8;
const TREASURE: readonly Goods[] = [{ gold: 140, ruby_clear: 1 }, { gold: 120, star_bar: 1 }, { gold: 110, diamond_clear: 1 }, { gold: 180 }, { gold: 120, sapphire_clear: 1, emerald_flawed: 1 }];

export function onTheIsle({ places, dayCount }: GameState): Deed[] {
  if (!isThere('hoard', HOARDS_AGAIN, places, dayCount)) return [];
  return [{
    id: 'hoard', x: HOARD.x, y: BED.up * PLATE + 0.7, z: HOARD.z, range: 4.2, isShut: dragon.isAwake, takes: 2.6, label: dragon.isAwake ? 'Not while the dragon is awake' : "Take from the dragon's bed, very quietly",
    does: (st) => { st.takeFind('hoard', heldBy('hoard', places, TREASURE), "Out of the dragon's bed you take"); rouse(GOLD_SLIDES); },
  }];
}
