// What people on the road have to tell: nothing they make up, but what is so in this player's realm at this moment. Who
// listens learns where the bands lie up, what the nights bring, and what is said of their own deeds.
import { pickWith } from '@/lib/rng';
import { capital } from '@/lib/words';
import { seasonOf, worldEnv } from '../env';
import { useGameStore } from '../store/gameStore';
import { newsIn } from '../chronicle';
import { HAPPENINGS } from '../data/happenings';
import { HIDEOUT_AT } from '../data/hideouts';
import { SIEGE_STRENGTH } from '../hideouts';
import type { Happening } from '../types';
import type { Now } from './types';
import { nameOfWorld, whereIs } from './ways';

/** the player's own deeds, as they are told on the road */
export interface Deeds {
  dragons: number;
  dragonRouted: boolean;
  blackDragonRouted: boolean;
  cedricBeaten: boolean;
  settlements: number;
  /** what has happened at the homestead and in the settlements, as long as it is news, the last first */
  lately: Happening[];
}

export function deedsSoFar(st = useGameStore.getState()): Deeds {
  return {
    dragons: st.dragonSieges, dragonRouted: st.dragonRouted, blackDragonRouted: st.blackDragonRouted,
    cedricBeaten: st.defeatedCedric, settlements: Object.keys(st.settlements).length,
    lately: newsIn(st.chronicle, worldEnv.dayCount),
  };
}

const SEASONS = [
  'The lambs are out in every meadow. You can smell the spring from here.',
  'It is a dry road and a long day for walking. I have no complaint of either.',
  'They are bringing the wheat in early. Buy your bread before the frost does.',
  'Mind the fords. The ice looks sound, and it is not.',
];

/** every true thing there is to tell; the first ones matter most */
export function newsOf(now: Now, deeds: Deeds): string[] {
  // (of a place one does not speak by its name to somebody who stands in it; and not all of it gets about)
  const lately = deeds.lately.find((h) => h.name !== nameOfWorld(now.world) && HAPPENINGS[h.kind]?.road);
  const lines: (string | false | null | undefined)[] = [
    lately && HAPPENINGS[lately.kind].road?.(lately),
    ...now.hideouts.filter((h) => h.strength > 0).map((h) => {
      const where = whereIs(h.destination, now.world), { band } = HIDEOUT_AT[h.destination] ?? {};
      if (!band) return false;
      if (h.strength >= SIEGE_STRENGTH) return `There is hammering ${where} by night. ${h.scouted ? `${capital(band)} are` : 'Somebody is'} building something with wheels.`;
      return h.scouted ? `Is it you who found ${band}? Then you know why I walk fast.` : `Keep your hand on your purse ${where}. There is smoke in the trees, and nobody will say whose.`;
    }),
    now.road.notes.magpie === undefined && now.gold >= 40 && 'They speak of a woman in black and white who takes purses on the road. She bows first. They call her the Magpie.',
    now.road.notes.magpieHome !== undefined && 'They say that the Magpie has a roof and a bed at your homestead now. I counted my purse twice when I heard it, out of habit.',
    now.road.notes.magpieFriend !== undefined && now.road.notes.magpieHome === undefined && 'The Magpie let me go yesterday with my purse and a bow. She says somebody taught her manners. I wonder who.',
    now.road.notes.magpieTaken !== undefined && 'They have the Magpie under lock and key. The road is duller for it, and my purse is heavier.',
    deeds.cedricBeaten && "So the Bull was beaten at his own camp. I would have given a week's bread to see it.",
    deeds.blackDragonRouted && 'My grandmother said that nobody had ever driven off the black dragon. I shall have to correct my grandmother.',
    deeds.dragonRouted && !deeds.blackDragonRouted && 'They say that you drove a dragon off with bolts. The children play it in every village. Nobody wants to be the dragon.',
    deeds.dragons > 0 && !deeds.dragonRouted && 'There have been wings over the hills, they say, as wide as a barn. If I had a homestead I would keep a cannon loaded.',
    deeds.settlements > 0 && 'There are people living in the wild country now, and your banner over them. It is good to meet somebody there of an evening.',
    'There is a crypt that opens another way every time. My cousin went in for the treasure. He came out with a limp and a very good story.',
    now.world !== null && "If you go home, look into the merchant's camp by daylight. He pays best for what nobody brings him.",
    now.world === null && 'The merchant sits in his camp off the west road as long as it is light. He pays best for what nobody brings him.',
    now.road.notes.song !== undefined && `There is a new song on the road, and it has ${now.name} in every verse. It rhymes in two of them.`,
    now.road.notes.kind !== undefined && 'I heard of somebody here who helped a stranger and would take nothing for it. One hears that seldom enough to walk on for a day.',
    now.rain > 0.4 && 'One can say this for the rain: robbers like it no better than we do.',
    now.night > 0.6 && 'You should not be out so late. Neither should I. Shall we agree that we never met?',
    // (nobody praises a dry road and a long day in the rain, or by night)
    !(seasonOf(now.day) === 1 && (now.rain > 0.4 || now.night > 0.6)) && SEASONS[seasonOf(now.day)],
    now.rank >= 3 && `They talk of you at the wells, you know. ${now.name} this, ${now.name} that.`,
  ];
  return lines.filter((l): l is string => !!l);
}

/** something to tell that they have not told yet */
export function freshNews(now: Now, told: Set<string>, rnd: () => number): string | null {
  const left = newsOf(now, deedsSoFar()).filter((l) => !told.has(l));
  if (!left.length) return null;
  // (what matters most is told first, more often than not)
  const line = rnd() < 0.5 ? left[0] : pickWith(rnd, left);
  told.add(line);
  return line;
}
