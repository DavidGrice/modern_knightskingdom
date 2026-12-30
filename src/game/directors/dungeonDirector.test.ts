// The Sealed Crypt, once all of it is cleared.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { dungeonState, type DungeonLayout } from '../dungeon';
import { dungeonDirector } from './dungeonDirector';

let said: string[] = [];
beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(audio, 'play').mockReturnValue(null);
  said = [];
  begin({ destination: 'dungeon', notify: (text: string) => { said.push(text); } });
});

describe('a crypt with nobody left in it', () => {
  it('pays once: gold, stone and ore, and two bars of star iron', () => {
    dungeonState.layout = { rooms: [{ cleared: true }, { cleared: true }, { cleared: true }], rewarded: false } as unknown as DungeonLayout;
    for (let i = 0; i < 3; i++) expect(dungeonDirector(game())).toBe(true);
    const { gold, iron_ore, stone, star_bar } = game().inventory;
    expect([gold, iron_ore, stone, star_bar]).toEqual([44, 5, 10, 2]);
    expect(said.filter((line) => line.includes('Crypt'))).toEqual([
      'The Sealed Crypt is cleared! You get 44 gold, stone, iron ore and 2 Star Iron Bars, and a helmet, a chestplate and a halberd for the Armory.',
    ]);
    dungeonState.layout = null;
  });
});
