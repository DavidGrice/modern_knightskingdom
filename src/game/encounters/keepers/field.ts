// Who is to be found in the First Builders' Field: the mason who looks after it, a man who has been measuring the giants' bricks for
// years, and by day a child who knows what they were for.
import { saying } from '../../data/villageTalk';
import { worldEnv } from '../../env';
import { EAST, NORTH, SOUTH, WEST } from '../../facing';
import { useGameStore } from '../../store/gameStore';
import { COURT, HIGH_TABLE } from '../../wilds/field/plan';
import { RIDDLES } from '../../wilds/field/riddles';
import { PLATE } from '../../wilds/helpers';
import { hail } from '../now';
import { lookOf } from '../people';
import type { Pages } from '../talk';
import type { Choice } from '../types';
import type { Keeper } from './types';

const byDay = (): boolean => worldEnv.night < 0.5;
const leave: Choice = { words: 'I will have a look around.', mark: 'eye' };

/** what helps with each of the riddles, and gives none of them away */
const HINTS = {
  gate: 'The gate is the easy one. Lay the longest brick over all of it first, as one does with a gate. What is left are two posts.',
  tower: 'With the tower, everybody begins at the top, and has a brick too many at the bottom. The two long ones are not as alike as they look. One of them stands.',
  crown: 'The crown has a broad band. Put the largest brick right in the middle of that, and let the long one close it from below.',
} as const;

function mason(): Pages {
  const { riddles } = useGameStore.getState().places, open = RIDDLES.filter(({ id }) => !riddles.includes(id));
  const what: Choice = { words: 'What are these riddles?', mark: 'stone', does: () => 'what' }, where: Choice = { words: 'Where are the tables?', mark: 'pin', does: () => 'where' };
  const hint: Choice[] = open.length ? [{ words: 'Have you a hint for me?', mark: 'eye', does: () => 'hint' }] : [];
  return {
    hail: () => ({
      words: !open.length ? 'All three of them solved! I have looked after this field for thirty years, and now there is nothing left for me to know better.'
        : riddles.length ? `${hail()}. ${open.length === 1 ? 'There is only one table left.' : 'You have solved the first of them. There are two left.'}`
          : `${hail()}, and mind your toes. Giants built the realm, they say, and this is what they had left over. They cut three riddles into stone, and under each of them they hid something.`,
      choices: [...(open.length ? [what, where] : []), ...hint, leave],
    }),
    what: () => ({ words: 'A shape is cut into each table, and the bricks for it lie beside it. Cover every stud, and use every brick. The giants never had a brick too many. That is how one knows that they were giants.', choices: [where, ...hint, leave] }),
    where: () => ({ words: 'One is in this court to the east, and one to the west. The third is up on the great blue brick. Go round it, and you will find our steps on this side of it.', choices: [what, ...hint, leave] }),
    hint: () => ({ words: open.map(({ id }) => HINTS[id])[0] ?? 'There is nothing left to find out.', choices: [leave] }),
  };
}

const TOP = { x: HIGH_TABLE.area.x + 26, z: HIGH_TABLE.area.z + 44 };
export const IN_THE_FIELD: readonly Keeper[] = [
  { name: 'Mistress Hawise', what: 'looks after the field', look: lookOf('Mistress Hawise', 'plain', true), at: [{ x: 21, z: 2, yaw: EAST, high: PLATE }], calls: 'Good day! Have you come for the riddles?', pages: mason },
  {
    name: 'Piers', what: 'measures bricks', look: lookOf('Piers', 'pilgrim', false), when: byDay, habit: { clip: 'anim_r_lookup', lasts: 3, rests: [2, 7] },
    at: [{ x: 7, z: 15, yaw: NORTH, stays: 14, high: PLATE }, { x: -14, z: 9, yaw: EAST, stays: 10 }, { x: -8, z: -13, yaw: SOUTH, stays: 12 }],
    says: [
      saying('Eight studs long, and four times as high as I am. I have measured it every day for nine years.', 'Has it grown?', 'No. But I am a little shorter.', 'stone'),
      saying('I am working out how large the giants were. If this was a small brick to them, their boots must have been as large as a barn.', 'Has anybody found a boot?', 'There is a pond to the south that has a heel.', 'boot'),
      saying('They never finished that wall over there. I believe that they were called in for supper.', 'That was a long time ago.', 'Giants eat slowly.', 'bowl'),
    ],
  },
  {
    name: 'Young Tibb', what: 'plays here', look: lookOf('Young Tibb', 'plain', false), when: byDay, at: [{ ...TOP, yaw: WEST, high: (HIGH_TABLE.up - COURT.up) * PLATE }], calls: 'I can see everything from up here!',
    says: [
      saying('I know what the giants were building. It was a bigger giant.', 'What for?', 'To reach the top shelf.', 'eye'),
      saying('If I shout from up here, the tower answers. It always says the same as I do.', 'Then you must agree on everything.', 'We do! Except about bedtime.', 'horn'),
    ],
  },
];
