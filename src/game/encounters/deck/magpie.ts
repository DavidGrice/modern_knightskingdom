// The Magpie: a highwaywoman whom one meets more than once. She takes a third and leaves two, she bows first, and she would
// rather cross blades with somebody worth it than rob ten who are not. Three meetings, some days apart, and the last is the
// player's to decide: a friend on the road, a neighbor, or a prisoner of the crown.
//
// What is remembered of her: `magpie` (the day of the first meeting, or of the last that led nowhere), `magpieFell` (she
// lost a fight to them), `magpieSaved`, and at the end `magpieFriend` (and `magpieHome`, if she lives with them) or
// `magpieTaken`.
import { useGameStore } from '../../store/gameStore';
import { hail } from '../now';
import { MAGPIE } from '../people';
import { HURRY } from '../scene';
import type { Choice, Meeting, Now } from '../types';
import { demandOf, rescue } from './robbers';
import { roadEntry } from '../../data/road';

/** days from one meeting with her to the next */
const APART = 3;
/** a third, but never more than so much */
const MOST = 90, thirdOf = (gold: number): number => demandOf(gold, 1 / 3, 1, MOST);
const SHE = { name: 'the Magpie', what: 'robs with good manners', look: MAGPIE };
const SWORD = { weapon: 'sword', shield: false } as const;

const done = ({ road: { notes } }: Now): boolean => notes.magpieFriend !== undefined || notes.magpieTaken !== undefined;
const ready = (now: Now): boolean => !done(now) && now.day - (now.road.notes.magpie ?? Infinity) >= APART;

export const magpieFirst: Meeting = {
  id: 'magpieFirst', tone: 'tense', rest: 1, // (whoever only rode past her has not met her: she tries again)
  chance: (now) => (now.road.notes.magpie === undefined && !done(now) && now.gold >= 40 && now.rank >= 1 ? 1.4 : 0),
  begin(s) {
    const she = s.person({ ...SHE, arms: SWORD });
    let named: number | undefined;
    const third = () => (named ??= thirdOf(s.now.gold)), exact = () => (third() < MOST ? 'A third, to the coin.' : 'Ninety, and not a coin more.');
    let state: 'waiting' | 'coming' | 'asks' | 'asked' | 'duel' | 'over' = 'waiting';
    const go = (words: string) => { state = 'over'; s.say(she, words); s.leave(she, HURRY); };
    const duel = () => { if (state === 'duel') return; state = 'duel'; s.note('magpie'); s.fight([she], { strength: 1.7 }); };
    const pay = () => {
      s.note('magpie');
      s.note('robbed');
      s.tell(`The Magpie takes ${s.rob({ gold: third() })} gold, and counts it twice.`, false, 'coin');
      s.gesture(she, 'anim_r_acknowledge', 1.5);
      go('To the coin. You see? I am an honest woman, up to a point.');
    };
    return {
      pages: {
        bow: () => ({
          words: `${hail()}, ${s.now.name}. They call me the Magpie. I take a third. Not half, I am no tax. A third, so that you are still worth robbing next year. ${third() < MOST ? `That makes ${third()} gold.` : `Of yours I could not carry a third, so let us say ${MOST} gold and speak no more of it.`}`,
          choices: [
            { words: `${third() < MOST ? 'A third' : `${MOST} gold`}, then. Here.`, mark: 'coin', does: pay },
            { words: 'And if I say no?', mark: 'sword', does: () => 'no' },
          ],
          leave: () => { s.note('magpie'); go('Speechless! I have that effect. Another time, then. I never rob anybody who is not listening.'); },
        }),
        no: () => ({
          words: 'Then we cross blades, you and I and nobody else, until one of us sits down in the road. It is ever so long since anybody said no. I have missed it.',
          choices: [
            { words: 'Then draw.', mark: 'swords', does: duel },
            { words: 'On second thoughts, that is fair.', mark: 'coin', does: pay },
          ],
          leave: () => { s.note('magpie'); go('Think it over. I am on the road most days.'); },
        }),
      },
      each: () => {
        if (!s.free) return;
        if (state === 'waiting' && s.far(she) < 20) {
          state = 'coming';
          s.gesture(she, 'anim_r_regalwave', 1.8);
          s.say(she, 'Do not be alarmed! That comes later!');
          s.comeUp(she, HURRY, 3, 16, () => { state = 'asks'; }, () => go('Such a hurry! Then I shall rob somebody who has time for it.'));
        } else if (state === 'asks') {
          state = 'asked';
          if (third()) s.open(she, 'bow');
          else { s.note('magpie'); go('Not one coin on you? Then it is I who should give you something. Good advice: do not carry it all in one purse. Another time!'); }
        }
      },
      struck: duel,
      after: ({ felled }) => {
        if (felled) { s.note('magpieFell'); s.give({ gold: 25 }); s.tell('The Magpie has lost her head, an arm and 25 gold. You have the feeling that she will be back for two of them.', true, 'sword'); }
        else s.tell('The Magpie bows, and is gone between the trees.', true, 'star');
        s.end();
      },
      // (knocked out by her, one wakes up with two thirds of one's gold: she keeps to her price)
      fallen: () => { const gold = s.helpThemselves(third()); if (gold) { s.note('robbed'); s.tell(`The Magpie took ${gold} gold. ${exact()}`, false, 'coin'); } },
    };
  },
};

export const magpieHeld: Meeting = {
  id: 'magpieHeld', tone: 'tense', rest: 1,
  chance: (now) => (ready(now) && now.road.notes.magpieSaved === undefined ? 3 : 0),
  begin(s) {
    const she = s.person({ ...SHE, what: 'having a bad day', held: 'handsUp' }, s.at, s.spot(3));
    const fell = s.now.road.notes.magpieFell !== undefined;
    const part = () => { s.note('magpieSaved'); s.note('magpie'); s.gesture(she, 'anim_r_regalwave', 2); s.leave(she, HURRY); s.end(); };
    return rescue(s, {
      held: she, thugs: 2,
      busy: 'This one works our road, takes a third and says thank you. A third! People are starting to expect it. We are here to talk to her about the name of the trade.',
      leftThem: () => s.note('magpie'),
      thanks: () => ({
        words: `${fell ? 'You! Do you know how long it takes to find one’s own left arm? Two days. It was in a tree.' : 'You! Of all the people I have bowed to on this road, you are easily the best.'} I had it all in hand, of course. Both hands, as you saw. Here. That is what I have left of this month. No, take it. I do not like to owe.`,
        choices: [
          { words: 'Then we are even.', mark: 'coin', does: () => { s.give({ gold: 45 }); s.tell('The Magpie gives you 45 gold, and it is hard for her.', true, 'coin'); part(); } },
          { words: 'Give it back to those you took it from.', mark: 'hand', does: () => { s.note('kind'); return 'back'; } },
        ],
        leave: part,
      }),
    }, {
      back: () => ({ words: 'To all of them? By name? You have no idea what you are asking. There is a tailor in it who will want interest. Oh, very well. You are a terrible influence.', choices: [{ words: 'So I am told.', mark: 'star' }], leave: part }),
    });
  },
};

export const magpieLast: Meeting = {
  id: 'magpieLast', tone: 'calm', rest: 2,
  chance: (now) => (ready(now) && now.road.notes.magpieSaved !== undefined ? 4 : 0),
  begin(s) {
    const she = s.person({ ...SHE, what: 'deep in thought' }), store = useGameStore.getState;
    s.stand(she, { clip: 'anim_r_think' });
    s.offer(she, 'Talk to the Magpie', 'thoughts');
    let called = false;
    const later = () => { s.note('magpie'); s.say(she, 'Think it over. I have to, too.'); s.leave(she); s.end(); };
    const friend = (words: string) => { s.note('magpieFriend'); s.gesture(she, 'anim_r_regalwave', 2.2); s.say(she, words); s.end(); };
    return {
      each: () => {
        if (called || s.far(she) > 15) return;
        called = true;
        s.say(she, `${s.now.name}! Keep your purse where it is. I am not working today.`);
      },
      pages: {
        thoughts: () => {
          const home: Choice[] = s.now.room ? [{ words: 'There is a bed for you at my homestead.', mark: 'keep', does: () => {
            const { name: _, ...look } = MAGPIE;
            if (!store().takeInTraveler('Magpie', look, s.world === null ? she : roadEntry())) return undefined;
            friend('A bed of my own! I shall have to learn to knock.');
            s.note('magpieHome');
            if (s.world === null) s.vanish(she);
            return undefined;
          } }] : [];
          return {
            words: 'I have been doing sums. What I took, what I kept, and what I ate alone in the rain. It does not come out right, whichever way I hold it. You are the only one I know with a straight answer in them. What does a person do who can only do this?',
            choices: [
              ...home,
              { words: 'Watch over this road, and let nobody rob my friends.', mark: 'shield', does: () => { friend('A road of my own, to keep safe. Now that is stealing the whole trade at one go. Done!'); s.leave(she); } },
              // (the crown pays nobody who has sworn to the Bull)
              ...(s.now.outlawed ? [] : [{ words: 'A person gives herself up. The King’s knights are near.', mark: 'gate', does: () => 'sure' } as const]),
            ],
            leave: later,
          };
        },
        sure: () => ({
          words: 'Oh. I had hoped you would say something else. But I did ask, and I said a straight answer.',
          choices: [
            { words: 'Take her to the King’s knights.', mark: 'gate', does: () => {
              s.note('magpieTaken');
              s.give({ gold: 80 });
              s.tell('The crown pays you 80 gold for the Magpie. She walks ahead of you to the knights by herself.', true, 'crown');
              store().shiftAllegiance(8, 'You handed the Magpie to the crown');
              s.leave(she); s.end();
            } },
            { words: 'No. Forget that I said it.', mark: 'close', does: () => 'thoughts' },
          ],
          leave: later,
        }),
      },
    };
  },
};
