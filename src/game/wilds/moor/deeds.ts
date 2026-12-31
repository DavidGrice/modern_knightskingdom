// What there is to do on the Barrow Moor: to go down into the Crypt by its own door, and to dig where a light has led one.
import { DUNGEON_UNLOCK_QUEST } from '../../dungeon';
import { CRYPT_QUEST } from '../../data/crypt';
import type { GameState } from '../../store/gameStore';
import type { Deed } from '../deeds';
import { heldBy, type Goods } from '../finds';
import { PLATE, STUD } from '../helpers';
import { wildY } from '../land';
import { keyOf, lights } from './lights';
import { DOOR } from './plan';

/** what was laid into the ground with somebody, and nobody has asked for since */
const BURIED: readonly Goods[] = [{ gold: 45 }, { gold: 20, ruby_flawed: 1 }, { silver_bar: 2 }, { gold: 25, emerald_flawed: 1 }, { black_bar: 1, gold: 15 }, { diamond_flawed: 1 }];

export function onTheMoor({ completedQuests, places }: GameState): Deed[] {
  const isOpen = completedQuests.includes(DUNGEON_UNLOCK_QUEST);
  return [
    {
      id: 'crypt', x: (DOOR.x + 3) * STUD, y: 22 * PLATE + 1.2, z: DOOR.z * STUD, range: 3.2, isShut: !isOpen,
      label: isOpen ? 'Go down into the Crypt' : `The door does not move. Finish the quest "${CRYPT_QUEST}" first`, does: (st) => st.enterDungeon(true),
    },
    ...lights.filter(({ isThere, glow, lead }) => isThere && lead.isTrue && glow > 0).map(({ lead, x, z }): Deed => {
      const key = keyOf(lead.id);
      return { id: key, x, y: wildY('barrow-moor', x, z) + 0.3, z, range: 3.6, label: 'Dig where the light stands still', takes: 2.4, does: (st) => st.takeFind(key, heldBy(key, places, BURIED), 'In an old grave you find') };
    }),
  ];
}
