// What there is to do in the Hollow Wood besides the contest: to cut wood that bows are made of, from three old yews.
import type { GameState } from '../../store/gameStore';
import type { Deed } from '../deeds';
import { isThere } from '../finds';
import { PLATE, STUD } from '../helpers';
import { YEWS } from './plan';

/** so many days a yew takes until there is a branch on it again that is good for a bow */
export const GROWS = 3;
const keyOf = (nth: number): string => `yew ${nth}`;

export function inTheWood({ places, dayCount }: GameState): Deed[] {
  return YEWS.map(({ x, z, up }, i): Deed => {
    const key = keyOf(i), there = isThere(key, GROWS, places, dayCount);
    return {
      id: key, x: x * STUD, y: up * PLATE + 1.4, z: z * STUD, range: 5, isShut: !there, takes: 2.6,
      label: there ? 'Cut a branch for a bow from the old yew' : 'The old yew has no good branch today', does: (st) => st.takeFind(key, { wood: 4, plank: 1 }, 'From the old yew you cut'),
    };
  });
}
