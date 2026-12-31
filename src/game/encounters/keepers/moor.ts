// Who is to be found on the Barrow Moor: the last brother of the abbey, at all hours, and by day a woman who gathers herbs by the pools.
import { saying } from '../../data/villageTalk';
import { DUNGEON_UNLOCK_QUEST } from '../../dungeon';
import { CRYPT_QUEST } from '../../data/crypt';
import { worldEnv } from '../../env';
import { EAST, NORTH, SOUTH, WEST } from '../../facing';
import { useGameStore } from '../../store/gameStore';
import { PLATE } from '../../wilds/helpers';
import { hail } from '../now';
import { lookOf } from '../people';
import type { Pages } from '../talk';
import type { Choice } from '../types';
import type { Keeper } from './types';

const byDay = (): boolean => worldEnv.night < 0.5;
const leave: Choice = { words: 'I will be careful.', mark: 'hand' };

function brother(): Pages {
  const isOpen = useGameStore.getState().completedQuests.includes(DUNGEON_UNLOCK_QUEST);
  const door: Choice = { words: 'What is behind that door?', mark: 'key', does: () => 'door' }, lights: Choice = { words: 'What are those lights?', mark: 'moon', does: () => 'lights' };
  const dead: Choice = { words: 'Is it quiet here by night?', mark: 'skull', does: () => 'dead' };
  return {
    hail: () => ({
      words: `${hail()}. There were forty of us here once, and a roof. I am the last one, and I still ring for supper. It is a small bell now.`,
      choices: [door, lights, dead, leave],
    }),
    door: () => ({
      words: `The Crypt. It was there long before the abbey, and nobody has ever found the bottom of it. We built here to keep the door shut. ${
        isOpen ? 'For you it opens, I see. Then take a light with you, and somebody who can count.' : `It opens for nobody who has not earned it. "${CRYPT_QUEST}," they call that.`}`,
      choices: [lights, dead, leave],
    }),
    lights: () => ({
      words: 'They come out after dark and go on ahead of whoever follows them. Some of them know where somebody lies who was buried with more than a blanket. Others only know where the water is deep. If one waits for you over a pool, let it wait.',
      choices: [door, dead, leave],
    }),
    dead: () => ({
      words: 'Not very. Some of the brothers get up again after dusk. They were always early risers. By morning they lie down where they stood, and I tidy up.',
      choices: [door, lights, leave],
    }),
  };
}

export const ON_THE_MOOR: readonly Keeper[] = [
  { name: 'Brother Anselm', what: 'the last of the abbey', look: lookOf('Brother Anselm', 'pilgrim', false), at: [{ x: 112, z: -61, yaw: EAST, high: PLATE }], calls: 'A visitor! Mind the hole where the roof was.', pages: brother },
  {
    name: 'Old Wenna', what: 'gathers herbs', look: lookOf('Old Wenna', 'plain', true), when: byDay, habit: { clip: 'anim_r_lookup', lasts: 3, rests: [3, 9] },
    at: [{ x: -136, z: -28, yaw: WEST, stays: 16 }, { x: -118, z: -18, yaw: NORTH, stays: 12 }, { x: -124, z: 2, yaw: SOUTH, stays: 14 }],
    says: [
      saying('The best herbs grow where nobody likes to stand. That is why they are the best.', 'And why you are here.', 'I like to stand here. The frogs and I have an agreement.', 'herb'),
      saying('Do not step on the green parts. The black parts are only water. The green parts are water that is pretending.', 'How do you tell them apart?', 'I have lost four shoes finding out.', 'boot'),
      saying('They say that the ring of stones out there used to be people who danced on a Sunday.', 'Do you believe that?', 'No. Nobody here ever danced on any day.', 'stone'),
    ],
  },
];
