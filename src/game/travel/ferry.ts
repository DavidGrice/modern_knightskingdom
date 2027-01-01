// The ferry between the Lantern Harbor and the Ember Isle. One asks its captain, who is wherever it lies, pays a few coins, it goes dark, and
// the hours of the crossing go by. Whoever has no gold left on the isle is taken back for nothing.
import { audio } from '@/lib/audio';
import { inSentence } from '@/lib/words';
import { cartState } from '../carts';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { useGameStore } from '../store/gameStore';
import { PUT_DOWN } from './ferry.data';
import { beginJourney, journeyNow } from './journey';
import { putDown } from './setOut';

export type Port = keyof typeof PUT_DOWN;
export const FARE = 12;
/** metres a second, with a fair wind */
const PACE = 7;
/** what it costs to go there */
export const fareTo = (to: Port): number => (to === 'lantern-harbor' && (useGameStore.getState().inventory.gold ?? 0) < FARE ? 0 : FARE);

/** Whether it sails, or why it does not */
export function sail(to: Port): 'poor' | 'cart' | null {
  const st = useGameStore.getState(), fare = fareTo(to), from = PUT_DOWN[to === 'ember-isle' ? 'lantern-harbor' : 'ember-isle'], at = PUT_DOWN[to];
  if (journeyNow()) return null;
  if (cartState.pushingId || cartState.hitchedId) return 'cart';
  if ((st.inventory.gold ?? 0) < fare) return 'poor';
  if (fare) st.addItems({ gold: -fare });
  const long = Math.hypot(at.x - from.x, at.z - from.z);
  st.setPanel('none');
  audio.play('horn', 0.6);
  st.notify(`The ferry takes you to ${inSentence(WORLD_DESTINATION_BY_ID[to].name)}.`, false, 'waves');
  beginJourney({ by: 'cart', way: [[from.x, from.z], [at.x, at.z]], goes: long, takes: long / PACE, arrive: () => putDown(at, []) });
  return null;
}
