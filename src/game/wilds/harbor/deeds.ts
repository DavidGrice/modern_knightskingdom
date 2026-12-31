// What there is to do in the Lantern Harbor besides trading: to haul in the nets that hang from the pier.
import type { GameState } from '../../store/gameStore';
import type { Deed } from '../deeds';
import { heldBy, isThere, type Goods } from '../finds';
import { PLATE } from '../helpers';
import { NETS, TOWN } from './plan';

const CAUGHT: readonly Goods[] = [{ fish: 3 }, { fish: 4 }, { fish: 4 }, { fish: 6 }, { fish: 2, gold: 6 }];

export const inTheHarbor = ({ places, dayCount }: GameState): Deed[] => NETS.flatMap(({ x, z }, i): Deed[] => {
  const key = `net ${i}`;
  return isThere(key, 1, places, dayCount) ? [{ id: key, x, y: (TOWN.up + 1) * PLATE + 0.3, z, label: 'Haul in the net', takes: 2.2, does: (st) => st.takeFind(key, heldBy(key, places, CAUGHT), 'In the net there are') }] : [];
});
