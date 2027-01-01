// What there is to do in the First Builders' Field: its three stone tables.
import { PLATE, STUD } from '../helpers';
import type { Deed } from '../deeds';
import type { GameState } from '../../store/gameStore';
import { atTable } from './now';
import { TABLE_HIGH, TABLES } from './plan';
import { RIDDLES } from './riddles';

/** how far from the middle of a table one can still bend over it (metres) */
const REACH = 3.6;

/** (one that is solved is left as it is) */
export const inTheField = ({ places }: GameState): Deed[] => RIDDLES.filter(({ id }) => !places.riddles.includes(id)).map(({ id, name }): Deed => {
  const { x, z, up } = TABLES[id];
  return { id, x: x * STUD, y: (up + TABLE_HIGH) * PLATE, z: z * STUD, range: REACH, label: `Look at the riddle of ${name}`.replace('of The', 'of the'), does: (st) => { atTable.id = id; st.setPanel('riddle'); } };
});
