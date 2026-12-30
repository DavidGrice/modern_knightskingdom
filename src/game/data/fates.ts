// What can become of somebody who sits in one of the player's jails (game/prisoners/fate.ts): what their freedom costs, what
// each house makes of having them, and what they say to it. Only whom one can bind has a row (prisoners/rules.ts's BINDABLE).
import type { Gifts } from '../mosaic/gifts';
import type { EnemyKind } from './enemies';
import type { Prisoner } from '../types';

/** gold for the freedom of one of a kind, and what each rank above the first adds to a captain's */
const RANSOM: Partial<Record<EnemyKind, number>> = { bandit: 15, caster: 25, siegeCrew: 25, shieldedElite: 30, royal: 40, captain: 60 };
const PER_RANK = 20;
export const ransomOf = ({ kind, captain }: Pick<Prisoner, 'kind' | 'captain'>, { ransomTimes }: Pick<Gifts, 'ransomTimes'>): number => (
  Math.round(((RANSOM[kind] ?? RANSOM.bandit!) + PER_RANK * ((captain?.rank ?? 1) - 1)) * ransomTimes));

/** how much more the house trusts the player that somebody is handed to (storySlice.ts's shiftAllegiance) */
export const thanksFor = ({ captain }: Pick<Prisoner, 'captain'>): number => (captain ? 8 : 3);

/** they pay and are free, they are handed to one of the two houses, or they live with the player from now on */
export type Fate = 'ransom' | 'leo' | 'cedric' | 'home';

interface Says {
  /** as the player comes up to the bars: one of these */
  hello: readonly string[];
  /** ...and before they tell what they know */
  tells: string;
}

export const PRISONERS_SAY: Partial<Record<EnemyKind, Says>> = {
  bandit: {
    hello: [
      'You hit hard. I am not angry. I only wanted to see your face once without a sword in front of it.',
      'The soup in here is good. At the camp nobody cooks. We all steal, and nobody ever comes home with a soup.',
    ],
    tells: 'What do I get for it? Nothing? Oh well. I never could keep a secret.',
  },
  caster: {
    hello: [
      'I foresaw that I would end up behind bars. I did not foresee the straw.',
      'I would turn you into a frog, but my fingers are cold. Bring me a pair of gloves.',
    ],
    tells: 'Let me look into my crystal ball. It is an onion, but it will do.',
  },
  shieldedElite: {
    hello: [
      'All my life I have stood behind a shield. Behind bars it is much the same, only with a better view.',
      'Would you keep my shield out of the rain? It is not good for the paint, and I have only just painted the horns.',
    ],
    tells: 'I hold the line, and I hold my tongue. But the line was always the easier of the two.',
  },
  siegeCrew: {
    hello: [
      'Whoever hung this door has never seen a door. I could have it down by supper. I only say so.',
      'I build engines that knock down walls, and you put me inside four of them. I see that you have a sense of humor.',
    ],
    tells: 'You want facts? I like facts. They stay where one puts them.',
  },
  royal: {
    hello: [
      'A knight does not complain. He only mentions that the straw is damp.',
      'I give you my name and my rank, and nothing more. Well, perhaps the time of day. It must be past lunch.',
    ],
    tells: 'My oath says that I must not talk to you. It does not say that I must not talk to myself.',
  },
  captain: {
    hello: [
      'So you have come to look at me. Look well. Others have paid for it with their purses.',
      'My people will make a song of how you caught me. It will be a short one, and I will not hum it.',
    ],
    tells: 'I give orders, and no answers. But it is dull in here, so you may have one.',
  },
};

/** what they call out once they stand before the door; nothing from who only goes to look for a bed */
export const PARTING: Readonly<Record<Exclude<Fate, 'home'>, string>> = {
  ransom: 'It was sewn into my coat. At last I can sit down again!',
  leo: 'To the king? Then I should have washed.',
  cedric: 'To the Bull? Tell him that I put up a fight!',
};
