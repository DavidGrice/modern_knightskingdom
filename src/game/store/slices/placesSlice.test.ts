// What the player does in the game's own places: the King found, the gardener's thanks, a jewel dug out.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { jewelItem } from '../../crafting/jewels';
import { GROWS_FOR, looseIn } from '../../deeps/loose';
import { worldEnv } from '../../env';
import { THANKS } from './placesSlice';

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

it('is all remembered in the save, and a save from before there was any of it knows of nothing', () => {
  game().findKing(6);
  game().takeThanks();
  game().digJewel('ruby');
  const save = JSON.parse(JSON.stringify(game().toSave())), places = { maze: 6, thanked: 6, dug: { ruby: 6 } };
  expect(save.places).toEqual(places);
  begin();
  game().loadFromSave(save);
  expect(game().places).toEqual(places);
  const { places: _, ...older } = save;
  game().loadFromSave(older);
  expect(game().places).toEqual({ maze: -1, thanked: -1, dug: {} });
});
