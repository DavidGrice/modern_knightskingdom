// Who is to be found on the Amber Coast: the woman who gathers the amber and buys what others find, whoever holds the races, and a child who
// builds castles of sand.
import { goodName } from '../../data/items';
import { SELL_PRICES } from '../../data/trade';
import { saying } from '../../data/villageTalk';
import { worldEnv } from '../../env';
import { EAST, NORTH, SOUTH, WEST } from '../../facing';
import { playerState } from '../../playerState';
import { useGameStore } from '../../store/gameStore';
import { strand } from '../../wilds/coast/contest';
import { PIECES } from '../../wilds/coast/tide';
import { beginContest, contest } from '../../wilds/contest';
import { audio } from '@/lib/audio';
import { hail } from '../now';
import { lookOf } from '../people';
import type { Pages } from '../talk';
import type { Choice } from '../types';
import type { Keeper } from './types';

const byDay = (): boolean => worldEnv.night < 0.6;
const later: Choice = { words: 'Another time.', mark: 'hand' };
/** what Marit gives for a piece: more than the merchant, who has to come and get it */
export const MARIT_GIVES = SELL_PRICES.amber! + 5;

function gatherer(): Pages {
  const { inventory, addItems } = useGameStore.getState(), has = inventory.amber ?? 0;
  const sell: Choice = {
    words: `Here ${has === 1 ? 'is a piece' : `are ${has} pieces`}, for ${has * MARIT_GIVES} gold.`, mark: 'coin',
    does: () => { addItems({ amber: -has }); addItems({ gold: has * MARIT_GIVES }, 'grant'); audio.play('treasure', 0.5); return 'sold'; },
  };
  const where: Choice = { words: 'Where do I find it?', mark: 'waves', does: () => 'where' }, what: Choice = { words: 'What is it?', mark: 'jewel', does: () => 'what' };
  return {
    hail: () => ({ words: `${hail()}. ${has ? 'I can see from here that you have some. I pay better than anybody with a cart.' : 'If you find amber, bring it to me before you show it to a merchant. I pay better.'}`, choices: [...(has ? [sell] : [where]), what, later] }),
    where: () => ({ words: `At the edge of the water, in the wet sand. The sea leaves about ${PIECES} pieces in a night, never twice in the same place. Look for what glints. If it is a jellyfish, you will notice.`, choices: [...(has ? [sell] : []), what, later] }),
    what: () => ({ words: 'Tears of trees, from before there were people to make anybody cry. Hold one up to the sun. Mine has a fly in it that is older than the King, and better behaved.', choices: [...(has ? [sell] : [where]), later] }),
    sold: () => ({ words: 'Honest weight, honest gold. Come back when the tide has been in again.', choices: [{ words: 'I will.', mark: 'hand' }] }),
  };
}

function starter(): Pages {
  const { places } = useGameStore.getState();
  const go: Choice = { words: 'I am ready.', mark: 'horse', does: () => { beginContest(strand()); } }, rules: Choice = { words: 'How does it go?', mark: 'book', does: () => 'rules' };
  return {
    hail: () => (contest.on ? { words: 'Ride! What are you standing here for?', choices: [later] } : {
      words: `${hail()}. ${places.won.includes('strand') ? 'You again! They still talk about your last ride. Mostly the crabs do.' : 'We race along the water here, against the sand glass. Nobody has to beat anybody but themselves, and that is hard enough.'}${playerState.riding ? '' : ' Get on a horse and speak to me from the saddle. If you have none, take one of the wild ones on the dunes. They like to run.'}`,
      choices: [...(playerState.riding ? [go] : []), rules, later],
    }),
    rules: () => ({ words: `Ride close by each pole with a flag, one after the other. The golden one is always the next. Out along the water, and back over the land behind the dunes. You have ${strand().seconds} seconds. Do not gallop all your horse has out of it on the first stretch.`, choices: [...(playerState.riding ? [go] : []), later] }),
  };
}

export const ON_THE_COAST: readonly Keeper[] = [
  { name: 'Marit', what: `gathers ${goodName('amber', 1).toLowerCase()}`, look: lookOf('Marit', 'plain', true), at: [{ x: -240, z: 3, yaw: SOUTH }], calls: 'Mind your feet! You might be standing on something worth money.', pages: gatherer },
  { name: 'Joscelin', what: 'holds the races', look: lookOf('Joscelin', 'bright', false), at: [{ x: -160, z: 2, yaw: SOUTH }], when: byDay, habit: { clip: 'anim_r_lookup', lasts: 3, rests: [4, 10] }, pages: starter },
  {
    name: 'Little Oda', what: 'builds castles of sand', look: lookOf('Little Oda', 'plain', true), when: byDay, at: [{ x: 20, z: 34, yaw: SOUTH, stays: 16 }, { x: -20, z: 40, yaw: EAST, stays: 12 }, { x: 6, z: 20, yaw: WEST, stays: 10 }],
    says: [
      saying('This one is going to have a drawbridge. The last one had a drawbridge too, but the sea came in without asking.', 'Build it farther from the water.', 'Then nobody would ever attack it. What is the use of a castle then?', 'keep'),
      saying('That ship was full of oranges. We ate oranges for a month, and then for a year nobody would look at one.', 'What became of the crew?', 'They walked to the inn. It is a beach, not a cliff.', 'waves'),
      saying('The horses on the dunes belong to nobody. I asked them.', 'And what did they say?', 'They ran. That is what they say to everything.', 'horse'),
    ],
  },
  { name: 'Old Harl', what: 'looks out to sea', look: lookOf('Old Harl', 'plain', false), at: [{ x: 250, z: -92, yaw: NORTH }], says: [saying('Some nights there is a red light out there, far to the north and east, low over the water. That is the Ember Isle.', 'Has anybody been there?', 'Plenty have. You should ask who has come back.', 'flame'), saying('I was a sailor for forty years. I have come here to look at the sea from the side that does not move.', 'Do you miss it?', 'Only when I am sitting comfortably.', 'waves')] },
];
