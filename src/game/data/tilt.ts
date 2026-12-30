// Whom one can ride against in the lists at the Tourney Grounds, and what is said there. How a joust goes is in game/tilt/.
import { capital, counted } from '@/lib/words';
import { isDown, type Hit, type Outcome, type Skill } from '../tilt/rules';
import type { FigureLook } from '../types';
import { originalLook } from './minifigs';

export interface Opponent {
  id: string;
  /** as he is called in a sentence */
  name: string;
  look: FigureLook;
  /** the model of his horse, and whose arms are on his shield */
  horse: string;
  crest: 'lion' | 'bull';
  /** how fast he gallops (metres a second), and how well he aims */
  top: number;
  skill: Skill;
}

/** He is at his post there when he does not ride (his `id` is the resident's, data/cast/court.ts). His own horse he lends to the
 *  player, and rides another one. */
export const RICHARD: Opponent = {
  id: 'richard', name: 'Richard', look: originalLook('Richard', 'minifigrichardstrong01'), horse: 'l7339211', crest: 'lion',
  top: 9, skill: { hits: 0.8, chest: 0.32, square: 0.07 },
};

/** how fast Richard's steed gallops with the player on it */
export const STEEDS_TOP = 9;

/** what comes of a joust: gold, practice in combat, and standing with whom one rode against */
export const PRIZES: Readonly<Record<Outcome, { gold: number; xp: number; standing: number }>> = {
  won: { gold: 40, xp: 90, standing: 12 },
  even: { gold: 20, xp: 60, standing: 8 },
  lost: { gold: 0, xp: 35, standing: 5 },
};

/** what he calls to the player before each of the passes... */
export const BEFORE = [
  'Aim well, and keep your shield up if you are afraid of the sand. Ready?',
  'Again! This time I will have you.',
  'The last one. Show me what you can do!',
] as const;
/** ...and when it is over: `down` after a fall (his, if he has lost, and else the player's), `up` when both are in the saddle still */
export const AFTER: Readonly<Record<Outcome, Readonly<Record<'down' | 'up', readonly string[]>>>> = {
  won: {
    down: ['Well ridden! I have not eaten so much sand in years.', 'That was a hit that I will still feel at supper. The day is yours!'],
    up: ['Your lance was the better one today. Well ridden!', 'Beaten, and still in the saddle. I have had worse days.'],
  },
  even: {
    down: ['Both of us in the sand! Let us tell nobody about this one.'],
    up: ['Neither of us gives way. I like that in a friend.', 'Even! Then we have to do it again someday.'],
  },
  lost: {
    down: ['Is everything still on you? Good. Hold your shield up next time.', 'The sand is soft here. I chose this place with care.'],
    up: ['Look at my chest, not at my horse. The horse only looks dangerous.', 'You sit well, and you aim badly. The first one is harder to learn.'],
  },
};
/** ...when the player leaves before that, and when they build where the horses run */
export const LEFT = 'As you like. My lance will not run away.', BUILT = 'Whoa! You cannot build here while we ride. Another time, then.';

const MINE: Readonly<Record<Hit, string>> = {
  miss: 'Your lance misses', shield: 'Your lance breaks on his shield', chest: 'You hit him on the chest', square: 'You hit him squarely, and he falls from his horse',
};
/** (of his lance, where it does not land) */
const HIS: Readonly<Record<Hit, string>> = {
  miss: 'misses you', shield: 'breaks on your shield', chest: 'he hits you on the chest', square: 'he hits you squarely, and you fall from your horse',
};
/** what came of a pass, for the player to read */
export function passWords({ mine, his }: { mine: Hit; his: Hit }, points: { mine: number; his: number }, { name }: Opponent): string {
  // ("his" alone where the player's own lance has been named)
  const blow = `${his === 'chest' || isDown(his) ? '' : mine === 'miss' || mine === 'shield' ? 'his ' : 'his lance '}${HIS[his]}`;
  const met = mine === 'miss' && his === 'miss' ? 'Both lances miss' : isDown(mine) ? `${MINE[mine]}. ${capital(blow)}`
    : `${MINE[mine]}, ${(mine === 'miss') === (his === 'miss') ? 'and' : 'but'} ${blow}`;
  if (isDown(mine) !== isDown(his)) return `${met}. Whoever falls has lost.`;
  return `${met}. You have ${counted(points.mine, 'point')}, and ${name} has ${points.his}.`;
}

export const outcomeWords = (outcome: Outcome, { name }: Opponent, gold: number): string => {
  const how = outcome === 'won' ? `You win the joust against ${name}!` : outcome === 'even' ? `Your joust against ${name} ends even.` : `${name} wins the joust.`;
  return gold ? `${how} You earn ${gold} gold.` : how;
};
