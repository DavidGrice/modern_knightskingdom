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
import { worthOf } from '../../chess/opponent';
import { useGameStore } from '../../store/gameStore';
import { capital } from '@/lib/words';
import { hail } from '../now';
import { lookOf } from '../people';
import type { Pages } from '../talk';
import type { Choice } from '../types';
import type { Keeper, Stop } from './types';

const byDay = (): boolean => worldEnv.night < 0.5;
const inFairWeather = (): boolean => byDay() && worldEnv.rain < 0.5;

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

/** How the game stands that is being played just now (chess/board.ts), as whoever plays both sides of it tells it. */
function howItStands(): string {
  const { board } = living;
  if (!board) return 'Ask me again when they stand on their squares.';
  const { match: { deeds, position, turn, end } } = board, over = board.over ?? end, ahead = worthOf(position) * (turn === 'white' ? 1 : -1);
  if (over) return over.winner ? `That one is over. ${capital(over.winner)} has won, and I had it coming.` : 'That one is over, and nobody has won it. I shook my own hand.';
  if (!deeds.length) return 'Nobody yet. They have only just taken their places, and both of me are full of hope.';
  const [white, black] = (['white', 'black'] as const).map((side) => MANY[board.lost(side)]), taken = `White has lost ${white} and black ${black}.`;
  if (Math.abs(ahead) < EVEN) return `Nobody. ${taken} Both of me are quite pleased with it.`;
  const [better, worse] = ahead > 0 ? ['White', 'Black'] : ['Black', 'White'];
  return Math.abs(ahead) > OVER ? `${better}, and by a good deal. ${taken} I am sorry for the other one of me.` : `${better}, I think. ${taken} ${worse} has not noticed yet, and I am not going to tell him.`;
}

/** Old Wystan, on his bench at the head of the living chessboard. */
function chessPlayer(): Pages {
  const ask: Choice[] = [
    { words: 'Who is winning?', mark: 'crown', does: () => 'who' },
    { words: 'Does nobody get hurt?', mark: 'swords', does: () => 'fight' },
    { words: 'Do they stand here all day?', mark: 'moon', does: () => 'night' },
  ];
  const but = (one: number): Choice[] => [...ask.filter((_, i) => i !== one), leave];
  return {
    hail: () => ({
      words: `${hail()}. The Queen looked for thirty-two people who will stand where they are told, and she has found them. I play this game against myself, and they are good enough to walk it for me.`,
      choices: ask,
    }),
    who: () => ({ words: howItStands(), choices: but(0) }),
    fight: () => ({
      words: 'Not one of them. Whoever is struck down gets up again, and sees the rest of it from beside the board. And nobody lifts a hand against a queen. One bows to her, and she goes.',
      choices: but(1),
    }),
    night: () => ({
      words: 'All day, and in the rain too, when I have long gone home. By night they sit down on their squares and sleep there, so that nobody forgets in the morning where he was.',
      choices: but(2),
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
    name: 'Old Wystan', what: 'a chess player', look: lookOf('Old Wystan', 'pilgrim', false), when: inFairWeather, seat: SEAT * METRES.plate, habit: { clip: 'anim_r_think', lasts: 4, rests: [3, 9] },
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
