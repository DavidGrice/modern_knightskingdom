// Who is to be found in the Hollow Wood: the master of the archers' contest by his round floor, a falconer, and those who live up in the
// trees.
import { playerState } from '../../playerState';
import { saying } from '../../data/villageTalk';
import { worldEnv } from '../../env';
import { EAST, NORTH, SOUTH, WEST } from '../../facing';
import { useGameStore } from '../../store/gameStore';
import { beginContest, contest, hasPrizeToday } from '../../wilds/contest';
import { PLATE } from '../../wilds/helpers';
import { ARCHERS, QUIVER } from '../../wilds/wood/contest';
import { DECK, HOLLOW } from '../../wilds/wood/plan';
import { hail } from '../now';
import { lookOf } from '../people';
import type { Pages } from '../talk';
import type { Choice } from '../types';
import type { Keeper } from './types';

const byDay = (): boolean => worldEnv.night < 0.6;
/** up on the platforms */
const UP = (DECK + 1 - HOLLOW.up) * PLATE;
const later: Choice = { words: 'Another time.', mark: 'hand' };

function master(): Pages {
  const { inventory, places, addItems } = useGameStore.getState(), shoots = (inventory.longbow ?? 0) + (inventory.crossbow ?? 0) > 0;
  const begin: Choice = {
    words: 'I will shoot.', mark: 'longbow',
    does: () => {
      if (playerState.riding) return 'riding';
      const lacks = QUIVER - Math.max(inventory.arrow ?? 0, inventory.longbow ? 0 : inventory.bolt ?? 0);
      if (lacks > 0 && !hasPrizeToday('archers')) addItems({ [inventory.longbow ? 'arrow' : 'bolt']: lacks }, 'grant');
      beginContest(ARCHERS);
      return undefined;
    },
  };
  const rules: Choice = { words: 'How does it go?', mark: 'book', does: () => 'rules' };
  return {
    hail: () => (contest.on
      ? { words: 'You are at it already! Look up, not at me.', choices: [later] }
      : {
        words: `${hail()}. ${places.won.includes('archers') ? 'The best shot in the wood is back. Care to show them again?' : 'Everybody in the realm who can draw a bow has stood on that floor once. Have you?'}${shoots ? '' : ' But you have no bow with you, and no crossbow. Come back with one.'}`,
        choices: [...(shoots ? [begin] : []), rules, later],
      }),
    rules: () => ({
      words: `Stand on the round floor. Ten marks come up among the trees, one after the other, and you have ${ARCHERS.seconds} seconds for all of them. If you are short of arrows I lend you some, and I never ask for them back. The first time you win there is a purse in it, and a smaller one once a day.`,
      choices: [...(shoots ? [begin] : []), later],
    }),
    riding: () => ({ words: 'Not from up there. This is for people with both feet on the floor.', choices: [later] }),
  };
}

function falconer(): Pages {
  const { falconTamed, inventory, addItems, tameFalcon } = useGameStore.getState(), hasFish = (inventory.fish ?? 0) > 0;
  const why: Choice = { words: 'What do they see from up there?', mark: 'eye', does: () => 'see' };
  const give: Choice = { words: 'Here is a fish for her.', mark: 'fish', does: () => { addItems({ fish: -1 }); tameFalcon(); return 'yours'; } };
  return {
    hail: () => ({
      words: falconTamed ? `${hail()}. I saw yours up there before I saw you. She looks well. You feed her, then.`
        : `${hail()}. Quiet, please, she is thinking. This one has never settled with me. She would go with somebody who travels, if that somebody had a fish.${hasFish ? ' I smell that you do.' : ' Raw, if you please.'}`,
      choices: [...(!falconTamed && hasFish ? [give] : []), why, later],
    }),
    see: () => ({ words: 'Everything that moves, and most of what lies still. A tree worth felling, a camp that would rather not be found. They tell you, too. You only have to learn to look up.', choices: [...(!falconTamed && hasFish ? [give] : []), later] }),
    yours: () => ({ words: 'There. She has made up her mind. Do not call her, she will come when she has something to say. I will miss her. No, I will not. I have six.', choices: [{ words: 'I will look after her.', mark: 'hand' }] }),
  };
}

export const IN_THE_WOOD: readonly Keeper[] = [
  { name: 'Master Fulk', what: "holds the archers' contest", look: lookOf('Master Fulk', 'bright', false), at: [{ x: 86, z: -105, yaw: SOUTH }], calls: 'You there! Can you shoot, or do you only look as if you could?', pages: master, when: byDay },
  { name: 'Dame Isolde', what: 'a falconer', look: lookOf('Dame Isolde', 'plain', true), at: [{ x: 133, z: -108, yaw: WEST }], habit: { clip: 'anim_r_lookup', lasts: 3, rests: [4, 10] }, pages: falconer },
  {
    name: 'Bramble', what: 'lives up in the trees', look: lookOf('Bramble', 'plain', false), at: [{ x: 63, z: -77, yaw: EAST, high: UP }],
    says: [
      saying('My grandmother was born on this platform, and she went down to the ground twice. She said that it was overrated.', 'What about the winter?', 'You wear more. And you stop looking down when there is ice on the planks.', 'plank'),
      saying('When the wind blows, all six trees lean the same way, and the whole village leans with them. The soup too.', 'Has a tree ever fallen?', 'One. It is the bench in front of your fire now.', 'wood'),
      saying('There are three old yews out in the wood. Best wood for a bow that there is. But leave them time to grow it again.', 'Where do I look?', 'Behind the hollow, one to the west, one to the south, one to the north. They look like bushes that have seen things.', 'longbow'),
    ],
  },
  {
    name: 'Little Wren', what: 'keeps watch', look: lookOf('Little Wren', 'plain', true), at: [{ x: 116, z: -135, yaw: SOUTH, high: UP }], habit: { clip: 'anim_r_lookup', lasts: 2.5, rests: [3, 8] },
    says: [
      saying('I keep watch. If the dragon comes I shout, and if supper comes I shout louder.', 'Has the dragon ever come?', 'No. So I am very good at it.', 'eye'),
      saying('From up here you can see who is going to win the contest before Master Fulk can. It is all in how they stand.', 'How should one stand?', 'Still.', 'crown'),
    ],
  },
  {
    name: 'Goodwife Sorrel', what: 'gathers under the trees', look: lookOf('Goodwife Sorrel', 'plain', true), when: byDay,
    at: [{ x: 40, z: -165, yaw: NORTH, stays: 14 }, { x: 78, z: -170, yaw: EAST, stays: 12 }, { x: 30, z: -130, yaw: WEST, stays: 16 }],
    says: [saying('Mushrooms, mostly. The red ones with white spots are for looking at.', 'And the brown ones?', 'For the soup. Or for looking at. It depends on how sure I am.', 'basket')],
  },
];
