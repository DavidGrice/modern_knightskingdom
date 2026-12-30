// What is said about the lists on a feast day by those who look on (game/tilt/feastDay.ts), and at the feast by whoever is on
// their way there. What the riders say is in tilt.ts.
import { saying, type Saying } from './villageTalk';
import type { Outcome } from '../tilt/rules';

const BUN = saying('I have put a bun on you. If you lose, I will have to watch somebody else eat it.', 'I will do what I can for your bun.', 'It is a very good bun. I only tell you so that you know.', 'bread');
/** what whoever has come from elsewhere has to say on their bench, */
export const WATCHERS_SAY: readonly Saying[] = [
  saying('I always sit where one can hear the lances. One is only hit now and then.', 'Is it dangerous here?', 'Not since they gave me the helmet. I have left it at home.', 'helm'),
  saying('My cousin rode here once. He says that he fell off with great dignity.', 'What did the others say?', 'They said that he fell off.', 'horse'),
  BUN,
  saying('They say that the lance is the hard part. I think that the hard part is not to fall off.', 'You are not wrong.', 'I hardly ever am, down here on the bench.', 'spear'),
  saying('I came for the horses. The people on them are only in the way.', 'They mean well.', 'So do the horses, and they do not shout.', 'horse'),
  saying('Hit him in the middle, and he falls. It looks quite easy from here.', 'Would you like to try it?', 'No, thank you. Somebody has to sit here and know better.', 'eye'),
  saying('I was here before the benches. I helped to carry them, and then I took the best seat.', 'You have earned it.', 'That is what I told the others. They are still looking for me.', 'bench'),
];
/** ...at the barrels, */
export const AT_THE_BARREL: readonly Saying[] = [
  saying('One sees the horses best from here. One also sees the barrel best from here.', 'Which of the two did you come for?', 'I came for the horses. The barrel was a surprise.', 'horse'),
  saying('My friend here says that one must not ride with a full cup. So we empty them first.', 'And then you ride?', 'Then we stand here and talk about it.', 'spear'),
];
/** ...and whoever has come from the player's own homestead */
export const OWN_SAY: readonly Saying[] = [
  saying('I have taken the day off. I told my work that I would be back, and it did not mind.', 'Enjoy the day.', 'I do. It is much quieter when you do not have to fix anything.', 'star'),
  saying('I have come to see you ride. Nobody has bet against you. Well, nobody has said so.', 'Who has?', 'I have forgotten the name. It was mine.', 'coin'),
  saying('A feast is good, and this is even better. Here I do not have to wash the cups.', 'I am glad that you came.', 'So am I. Wave to me from the horse!', 'hand'),
  saying('If you fall, fall to this side. From here I can come and pick you up.', 'I hope that I will stay up there.', 'So do I. I have my good shoes on.', 'boot'),
];
/** who of them can only be for the player, or for whoever rides against him, after what they say; the others are for either */
export const SIDES: ReadonlyMap<Saying, 'mine' | 'his'> = new Map([[BUN, 'mine'], [OWN_SAY[1], 'his'], [OWN_SAY[2], 'mine'], [OWN_SAY[3], 'mine']]);
/** What each of them speaks of first who has seen the player ride against somebody: the first is for the player's own friends and
 *  the last for whoever looked after the other one. `thrown`: the player has lost by a fall. */
const LUCKY = (foe: string) => saying(`${foe} was lucky. That is what I tell everybody who asks.`, 'Thank you.', 'Nobody has asked yet, but I am ready.', 'hand');
export const SEEN: Readonly<Record<Outcome | 'thrown', readonly ((foe: string) => Saying)[]>> = {
  won: [
    (foe) => saying(`You have beaten ${foe}! I shouted so loud that I have lost my voice.`, 'I can still hear you.', 'That is the other one. I keep it for feast days.', 'crown'),
    (foe) => saying(`I saw it all! Well, I had my hands before my eyes, but between two fingers I saw you beat ${foe}.`, 'Did you like it?', 'Very much. Next time I will use three fingers.', 'eye'),
  ],
  even: [
    (foe) => saying(`Neither you nor ${foe} has won. I do not know whom to be glad for.`, 'Be glad for the horses.', 'I will! They ran very well, both of them.', 'horse'),
  ],
  lost: [
    LUCKY,
    () => saying('Never mind. You sat on that horse as if you had always been there.', 'And the lance?', 'The lance looked as if it had always been somewhere else.', 'horse'),
  ],
  thrown: [
    LUCKY,
    () => saying('Never mind. You sat on that horse as if you had always been there.', 'And after that?', 'After that you had more time to look at the sky.', 'sun'),
  ],
};

/** what one of them calls as the two set off, and at what comes of it */
export const SHOUTS = {
  off: ['There they go!', 'Hold on tight!', 'Ride! Ride!'],
  /** he falls; the player does; both do */
  he: ['He is down! He is down!', 'Did you see that? Straight off his horse!'],
  player: ['Oh no! Is anybody hurt?', 'I cannot look! Tell me when they are up again.'],
  both: ['Both of them! Whose horse is whose now?'],
  /** the player's lance has landed; it has not, and his has landed on their chest, or on their shield (whether another pass
   *  comes or not) */
  hit: ['A hit! A very good hit!', 'Yes! Right on him!'],
  taken: ['Ouch! I felt that up here.', 'Oh dear! That will be blue tomorrow.'],
  held: ['Well held!', 'That shield has earned its supper.'],
  /** both have missed */
  missed: ['Nobody? Nobody at all?', 'My grandmother hits more than that!'],
} as const;

/** what a guest at the player's feast has to tell besides, and what the last of them says instead of any other farewell */
export const OF_THE_LISTS: Saying = saying(
  'They have set up benches at the Tourney Grounds, for today and the next two days. Richard is looking for somebody to ride against.', 'Perhaps I will.',
  'Do! I would ride myself, but my horse has to agree first.', 'spear',
);
export const TO_THE_LISTS = 'Thank you for the food! There is a joust to be had at the Tourney Grounds. Richard is waiting for you!';
