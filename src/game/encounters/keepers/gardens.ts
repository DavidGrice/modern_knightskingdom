// Who is to be found in the Queen's Gardens. By night nobody but the warden is there, and in heavy rain only who works there.
import { saying } from '../../data/villageTalk';
import { worldEnv } from '../../env';
import { KIND_FIGURE } from '../../data/enemies';
import { EAST, NORTH, SOUTH, WEST, yawTo } from '../../facing';
import { doorOf, mazeOf } from '../../gardens/maze';
import { BOARD, FOUNTAIN, GROUNDS, MAZE, METRES, TERRACE } from '../../gardens/plan';
import { mazeDay } from '../../gardens/today';
import { BRICK } from '../../brickwork/lay';
import { SEAT } from '../../brickwork/things';
import { living } from '../../chess/board';
import { worthOf, type Strength } from '../../chess/opponent';
import { beginGame, WYSTAN } from '../../chess/yours';
import { useGameStore } from '../../store/gameStore';
import { capital } from '@/lib/words';
import { hail } from '../now';
import { lookOf } from '../people';
import type { Pages } from '../talk';
import type { Choice, Page } from '../types';
import type { Keeper, Stop } from './types';

const byDay = (): boolean => worldEnv.night < 0.5;
const inFairWeather = (): boolean => byDay() && worldEnv.rain < 0.5;
/** (nobody goes home in the middle of a game against somebody else, only because he gets wet) */
const whilePlaying = (): boolean => inFairWeather() || (byDay() && !!living.board?.yours);

/** in a round about the fountain, so many studs from its middle, at each eighth of it */
const roundTheFountain = (far: number): Stop[] => Array.from({ length: 8 }, (_, i): Stop => {
  const turn = i * Math.PI / 4;
  return { x: FOUNTAIN.x + Math.sin(turn) * far, z: FOUNTAIN.z + Math.cos(turn) * far, yaw: turn, stays: i % 3 ? 0 : 5 };
});

const leave: Choice = { words: 'Good day to you.', mark: 'hand' };

const warden = (): Pages => ({
  hail: () => ({
    words: `${hail()}. The Queen's Gardens are open to everybody, by day and by night. The gardeners go to bed. The maze does not.`,
    choices: [{ words: 'What is there to see?', mark: 'eye', does: () => 'see' }, leave],
  }),
  see: () => ({
    words: 'To the left is the maze, with King Leo in the middle of it. To the right is the Queen\'s chessboard, and its pieces are people. Straight on is the terrace. From up there one sees both, and nobody up there is lost.',
    choices: [leave],
  }),
});

const SIDES = ['north', 'east', 'south', 'west'] as const;

/** The head gardener, before the maze: what it is about, how one finds the way, and what the Queen gives to whoever has. */
function headGardener(): Pages {
  const { places, dayCount, takeThanks } = useGameStore.getState(), today = mazeDay(dayCount), isDown = places.maze === today;
  const ask: Choice[] = isDown ? [] : [
    { words: 'How does one find the King?', mark: 'crown', does: () => 'how' },
    { words: 'Have you any advice for today?', mark: 'eye', does: () => 'today' },
  ];
  const thank = () => { takeThanks(); };
  return {
    hail: () => (places.maze > places.thanked ? {
      words: 'You found the King! The Queen has left a purse with me for whoever does. The flowers are from my own bed, so be kind to them.',
      choices: [{ words: 'Thank you.', mark: 'coin', does: thank }],
      leave: thank,
    } : {
      words: isDown ? 'You have found the King, and the hedges have made way for you. Come back another day, and it is another maze.'
        : places.maze < 0 ? `${hail()}. This is the Queen's maze. Every morning it is another one, and nobody has ever seen me do it. King Leo stands in the middle, in stone. For whoever finds him, the Queen has left a purse with me.`
          : 'Back again? So is the maze, and it is another one. The King is still in the middle. He does not move much.',
      choices: [...ask, leave],
    }),
    how: () => ({
      words: 'Put your left hand on the hedge as you go in, and never take it off again. It is not the shortest way, but it gets everybody there. Once you have found him, some of the hedges sink into the ground and let you out.',
      choices: [...ask.slice(1), leave],
    }),
    today: () => ({
      words: `I had a look from the terrace this morning. The King stands in a room of his own, and its only door is on the ${SIDES[doorOf(mazeOf(today))]} side. You did not hear that from me.`,
      choices: [...ask.slice(0, 1), leave],
    }),
  };
}

function callOfTheGardener(): string | null {
  const { places, dayCount } = useGameStore.getState();
  if (places.maze > places.thanked) return 'There you are! I have something for you.';
  return places.maze === mazeDay(dayCount) ? null : 'Come and find the King!';
}

/** so many of a side, in a chess player's mouth */
const MANY = ['nobody', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
/** as good as even; and where it is as good as over (hundredths of a pawn) */
const EVEN = 120, OVER = 700;

/** How the game stands that is being played just now (chess/board.ts), as he tells it who plays both sides of it, or one of them
 *  against the player. */
function howItStands(): string {
  const { board } = living;
  if (!board || board.isBeginning) return 'Ask me again when they stand on their squares.';
  const { match: { deeds, position, turn, end }, over } = board, yours = over ? over.yours : board.yours, ahead = worthOf(position) * (turn === 'white' ? 1 : -1);
  if (over ?? end) {
    const { winner } = (over ?? end)!;
    if (yours) return !winner ? 'Nobody. We are both too clever for each other.' : winner === yours.side ? 'You have. Do not look so surprised, or I will be as well.' : 'I have. But you made me sit up straight, and that is rare.';
    return winner ? `That one is over. ${capital(winner)} has won, and I had it coming.` : 'That one is over, and nobody has won it. I shook my own hand.';
  }
  if (!deeds.length) return yours ? 'Nobody yet. It has only just begun, and I already like it.' : 'Nobody yet. They have only just taken their places, and both of me are full of hope.';
  const lost = (side: 'white' | 'black') => MANY[board.lost(side)];
  if (yours) {
    const his = yours.side === 'white' ? 'black' : 'white', taken = `You have lost ${lost(yours.side)} and I have lost ${lost(his)}.`, forYou = yours.side === 'white' ? ahead : -ahead;
    if (Math.abs(forYou) < EVEN) return `Nobody. ${taken} I would not change places with you, and you should not change with me.`;
    return forYou > OVER ? `You are, and by a good deal. ${taken} I shall look at the sky for a while.` : forYou > 0 ? `You are, I think. ${taken} I had hoped that you would not notice.`
      : forYou < -OVER ? `I am, and by a good deal. ${taken} But I have thrown away better games than this one.` : `I am, I think. ${taken} But I have thought so before.`;
  }
  const taken = `White has lost ${lost('white')} and black ${lost('black')}.`;
  if (Math.abs(ahead) < EVEN) return `Nobody. ${taken} Both of me are quite pleased with it.`;
  const [better, worse] = ahead > 0 ? ['White', 'Black'] : ['Black', 'White'];
  return Math.abs(ahead) > OVER ? `${better}, and by a good deal. ${taken} I am sorry for the other one of me.` : `${better}, I think. ${taken} ${worse} has not noticed yet, and I am not going to tell him.`;
}

/** Old Wystan, on his bench at the head of the living chessboard: a game against him, how the one stands that is on, and who the
 *  people are who play it. */
function chessPlayer(): Pages {
  const { board } = living, yours = board?.yours, { beaten } = useGameStore.getState().places;
  const who: Choice = { words: 'Who is winning?', mark: 'crown', does: () => 'who' }, about: Choice = { words: 'Tell me about these people.', mark: 'people', does: () => 'about' };
  const fight: Choice = { words: 'Does nobody get hurt?', mark: 'swords', does: () => 'fight' }, night: Choice = { words: 'Do they stand here all day?', mark: 'moon', does: () => 'night' };
  const isBeginning = !!board?.isBeginning, isOn = !!yours && (isBeginning || !(board.over || board.match.end || board.hasGivenUp));
  const ask: Choice[] = isOn ? [{ words: 'How do I send them?', mark: 'eye', does: () => 'how' }, who, ...(isBeginning ? [] : [{ words: 'I give up.', mark: 'flag' as const, does: () => 'giveUp' }])]
    : yours ? [who, about] : [{ words: 'I would like to play against you.', mark: 'sword', does: () => 'play' }, who, about];
  const asks = (against: Strength): Choice => ({ words: `Like a ${against}.`, mark: ({ page: 'boot', squire: 'shield', knight: 'helm' } as const)[against], does: () => against });
  const sides = (against: Strength): [string, () => Page] => [against, () => ({
    words: `${{ page: 'Like a page, then. I will look at the sky a good deal, and overlook half of what you do.', squire: 'Like a squire, then. I will look a few moves ahead, and hum.', knight: 'Like a knight, then. I will take my hat off for this, so that nothing is in the way of my head.' }[against]} Which side is to be yours? White begins.`,
    choices: (['white', 'black'] as const).map((side): Choice => ({ words: `${capital(side)}.`, mark: side === 'white' ? 'sun' : 'moon', does: () => { beginGame(side, against); return 'begins'; } })).concat(leave),
  })];
  return {
    hail: () => ({
      words: isBeginning ? 'They are on their way to their places. I am already thinking about where to send them.' : isOn ? (board!.isYourMove ? 'It is your move. Take your time. I have been sitting here for years.' : 'Look at them go! In a moment I will know whether that was clever of me.')
        : yours ? 'What a game! Let them finish, and then we can talk about another one.'
          : beaten.length ? `${hail()}. There is the one who has beaten me! I have thought about it every day since then. Shall I have another go at you?`
            : `${hail()}. The Queen looked for thirty-two people who will stand where they are told, and she has found them. I play this game against myself, and they are good enough to walk it for me.`,
      choices: [...ask, leave],
    }),
    who: () => ({ words: howItStands(), choices: [...ask.filter((one) => one !== who), leave] }),
    about: () => ({ words: 'They were bakers and shepherds before. Now they are bishops and kings, and all of them walk a little more upright. What would you like to know?', choices: [fight, night, leave] }),
    fight: () => ({
      words: 'Not one of them. Whoever is struck down gets up again, and sees the rest of it from beside the board. And nobody lifts a hand against a queen. One bows to her, and she goes.',
      choices: [night, leave],
    }),
    night: () => ({
      words: 'All day, and in the rain too, when I have long gone home. By night they sit down on their squares and sleep there, so that nobody forgets in the morning where he was.',
      choices: [fight, leave],
    }),
    play: () => ({
      words: `Against somebody else? I had almost forgotten that one can do that. How well shall I play? ${beaten.length < 3 ? 'There is a purse beside me on the bench for each, for the first time that you beat me.' : 'You have beaten all three of me already, so this one is for the honor.'}`,
      choices: [...(['page', 'squire', 'knight'] as const).map(asks), leave],
    }),
    ...Object.fromEntries((['page', 'squire', 'knight'] as const).map(sides)),
    begins: () => ({ words: 'Good! They go to their places now. Stay here in the court, look at the board, and tell your people where to go. I do the same from here. If you have to leave, they will remember how it stood.', choices: [leave] }),
    how: () => ({ words: 'Stay here in the court and look at the board when it is your move. Choose somebody of yours, and then the square they are to go to. They will walk it for you.', choices: [...ask.slice(1), leave] }),
    giveUp: () => ({
      words: 'Already? I have seen worse turn out well. If you say so, your king lies down, and the game is mine.',
      choices: [{ words: 'No, I play on.', mark: 'shield' }, { words: 'Yes, I give up.', mark: 'flag', does: () => { living.board?.giveUp(); } }],
    }),
  };
}

/** the two lanes between the three rows of the orchard */
const LANES = [99, 121];
/** towards those who come from the fountain */
const SOUTHEAST = yawTo({ x: 0, z: 0 }, { x: 1, z: 1 });

export const IN_THE_GARDENS: readonly Keeper[] = [
  {
    name: 'Sir Godfrey', what: 'the warden of the gate', look: { ...KIND_FIGURE.royal, name: 'Sir Godfrey' }, arms: { weapon: 'halberd', shield: false },
    at: [{ x: -6, z: GROUNDS.z + GROUNDS.d - 9, yaw: SOUTH }], calls: "Welcome to the Queen's Gardens!", pages: warden,
  },
  {
    name: 'Dame Linnet', what: 'the head gardener', look: lookOf('Dame Linnet', 'bright', true), when: byDay,
    at: [{ x: MAZE.x + 5, z: MAZE.z + 74, yaw: SOUTHEAST }], calls: callOfTheGardener, pages: headGardener,
  },
  {
    name: 'Perkin', what: 'a gardener', look: lookOf('Perkin', 'plain', false), when: byDay,
    at: [{ x: 10, z: 6, yaw: EAST, stays: 24 }, { x: 10, z: -16, yaw: EAST, stays: 18 }], habit: { clip: 'anim_r_search', lasts: 4, rests: [1, 5] },
    says: [
      saying("The flowers are in the King's colors. The bees have no opinion on it, but the Queen was very pleased.", 'They are lovely.', 'Thank you. The red ones need to hear that most. The yellow ones know.', 'herb'),
      saying('I count the flowers every morning. By the time I am done, some of them are new, and I may begin again.', 'How many are there?', 'All of them.', 'herb'),
    ],
  },
  {
    name: 'Lady Amabel', what: 'out for a walk', look: lookOf('Lady Amabel', 'bright', true), when: inFairWeather, at: roundTheFountain(23),
    says: [
      saying('I walk around the fountain every day. My physician calls it exercise. I call it looking at the fountain.', 'It is a fine fountain.', 'It is. I have been around it more often than I can count, and it has not once looked the same.'),
      saying('I went into the maze once and found the King. He was no help at all.', 'What did you ask him?', 'What time it was. He only looked very noble.', 'crown'),
    ],
  },
  {
    name: 'Master Fulk', what: 'a poet', look: lookOf('Master Fulk', 'pilgrim', false), when: inFairWeather, habit: { clip: 'anim_r_think', lasts: 4, rests: [2, 5] },
    at: [
      { x: -28, z: LANES[0], stays: 0 }, { x: -85, z: LANES[0], yaw: NORTH, stays: 14 }, { x: -146, z: LANES[0], stays: 0 },
      { x: -146, z: LANES[1], stays: 0 }, { x: -62, z: LANES[1], yaw: SOUTH, stays: 14 }, { x: -28, z: LANES[1], stays: 0 },
    ],
    says: [
      saying('I am writing a poem about these trees. Nothing rhymes with blossom, so it has had one line for a year now.', 'Write about something else.', 'I tried the hedge. It rhymes with edge, and that was the whole poem.', 'quill'),
      saying('A poet needs a quiet place to think in. So far I have thought of lunch.', 'That is a beginning.', 'It is a very good one. I only fear that it will be over too soon, like all beauty.', 'quill'),
    ],
  },
  {
    name: WYSTAN, what: 'a chess player', look: lookOf(WYSTAN, 'pilgrim', false), when: whilePlaying, seat: SEAT * METRES.plate, habit: { clip: 'anim_r_think', lasts: 4, rests: [3, 9] },
    at: [{ x: BOARD.x, z: BOARD.z - 43, yaw: SOUTH }],
    calls: 'Sit down and watch! It is about to become clever.', pages: chessPlayer,
  },
  {
    name: 'Elinor', what: 'here for the view', look: lookOf('Elinor', 'bright', true), when: inFairWeather,
    at: [{ x: TERRACE.x + 3, z: TERRACE.z + 24, yaw: WEST, high: (TERRACE.high * BRICK + 1) * METRES.plate }],
    says: [
      saying('From up here one sees the King over all the hedges. It looks quite easy to get to him.', 'Have you tried it?', 'Twice. The hedges are a good deal taller when one stands beside them.', 'eye'),
      saying('One sees the whole chessboard from here. I am always for the pawns.', 'Do they ever win?', 'They think so every time they get to the other side. Then they are a queen, and have forgotten all about us.', 'crown'),
      saying('My brother went into the maze in his best hat and came out without it.', 'Can you see it from up here?', 'No. I have looked at the King very closely, but he is not wearing it.', 'crown'),
    ],
  },
];
