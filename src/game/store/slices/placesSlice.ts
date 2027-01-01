// The store's places slice: what the player has done in the places that the game has laid itself (SaveGame.places). They have
// found the middle of the Queen's maze (gardens/today.ts), the gardener has thanked them for it (encounters/keepers/gardens.ts),
// they have dug a jewel out of the Jewel Deeps (deeps/loose.ts), and played Old Wystan on the living chessboard (chess/yours.ts).
import { audio } from '@/lib/audio';
import { aName } from '@/lib/words';
import type { Strength } from '../../chess/opponent';
import type { Side } from '../../chess/position';
import { jewelItem, type Stone } from '../../crafting/jewels';
import { goodsWords, ITEMS } from '../../data/items';
import { isLoose, looseIn } from '../../deeps/loose';
import { worldEnv } from '../../env';
import type { ContestId, ItemId } from '../../types';
import { prizeKey, type Goods } from '../../wilds/finds';
import { RIDDLES, type RiddleId } from '../../wilds/field/riddles';
import { drawingOf } from '../../crafting/drawings';
import type { SliceCreator } from './types';

/** what the Queen gives for finding the middle of a maze */
export const THANKS: Partial<Record<ItemId, number>> = { gold: 40, flowers: 3 };
/** what Old Wystan has put on the bench beside him, for the first time that he is beaten at each strength */
export const STAKES: Readonly<Record<Strength, number>> = { page: 15, squire: 40, knight: 100 };
/** What lies under a stone table once its riddle is solved: for the first that they solve, and for the second. For the last of them it is
 *  a drawing of the First Builders' own (crafting/drawings.ts), or gold for whoever has them all. */
export const UNDER_THE_TABLES: readonly Partial<Record<ItemId, number>>[] = [{ gold: 40 }, { gold: 60, sapphire_clear: 1 }], NO_DRAWING_LEFT = { gold: 150 };
/** what one learns of mining by digging out a jewel */
const LEARNED = 30;

export interface PlacesSlice {
  /** they stand in the middle of the maze of that day */
  findKing: (day: number) => void;
  /** the gardener gives them what the Queen has promised. Whether there was anything to thank them for */
  takeThanks: () => boolean;
  /** the loose jewel of a chamber of the Deeps is out of the rock */
  digJewel: (stone: Stone) => void;
  /** they begin a game against Old Wystan; whatever they had begun before is gone */
  /** something in one of the places is done for today: a ware of a trader's is sold */
  noteDay: (key: string) => void;
  /** they have won a contest: what it brings the first time, and once a day ever after */
  winContest: (id: ContestId, first: Goods, again: Goods) => void;
  beginChess: (side: Side, against: Strength) => void;
  /** ...this is how far it has got */
  keepChess: (moves: string) => void;
  /** ...they have given it up... */
  giveUpChess: () => void;
  /** ...and it is over: who has won it, if anybody has */
  endChess: (winner: Side | null) => void;
  /** they have solved a riddle of the First Builders' Field */
  solveRiddle: (id: RiddleId) => void;
  /** they take what lies hidden somewhere in a wild place: `found` says where, before what it is */
  takeFind: (key: string, goods: Goods, found: string) => void;
}

export const createPlacesSlice: SliceCreator<PlacesSlice> = (set, get) => ({
  findKing: (day) => {
    const { places, recordEvent, notify } = get();
    if (places.maze === day) return;
    set({ places: { ...places, maze: day }, dirty: true });
    if (places.maze < 0) recordEvent('kingFound');
    notify('You found King Leo in the middle of the maze! The hedges sink to let you out.', true, 'crown');
  },

  takeThanks: () => {
    const { places, addItems, notify } = get();
    if (places.maze <= places.thanked) return false;
    set({ places: { ...places, thanked: places.maze }, dirty: true });
    addItems(THANKS, 'grant');
    audio.play('treasure', 0.7);
    notify(`The gardener gives you ${goodsWords(THANKS)}.`, true, 'coin');
    return true;
  },

  digJewel: (stone) => {
    const { places, addItems, addXp, useTool, notify } = get();
    if (!isLoose(stone, places, worldEnv.dayCount)) return;
    const item = jewelItem(looseIn(stone, places).jewel);
    set({ places: { ...places, dug: { ...places.dug, [stone]: worldEnv.dayCount } }, dirty: true });
    addItems({ [item]: 1 }, 'gather');
    addXp('mining', LEARNED);
    useTool('pickaxe');
    audio.play('brick_collide', 0.8);
    audio.play('treasure', 0.6);
    notify(`You dug out ${aName(ITEMS[item].name)}!`, false, 'jewel');
  },

  solveRiddle: (id) => {
    const { places, inventory, addItems, addXp, recordEvent, notify } = get();
    if (places.riddles.includes(id)) return;
    const riddles = [...places.riddles, id], isLast = riddles.length === RIDDLES.length, drawing = isLast ? drawingOf('builders', inventory) : null;
    const prize = drawing ? { [drawing]: 1 } : UNDER_THE_TABLES[places.riddles.length] ?? NO_DRAWING_LEFT;
    set({ places: { ...places, riddles }, dirty: true });
    addItems(prize, 'grant');
    addXp('building', LEARNED);
    if (isLast) recordEvent('riddlesSolved');
    audio.play('treasure', 0.7);
    notify(isLast ? `All three riddles are solved! The First Builders left you ${goodsWords(prize)}.` : `The stone moves aside! Under it lies ${goodsWords(prize)}.`, isLast, 'stone');
  },

  takeFind: (key, goods, found) => {
    const { places, addItems, notify } = get();
    if (places.taken[key] === worldEnv.dayCount) return;
    set({ places: { ...places, taken: { ...places.taken, [key]: worldEnv.dayCount } }, dirty: true });
    addItems(goods, 'gather');
    audio.play('treasure', 0.6);
    notify(`${found} ${goodsWords(goods)}.`, false, 'sack');
  },

  noteDay: (key) => {
    const { places } = get();
    set({ places: { ...places, taken: { ...places.taken, [key]: worldEnv.dayCount } }, dirty: true });
  },

  winContest: (id, first, again) => {
    const { places, addItems, notify } = get(), key = prizeKey(id), isFirst = !places.won.includes(id), hadToday = places.taken[key] === worldEnv.dayCount;
    set({ places: { ...places, won: isFirst ? [...places.won, id] : places.won, taken: { ...places.taken, [key]: worldEnv.dayCount } }, dirty: true });
    const prize = isFirst ? first : hadToday ? null : again;
    if (prize) addItems(prize, 'grant');
    audio.play('treasure', 0.7);
    notify(`You won the contest!${prize ? ` The prize is ${goodsWords(prize)}.` : ' There is only one prize a day, but they all clap.'}`, isFirst, 'crown');
  },

  beginChess: (side, against) => set({ places: { ...get().places, chess: { side, against, moves: '' } }, dirty: true }),

  keepChess: (moves) => {
    const { places } = get();
    if (places.chess) set({ places: { ...places, chess: { ...places.chess, moves } }, dirty: true });
  },

  giveUpChess: () => {
    const { places } = get();
    if (places.chess) set({ places: { ...places, chess: { ...places.chess, givenUp: true } }, dirty: true });
  },

  endChess: (winner) => {
    const { places, addItems, recordEvent, notify } = get(), { chess, beaten } = places;
    if (!chess) return;
    const { side, against } = chess, isWon = winner === side, isFirst = isWon && !beaten.includes(against);
    set({ places: { ...places, chess: null, beaten: isFirst ? [...beaten, against] : beaten }, dirty: true });
    if (isWon && !beaten.length) recordEvent('chessWon');
    if (isFirst) {
      addItems({ gold: STAKES[against] }, 'grant');
      audio.play('treasure', 0.7);
    }
    notify(
      !winner ? 'The game of chess is a draw.' : !isWon ? 'Old Wystan has won the game of chess.'
        : `You beat Old Wystan, who played like a ${against}!${isFirst ? ` He gives you ${STAKES[against]} gold.` : ''}`,
      isWon, 'crown',
    );
  },
});
