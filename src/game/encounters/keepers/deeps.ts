// Who is to be found in the Jewel Deeps: she who runs the mine at her table in the quarry, and under the hill, at all hours, a
// miner in each of the four chambers, one at the table in the hall, and one who sees to the torches.
import { listed, several } from '@/lib/words';
import { SEAT } from '../../brickwork/things';
import { CLIP_TIMING } from '../../combat/fightClips';
import { OF_STONE, type Stone } from '../../crafting/jewels';
import { saying, type Saying } from '../../data/villageTalk';
import { looseToday, nextLoose } from '../../deeps/loose';
import { PLATE, SORTING, TORCHES } from '../../deeps/plan';
import { EAST, NORTH, SOUTH } from '../../facing';
import { useGameStore } from '../../store/gameStore';
import { CLIP_FPS } from '@/lib/rig/clips';
import { hail } from '../now';
import { lookOf } from '../people';
import type { FigureLook } from '../../types';
import type { Pages } from '../talk';
import type { Choice } from '../types';
import type { Habit, Keeper, Stop } from './types';

/** the swing of a pickaxe, as the player's own people do it, a little faster than the clip is */
const SWING = 'anim_g_swordswish', FASTER = 1.4;
const DIGS: Habit = {
  clip: SWING, timeScale: FASTER, lasts: CLIP_TIMING[SWING].end / CLIP_FPS / FASTER, strikes: CLIP_TIMING[SWING].hit / CLIP_FPS / FASTER, rests: [0.2, 2.6],
};

/** what a woman wears in the mine: a kerchief, and not one of the tall hats that the road gives her */
const inAKerchief = (name: string, colour: number): FigureLook => ({ ...lookOf(name, 'plain', true), headDonor: 'minifigprincessstorm00', bodyDonor: 'minifiggilbertbad00', bareHead: true, headgearColor: colour });
const miner = (name: string, woman: boolean, at: Stop, ...says: Saying[]): Keeper => (
  { name, what: 'a miner', look: woman ? inAKerchief(name, 206) : lookOf(name, 'plain', false), at: [at], tool: 'pickaxe', habit: DIGS, below: true, says }
);

const leave: Choice = { words: 'I will mind my head down there.', mark: 'hand' };
const IN_DAYS = ['', 'tomorrow', 'in two days', 'in three days'];

function mistress(): Pages {
  const { places, dayCount, inventory } = useGameStore.getState();
  const glints = looseToday(places, dayCount).map(({ stone }) => `the ${several(OF_STONE[stone as Stone].name.toLowerCase())}`);
  const dig: Choice = { words: 'May I dig here too?', mark: 'pick', does: () => 'dig' }, where: Choice = { words: 'Where do I find the jewels?', mark: 'pin', does: () => 'where' };
  return {
    hail: () => ({
      words: `${hail()}, and welcome to the Jewel Deeps. We dig here for rubies, sapphires, emeralds and diamonds, and now and then for somebody's boot.`,
      choices: [dig, where, leave],
    }),
    dig: () => ({
      words: `The great crystals stay where they are, for we see by their light. But now and then a jewel comes loose at the foot of one, and glints. ${
        inventory.pickaxe ? 'You have a pickaxe, so it is yours.' : 'Bring a pickaxe, and it is yours.'} ${
        glints.length ? `Today somebody saw a glint by ${listed(glints)}.` : `Nothing glints down there today. Look in again ${IN_DAYS[nextLoose(places, dayCount)]}.`}`,
      choices: [where, leave],
    }),
    where: () => ({
      words: 'Go in through the mouth, and you come to the turntable. To the left are the rubies. To the right is the great hall, with the emeralds up the steps behind it. From the hall the stairs go down to the lake. The sapphires are to the left of it, and the diamonds are across the bridge and farther down.',
      choices: [dig, leave],
    }),
  };
}

export const IN_THE_DEEPS: readonly Keeper[] = [
  { name: 'Gerda', what: 'runs the mine', look: inAKerchief('Gerda', 23), at: [{ x: SORTING.x + 5.5, z: SORTING.z + 4, yaw: SOUTH }], calls: 'Welcome to the Jewel Deeps!', pages: mistress },
  miner('Colby', false, { x: -64, z: -32.6, yaw: SOUTH },
    saying('They say that rubies are warm to the touch. I have touched every one of them to find out.', 'And are they?', 'No. But I may have missed one, so I am going round again.', 'jewel'),
    saying('Ruby dust gets into everything. Last night I sneezed, and it was worth half a gold.', 'Did you keep it?', 'I keep it in a handkerchief. It is my savings.', 'coin')),
  miner('Ingram', false, { x: -61, z: -129.4, yaw: SOUTH },
    saying('It is so quiet here by the sapphires that I can hear my mustache grow.', 'And how is it getting on?', 'Slowly. But it keeps a good tune.', 'jewel'),
    saying('The sapphires make everything look blue down here. My wife asks why I look so sad when I come home.', 'Are you sad?', 'No. I am only blue on one side.', 'jewel')),
  miner('Tansy', true, { x: 74.5, z: -67.7, yaw: NORTH },
    saying('Have you seen how large the mushrooms get down here? One of us put one into the soup once.', 'How was it?', 'The soup was very good. The mushroom broke two spoons.', 'herb'),
    saying('People think that emeralds smell of grass. I have been here for years, and they smell of me.', 'I would not have said it.', 'You are very polite.', 'jewel')),
  miner('Rowe', false, { x: 31.7, z: -209.5, yaw: EAST },
    saying('Do you know what is harder than a diamond? Getting up for the early shift.', 'Is there a late one?', 'It is the same one. There is no window down here, so nobody can tell.', 'jewel'),
    saying('This is as deep as the Deeps go. Below us there is only more of below.', 'Has anybody looked?', 'We dropped a lantern once. It has not said anything yet.', 'jewel')),
  {
    name: 'Pim', what: 'a miner on a break', look: lookOf('Pim', 'plain', false), at: [{ x: 27, z: -60, yaw: SOUTH }], seat: SEAT * PLATE, below: true,
    says: [
      saying('Have you been down to the lake? The daylight comes in through the shaft and falls on the island. I would have my lunch there, but the bats look at it.', 'Are there any fish in it?', 'None. So nobody down here can boast about the one that got away.', 'fish'),
      saying('I am only sitting here until my back is well again.', 'How long has it hurt?', 'It does not hurt yet. I am sitting here so that it does not begin.', 'bench'),
    ],
  },
  {
    name: 'Old Barnaby', what: 'sees to the torches', look: lookOf('Old Barnaby', 'pilgrim', false), below: true, habit: { clip: 'anim_r_lookup', lasts: 3, rests: [0.6, 3] },
    at: [
      // (in the hall, and nowhere where one sees them from the mouth of the mine: that is where they come and go)
      { x: 13, z: -62.5, yaw: NORTH, stays: 9 }, { x: 36, z: -39.4, yaw: SOUTH, stays: 9 }, { x: 44.4, z: -50, yaw: EAST, stays: 9 }, { x: -6, z: -44.4, yaw: NORTH, stays: 9 },
    ],
    says: [
      saying(`There are ${TORCHES.length} torches in the Deeps. I begin with the ones in the hall, and when I am done with those, the first one wants me again.`, 'And the others?', 'I have heard that they are lovely.', 'flame'),
      saying('I walk from one torch to the next, and then to the next.', 'Do you ever get to sit down?', 'Pim does that for me. He is very good at it.', 'bench'),
      saying('Each of these torches thinks that it is the only one. I have never had the heart to tell them.', 'I will not say a word.', 'Thank you. They hear more than one thinks.', 'flame'),
    ],
  },
];
