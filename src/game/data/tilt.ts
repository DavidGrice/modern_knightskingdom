// Whom one can ride against in the lists at the Tourney Grounds, and what is said there. How a joust goes is in game/tilt/. What
// those say who look on is in listsWords.ts.
import { capital, counted } from '@/lib/words';
import { isDown, type Hit, type Outcome, type Skill } from '../tilt/rules';
import type { FigureLook } from '../types';
import { originalLook } from './minifigs';

/** what somebody says in the lists */
export interface Lines {
  /** ...where one asks them for a joust, */
  asks: string;
  /** what they call before each of the passes, */
  before: readonly [string, string, string];
  /** and when it is over: `down` after a fall (theirs, if they have lost, and else the player's), `up` when both are in the saddle still */
  after: Readonly<Record<Outcome, Readonly<Record<'down' | 'up', readonly string[]>>>>;
  /** ...when the player leaves before that, and when they build where the horses run */
  left: string;
  built: string;
}

export interface Opponent {
  id: string;
  /** as he is called in a sentence, and what he is */
  name: string;
  what: string;
  look: FigureLook;
  /** the model of his horse, and whose arms are on his shield, if they are not the lion's */
  horse: string;
  crest?: 'bull';
  /** how fast he gallops (metres a second), and how well he aims */
  top: number;
  skill: Skill;
  /** what a joust against him is worth, beside one against Richard */
  worth: number;
  says: Lines;
}

/** He is at his post there when he does not ride (his `id` is the resident's, data/cast/court.ts). His own horse he lends to the
 *  player, and rides another one. */
export const RICHARD: Opponent = {
  id: 'richard', name: 'Richard', what: 'master-at-arms', look: originalLook('Richard', 'minifigrichardstrong01'), horse: 'l7339211',
  top: 9, skill: { hits: 0.8, chest: 0.32, square: 0.07 }, worth: 1,
  says: {
    asks: 'You ride three passes against him, with a rail between the two of you. His shield is worth one point and his chest two. Hit him squarely, and he falls. Whoever falls has lost.',
    before: ['Aim well, and keep your shield up if you are afraid of the sand. Ready?', 'Again! This time I will have you.', 'The last one. Show me what you can do!'],
    after: {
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
    },
    left: 'As you like. My lance will not run away.',
    built: 'Whoa! You cannot build here while we ride. Another time, then.',
  },
};

/** Two of Cedric's men, who come to the lists on a feast day (tilt/feastDay.ts): the one is easily beaten, the other is not. */
export const WEEZIL: Opponent = {
  id: 'weezil', name: 'Weezil', what: "one of Cedric's men", look: originalLook('Weezil', 'minifigweezil00'), horse: 'l7339231', crest: 'bull',
  top: 8, skill: { hits: 0.6, chest: 0.18, square: 0.02 }, worth: 0.5,
  says: {
    asks: 'Richard says that everybody may ride here on a feast day. Nobody has said that I have to win. Will you ride against me? Three passes, and not too hard, please.',
    before: ['Is your lance longer than mine? It looks longer.', 'I had my eyes shut. This time I will open one of them.', 'The last one. After that I will tell everybody that I won.'],
    after: {
      won: {
        down: ['I meant to do that. The sand looked so comfortable.', 'Please tell Cedric that there were two of you.'],
        up: ['You have won, and I am still on my horse. I call that a good day.', 'Beaten again. My horse says that it knew from the start.'],
      },
      even: {
        down: ['You were down, and I was down. Shall we say that I won?'],
        up: ['Even, with me? One of us has to practice more, and I am afraid that it is you.'],
      },
      lost: {
        down: ['I won? I won! Please say that somebody saw it!', 'You were down there, and I have won! I want to remember this.'],
        up: ['I have more points than you! Nobody at the camp will believe me.'],
      },
    },
    left: 'You are leaving? Then I have won. I think. Have I won?',
    built: 'You cannot build there! I was about to win!',
  },
};
export const GILBERT: Opponent = {
  id: 'gilbert', name: 'Gilbert the Bad', what: "one of Cedric's men", look: originalLook('Gilbert the Bad', 'minifiggilbertbad01'), horse: 'l7339232', crest: 'bull',
  top: 10, skill: { hits: 0.9, chest: 0.45, square: 0.12 }, worth: 1.5,
  says: {
    asks: 'You can leave your weapon where it is. On a feast day I do not rob anybody. I only throw them from their horses. Three passes, and I seldom miss. Do you dare?',
    before: ['Take a good look at the sand. You will soon be lying in it.', 'Are you still up there? I can see to that.', 'The last one. Hold on to something!'],
    after: {
      won: {
        down: ['So that is what it tastes like down there. Do not tell my men.', 'You hit like a battering ram, and I know battering rams.'],
        up: ['More points than Gilbert the Bad! I will say that I cannot count.', 'You have won. Enjoy it. When the feast is over, I am bad again.'],
      },
      even: {
        down: ['Both of us in the sand. I would laugh if I could breathe.'],
        up: ['Even. I do not like even. We will do this again.'],
      },
      lost: {
        down: ['Down you went! Somebody bring a broom!', 'I told you about the sand.'],
        up: ['You are still up there, and you have lost all the same. I like it that way.'],
      },
    },
    left: 'Run along. I would have thrown you anyway.',
    built: 'Who builds in the middle of a joust? Even I would not do that.',
  },
};
export const RIVALS: readonly Opponent[] = [WEEZIL, GILBERT];
export const OPPONENTS: readonly Opponent[] = [RICHARD, ...RIVALS];

/** how fast Richard's steed gallops with the player on it */
export const STEEDS_TOP = 9;

/** what comes of a joust against Richard: gold, practice in combat, and standing with whom one rode against */
const PRIZES: Readonly<Record<Outcome, { gold: number; xp: number; standing: number }>> = {
  won: { gold: 40, xp: 90, standing: 12 },
  even: { gold: 20, xp: 60, standing: 8 },
  lost: { gold: 0, xp: 35, standing: 5 },
};
/** ...and against somebody else */
export function prizeFor(outcome: Outcome, { worth }: Opponent): { gold: number; xp: number; standing: number } {
  const { gold, xp, standing } = PRIZES[outcome];
  return { gold: Math.round(gold * worth), xp: Math.round(xp * worth), standing };
}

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
