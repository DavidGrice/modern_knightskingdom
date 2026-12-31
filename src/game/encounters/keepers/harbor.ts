// Who is to be found in the Lantern Harbor: the captain of the trader's ship, who keeps the inn, who keeps the lighthouse, and those who work
// on the quay.
import { audio } from '@/lib/audio';
import { counted } from '@/lib/words';
import { combatState } from '../../combat/state';
import { goodName, goodsWords } from '../../data/items';
import { saying } from '../../data/villageTalk';
import { worldEnv } from '../../env';
import { EAST, NORTH, SOUTH, WEST } from '../../facing';
import { useGameStore } from '../../store/gameStore';
import { isThere } from '../../wilds/finds';
import { PLATE, STUD } from '../../wilds/helpers';
import { TOWN } from '../../wilds/harbor/plan';
import { wildY } from '../../wilds/land';
import { cargo, TAKES, WANTS_KEY, wareKey, waresLeft } from '../../wilds/harbor/trade';
import { hail } from '../now';
import { lookOf } from '../people';
import type { Pages } from '../talk';
import type { Choice, Page } from '../types';
import { ferryman } from './ferryman';
import type { Keeper } from './types';

const byDay = (): boolean => worldEnv.night < 0.6;
const later: Choice = { words: 'Another time.', mark: 'hand' };
const today = (): number => worldEnv.dayCount;
const gold = (): number => useGameStore.getState().inventory.gold ?? 0;

// ---- the captain ----

/** her wares, one after the other */
function ware(nth: number): Page {
  const { places, addItems, noteDay } = useGameStore.getState(), left = waresLeft(places, today());
  if (!left.length) return { words: 'That was all. The next load comes in with the morning tide.', choices: [later] };
  const one = left[nth % left.length], what = goodsWords({ [one.item]: one.qty });
  const take: Choice = {
    words: `I will take ${one.qty > 1 ? 'them' : 'it'} for ${one.price} gold.`, mark: 'coin',
    does: () => {
      if (gold() < one.price) return 'poor';
      addItems({ gold: -one.price });
      addItems({ [one.item]: one.qty }, 'grant');
      noteDay(wareKey(one));
      audio.play('treasure', 0.5);
      return 'wares';
    },
  };
  return { words: `Today I have ${what}, for ${one.price} gold. No merchant with a cart sells for that.`, choices: [take, ...(left.length > 1 ? [{ words: 'What else is there?', mark: 'sack', does: () => `ware${(nth + 1) % left.length}` } as Choice] : []), later] };
}
function captain(): Pages {
  const { inventory, places, addItems, noteDay } = useGameStore.getState(), { wants, pays } = cargo(today()), wantsMore = isThere(WANTS_KEY, 1, places, today());
  const has = Math.min(TAKES, inventory[wants] ?? 0), sum = Math.round(has * pays), named = goodName(wants, 2).toLowerCase();
  const wares: Choice = { words: 'What do you have on board?', mark: 'sack', does: () => 'wares' }, buys: Choice = { words: 'Is there anything you need?', mark: 'coin', does: () => 'wants' };
  const sell: Choice = { words: `Here you are: ${goodsWords({ [wants]: has })}, for ${sum} gold.`, mark: 'coin', does: () => { addItems({ [wants]: -has }); addItems({ gold: sum }, 'grant'); noteDay(WANTS_KEY); audio.play('treasure', 0.6); return 'done'; } };
  return {
    hail: () => ({ words: `${hail()}. Yrsa, of the Red Gull. We lie here until the tide turns, and it turns every day.`, choices: [wares, buys, later] }),
    wares: () => ware(0), ware0: () => ware(0), ware1: () => ware(1), ware2: () => ware(2),
    poor: () => ({ words: 'That is not enough gold, and I do not take promises. They do not keep at sea.', choices: [buys, later] }),
    wants: () => (wantsMore
      ? { words: `My cook is asking for ${named}. I pay half as much again as the merchant does, for ${counted(TAKES, 'piece')} at the most.${has ? '' : ' Bring me some today, if you can. Tomorrow it will be something else.'}`, choices: [...(has ? [sell] : []), wares, later] }
      : { words: 'Not today, thank you. My hold is as full as my cook.', choices: [wares, later] }),
    done: () => ({ words: 'Good. If you ever tire of dry land, I am always short of somebody who can count.', choices: [wares, later] }),
  };
}

// ---- the inn ----

/** what a supper and a bed cost there */
export const SUPPER = 5, BED = 12;
function innkeeper(): Pages {
  const { addItems, sleep } = useGameStore.getState(), isWell = combatState.hp >= combatState.maxHp;
  const eat: Choice = { words: `A supper, for ${SUPPER} gold.`, mark: 'pot', does: () => { if (gold() < SUPPER) return 'poor'; addItems({ gold: -SUPPER }); combatState.hp = combatState.maxHp; audio.play('villager', 0.4); return 'eaten'; } };
  const bed: Choice = { words: `A bed until the morning, for ${BED} gold.`, mark: 'moon', does: () => { if (gold() < BED) return 'poor'; addItems({ gold: -BED }); combatState.hp = combatState.maxHp; sleep(); return undefined; } };
  return {
    hail: () => ({ words: `${hail()}, and wipe your boots. There is fish stew, and there are beds. ${isWell ? 'You look as if you have eaten.' : 'You look as if you need both.'}`, choices: [...(isWell ? [] : [eat]), bed, later] }),
    eaten: () => ({ words: 'There. You have got your color back. It was a bad color, but it is yours.', choices: [bed, later] }),
    poor: () => ({ words: 'You are short of gold, dear. Haul in a net or two on the pier. Whatever is in it is yours, that is the custom here.', choices: [later] }),
  };
}

/** (on the stones of the quay) */
const ON_QUAY = PLATE;
/** (on the pier: so high over the bottom of the sea) */
const BY_SHIP = (TOWN.up + 1) * PLATE - wildY('lantern-harbor', 153 * STUD, 31 * STUD);
export const IN_THE_HARBOR: readonly Keeper[] = [
  { name: 'Captain Yrsa', what: 'of the Red Gull', look: lookOf('Captain Yrsa', 'bright', true), at: [{ x: 101, z: 12, yaw: WEST, high: ON_QUAY }], calls: 'Fresh off the water! Better than anything that comes on a cart!', pages: captain },
  { name: 'Widow Tansy', what: 'keeps the harbor inn', look: lookOf('Widow Tansy', 'plain', true), at: [{ x: 68, z: 58, yaw: EAST }], pages: innkeeper },
  {
    name: 'Old Corvin', what: 'keeps the lighthouse', look: lookOf('Old Corvin', 'pilgrim', false), at: [{ x: 72, z: 172, yaw: SOUTH }], habit: { clip: 'anim_r_lookup', lasts: 3, rests: [4, 9] },
    says: [
      saying('Two hundred and eleven steps, and I count them every evening, in case one has gone.', 'Has one ever gone?', 'Once. I had started at two.', 'flame'),
      saying('Everybody thanks the captain when a ship comes home. Nobody thanks the lamp.', 'Thank you for the lamp.', 'I will tell it. It will not know what to say.', 'star'),
      saying('My light goes round, and the red one far out there does not. Mine says: come here. I have often wondered what that one says.', 'What do you think?', 'I think that it says: stay away. But politely, and only once.', 'eye'),
    ],
  },
  {
    name: 'Bosun Wat', what: 'works on the quay', look: lookOf('Bosun Wat', 'dark', false), when: byDay, at: [{ x: 84, z: 0, yaw: EAST, stays: 12 }, { x: 84, z: -44, yaw: SOUTH, stays: 14 }, { x: 78, z: 28, yaw: NORTH, stays: 10 }],
    says: [
      saying('Everything that comes off a ship is heavier than what went on. Do not ask me why. Ask my back.', 'What is in the crates?', 'If I knew that, I would have to pay the tax on it.', 'sack'),
      saying('The nets on the pier belong to whoever hauls them in. Three of them, and every morning they are full again.', 'Who sets them out?', 'The night watch. It keeps them from falling asleep, and then from falling in.', 'fish'),
    ],
  },
  {
    name: 'Merle', what: 'lights the lanterns', look: lookOf('Merle', 'plain', true), at: [{ x: 30, z: 26, yaw: EAST, stays: 10 }, { x: 80, z: 30, yaw: EAST, stays: 8 }, { x: 80, z: 110, yaw: SOUTH, stays: 9 }, { x: 26, z: 50, yaw: WEST, stays: 9 }],
    says: [saying('Seventeen lanterns, and I light every one of them before the first star is out. It is a race. The star does not know about it.', 'Who is winning?', 'I am. But it is patient.', 'flame'), saying('At night you see the lanterns twice, once on their poles and once in the water. We only pay for the oil once.', 'That is a bargain.', 'The mayor says so too, in every speech.', 'moon')],
  },
  { name: 'Ferryman Joss', what: 'sails to the Ember Isle', look: lookOf('Ferryman Joss', 'dark', false), at: [{ x: 153, z: 31, yaw: NORTH, high: BY_SHIP }],
    pages: () => ferryman('ember-isle')() },
];
