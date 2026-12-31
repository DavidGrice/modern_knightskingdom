// What the player does in the game's own places: the King found, the gardener's thanks, a jewel dug out.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { jewelItem } from '../../crafting/jewels';
import { GROWS_FOR, looseIn } from '../../deeps/loose';
import { worldEnv } from '../../env';
import { STAKES, THANKS } from './placesSlice';

const said: string[] = [];
const has = (item: keyof ReturnType<typeof game>['inventory']) => game().inventory[item] ?? 0;
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  said.length = 0;
  begin({ dayCount: 6, notify: (text: string) => { said.push(text); } });
  worldEnv.dayCount = 6;
});

describe('the King in the middle of the maze', () => {
  it('is found once a day, and written down the first time', () => {
    const inChronicle = () => game().chronicle.filter(({ kind }) => kind === 'kingFound').length;
    game().findKing(6);
    game().findKing(6);
    expect([said.length, inChronicle(), game().places.maze]).toEqual([1, 1, 6]);
    game().findKing(7);
    expect([said.length, inChronicle(), game().places.maze]).toEqual([2, 1, 7]);
  });

  it('earns the thanks of the Queen, once for every maze', () => {
    const gold = has('gold'), flowers = has('flowers');
    expect(game().takeThanks()).toBe(false);
    game().findKing(6);
    expect([game().takeThanks(), game().takeThanks()]).toEqual([true, false]);
    expect([has('gold') - gold, has('flowers') - flowers]).toEqual([THANKS.gold, THANKS.flowers]);
    expect(said.at(-1)).toBe('The gardener gives you 40 gold and 3 bundles of Wildflowers.');
    game().findKing(8);
    expect(game().takeThanks()).toBe(true);
  });
});

describe('a loose jewel', () => {
  it('is in the satchel when it is dug out, and there is no other until the next has come loose', () => {
    const dug = () => said.filter((words) => words.startsWith('You dug out')).length;
    const item = jewelItem(looseIn('sapphire', game().places).jewel), xp = game().xp.mining;
    game().digJewel('sapphire');
    expect([has(item), game().places.dug, game().xp.mining > xp]).toEqual([1, { sapphire: 6 }, true]);
    expect(said[0]).toMatch(/^You dug out a (Flawed|Clear) Sapphire!$/);
    game().digJewel('sapphire');
    worldEnv.dayCount = 6 + GROWS_FOR - 1;
    game().digJewel('sapphire');
    expect(dug()).toBe(1);
    worldEnv.dayCount = 6 + GROWS_FOR;
    game().digJewel('sapphire');
    expect([dug(), game().places.dug.sapphire]).toEqual([2, 6 + GROWS_FOR]);
  });
});

describe('a game against Old Wystan', () => {
  const plays = (side: 'white' | 'black', against: 'page' | 'squire' | 'knight', winner: 'white' | 'black' | null) => { game().beginChess(side, against); game().endChess(winner); };
  const inChronicle = () => game().chronicle.filter(({ kind }) => kind === 'chessWon').length;

  it('earns his purse the first time he is beaten at each strength, and is written down the first time of all', () => {
    const before = has('gold');
    plays('white', 'squire', 'white');
    expect([has('gold') - before, inChronicle(), said.at(-1)]).toEqual([STAKES.squire, 1, 'You beat Old Wystan, who played like a squire! He gives you 40 gold.']);
    plays('black', 'squire', 'black');
    expect([has('gold') - before, inChronicle(), said.at(-1)]).toEqual([STAKES.squire, 1, 'You beat Old Wystan, who played like a squire!']);
    plays('black', 'knight', 'black');
    expect([has('gold') - before, inChronicle(), game().places.beaten]).toEqual([STAKES.squire + STAKES.knight, 1, ['squire', 'knight']]);
  });

  it('earns nothing if it is lost or drawn, and one that was never begun is no game', () => {
    const before = has('gold');
    plays('white', 'page', 'black');
    plays('white', 'page', null);
    expect(said).toEqual(['Old Wystan has won the game of chess.', 'The game of chess is a draw.']);
    game().endChess('white');
    game().keepChess('e2e4');
    expect([has('gold') - before, said.length, game().places.chess, game().places.beaten]).toEqual([0, 2, null, []]);
  });
});

it('is all remembered in the save, and a save from before there was any of it knows of nothing', () => {
  game().findKing(6);
  game().takeThanks();
  game().digJewel('ruby');
  game().beginChess('white', 'page');
  game().endChess('white');
  game().beginChess('black', 'knight');
  game().keepChess('e2e4');
  game().solveRiddle('tower');
  const save = JSON.parse(JSON.stringify(game().toSave()));
  const places = { maze: 6, thanked: 6, dug: { ruby: 6 }, chess: { side: 'black', against: 'knight', moves: 'e2e4' }, beaten: ['page'], riddles: ['tower'], taken: {}, won: [] };
  expect(save.places).toEqual(places);
  begin();
  game().loadFromSave(save);
  expect(game().places).toEqual(places);
  const { places: _, ...older } = save;
  game().loadFromSave(older);
  expect(game().places).toEqual({ maze: -1, thanked: -1, dug: {}, chess: null, beaten: [], riddles: [], taken: {}, won: [] });
  // (and one from before there was chess, of no game of that)
  game().loadFromSave({ ...save, places: { maze: 6, thanked: 6, dug: {} } });
  expect(game().places).toEqual({ maze: 6, thanked: 6, dug: {}, chess: null, beaten: [], riddles: [], taken: {}, won: [] });
});

describe("the riddles of the Builders' Field", () => {
  beforeEach(() => { begin(); vi.spyOn(audio, 'play').mockImplementation((() => null) as never); });

  it('each bring something, the last of them a drawing of the First Builders, and nothing twice', () => {
    const has = () => { const { gold = 0, sapphire_clear = 0, royal_longbow = 0 } = game().inventory; return [gold, sapphire_clear, royal_longbow]; }, [gold] = has();
    game().solveRiddle('crown');
    expect(has()).toEqual([gold + 40, 0, 0]);
    game().solveRiddle('crown');
    game().solveRiddle('gate');
    expect(has()).toEqual([gold + 100, 1, 0]);
    expect(game().chronicle.filter(({ kind }) => kind === 'riddlesSolved')).toEqual([]);
    game().solveRiddle('tower');
    expect([has(), game().places.riddles, game().chronicle.filter(({ kind }) => kind === 'riddlesSolved').length]).toEqual([[gold + 100, 1, 1], ['crown', 'gate', 'tower'], 1]);
  });

  it('give gold to whoever has every drawing already', () => {
    begin({ inventory: { royal_sword: 1, royal_halberd: 1, royal_spear: 1, royal_crossbow: 1, royal_longbow: 1 } });
    for (const id of ['gate', 'tower', 'crown'] as const) game().solveRiddle(id);
    expect(game().inventory.gold).toBe(40 + 60 + 150);
  });
});
