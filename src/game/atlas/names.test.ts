// What the plate beside the map calls the place one is at.
import { afterEach, describe, expect, it } from 'vitest';
import { inLines, ONE_LINE } from '@/lib/words';
import { ARENA_ENVS, arenaState } from '../arena';
import { CULTIVATED_PLOTS } from '../data/cultivatedPlots';
import { GROUNDS } from '../data/grounds';
import { INTERIORS } from '../data/interiors';
import { TERRAIN_REGIONS } from '../data/terrainRegions';
import { VILLAGER_NAMES } from '../data/villagers';
import { CHALLENGE_DESTINATIONS, OWN_DESTINATIONS, WORLD_DESTINATION_BY_ID, WORLD_DESTINATIONS } from '../data/worlds';
import type { PlacedBuilding, Villager } from '../types';
import { nameHere } from './names';

const AT_HOME = { destination: null, interior: null, buildings: [], villagers: [] };
const at = (x: number, z: number, st: Partial<Parameters<typeof nameHere>[0]> = {}) => nameHere({ ...AT_HOME, ...st }, { x, z });
afterEach(() => { arenaState.env = null; });

describe('the name of a place', () => {
  it('is at home that of the plot of land or the hill one stands on, and else the homestead itself', () => {
    expect([[0, 0], [30, 62], [150, 35], [48, 90], [0, -94], [-100, -94], [190, 190]].map(([x, z]) => at(x, z)))
      .toEqual(['The Homestead', 'The Home Grove', 'The Old Quarry', 'The Physic Garden', 'The North Downs', 'West Fell', 'The Homestead']);
  });

  it('is that of the world one has traveled to, wherever one is in it', () => {
    for (const { id, name } of [...WORLD_DESTINATIONS, ...OWN_DESTINATIONS, ...CHALLENGE_DESTINATIONS]) expect(at(30, 62, { destination: id })).toBe(name);
    expect(at(0, 0, { destination: 'dungeon' })).toBe('The Sealed Crypt');
  });

  it('is that of the ring one fights in, once that is drawn', () => {
    expect(at(0, 0, { destination: 'arena' })).toBe('The Endless Arena');
    arenaState.env = 'lava';
    expect(at(0, 0, { destination: 'arena' })).toBe('The Burning Ring');
  });

  it('is in a room that of its building, or of whoever sleeps there', () => {
    const buildings = [{ id: 'one', type: 'keep' }, { id: 'two', type: 'hut', owner: 'anna' }, { id: 'three', type: 'hut' }] as PlacedBuilding[], villagers = [{ id: 'anna', name: 'Anna', status: 'joined', homeId: 'two' }] as unknown as Villager[];
    const inside = (interior: string) => at(0, 0, { interior, buildings, villagers });
    expect(inside('one')).toMatch(/^The .*Keep$/);
    expect(inside('two')).toBe("Anna's Hut");
    expect(inside('three')).toMatch(/^[A-Z]/);
    expect(inside('gone')).toBe('The Homestead'); // (it was razed while the player was in it)
  });

  it('has room on the plate beside the map, in two lines at the most', () => {
    const all = [
      'The Homestead', ...[...GROUNDS, ...CULTIVATED_PLOTS, ...TERRAIN_REGIONS, ...Object.values(WORLD_DESTINATION_BY_ID), ...ARENA_ENVS].map(({ name }) => name),
      ...Object.values(INTERIORS).map(({ doorLabel }) => doorLabel), ...VILLAGER_NAMES.map((name) => `${name}'s Hut`),
    ];
    expect(all.length).toBeGreaterThan(40);
    expect(all.flatMap(inLines).filter((line) => line.length > ONE_LINE)).toEqual([]);
  });
});
