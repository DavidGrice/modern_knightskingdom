// The ferryman, who is at the end that his ferry lies at: the one the player is on. (He has come over with them.)
import { useGameStore } from '../../store/gameStore';
import { FARE, fareTo, sail, type Port } from '../../travel/ferry';
import { hail } from '../now';
import type { Pages } from '../talk';
import type { Choice } from '../types';

const later: Choice = { words: 'Not today.', mark: 'hand' };
export const ferryman = (to: Port) => (): Pages => {
  const isOut = to === 'ember-isle', fare = fareTo(to), wasThere = useGameStore.getState().visitedWorlds.includes('ember-isle');
  const go: Choice = { words: fare ? `Take me over, for ${fare} gold.` : 'I have nothing left. Will you take me home?', mark: 'waves', does: () => sail(to) ?? undefined };
  const what: Choice = { words: 'What is it like over there?', mark: 'flame', does: () => 'what' };
  return {
    hail: () => ({
      words: isOut ? `${hail()}. I sail to the Ember Isle, and I sail back, and I have not lost anybody on the water yet. ${wasThere ? 'You know what you are doing, I suppose.' : 'What they do once they are ashore is their own business.'}`
        : `You are still in one piece! Good. I sail back whenever you like. The sooner the better, if you ask the planks.${fare ? '' : ' And if you have nothing left, I take you for nothing. Nobody should have to stay here.'}`,
      choices: [go, ...(isOut ? [what] : []), later],
    }),
    what: () => ({ words: 'Warm underfoot. Do not step into anything that glows. There is a dragon on the far side, asleep most of the time. It has good ears, so walk, do not run, and stand still when it stirs.', choices: [go, later] }),
    poor: () => ({ words: `It is ${FARE} gold. The sails want mending, and so does the ferryman.`, choices: [later] }),
    cart: () => ({ words: 'Not with that cart. She is a small ship, and she knows it.', choices: [later] }),
  };
};
