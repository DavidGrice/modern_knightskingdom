// What there is to do on the Amber Coast besides the race: to pick up what the sea has left, and to look into the wreck.
import type { GameState } from '../../store/gameStore';
import type { Deed } from '../deeds';
import { heldBy, isThere, type Goods } from '../finds';
import { PLATE, STUD } from '../helpers';
import { wildY } from '../land';
import { TIDE, WRECK } from './plan';
import { amberKey, amberLeft, WRECK_AGAIN } from './tide';

const WASHED_UP: readonly Goods[] = [{ amber: 1 }, { amber: 1 }, { amber: 2 }];
/** what the sea has not got at yet */
const ABOARD: readonly Goods[] = [{ gold: 35, leather: 2 }, { silver_bar: 1, gold: 20 }, { dye_madder: 1, gold: 15 }, { iron_bar: 3, gold: 15 }, { potion_heal: 2, gold: 20 }];

export function onTheCoast({ places, dayCount }: GameState): Deed[] {
  return [
    ...amberLeft(places, dayCount).map((nth): Deed => {
      const [x, z] = TIDE[nth], key = amberKey(nth);
      return { id: key, x, y: Math.max(-0.5, wildY('amber-coast', x, z)) + 0.2, z, label: 'Pick up the amber', does: (st) => st.takeFind(key, heldBy(key, places, WASHED_UP), 'The sea has left you') };
    }),
    ...(isThere('wreck', WRECK_AGAIN, places, dayCount) ? [{
      id: 'wreck', x: (WRECK.x + 13) * STUD, y: WRECK.up * PLATE + 0.8, z: WRECK.z * STUD, range: 3.2, label: 'Search the hold of the wreck', takes: 2.4,
      does: (st: GameState) => st.takeFind('wreck', heldBy('wreck', places, ABOARD), 'Between the ribs of the ship you find'),
    }] : []),
  ];
}
