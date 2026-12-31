import { describe, expect, it } from 'vitest';
import { onRoad, roadWays } from '../data/road';
import { GATES, ROADS } from '../realm/lines.data';
import { NPCS } from '../data/npcs';
import { OWN_DESTINATIONS, TEMPLATE_ARRIVAL_SPAWN } from '../data/worlds';
import { alongWay, bearing, fromAnyWay, landmarksIn, lengthOf, nameOfWorld, traveled, turned, waysIn } from './ways';

const WORLDS = [null, ...Object.keys(TEMPLATE_ARRIVAL_SPAWN).filter(traveled)];

describe('where people walk', () => {
  it('is the road itself at home, from each of its ends to each other', () => {
    const ways = waysIn(null).slice(0, roadWays().length);
    expect(ways.length).toBeGreaterThan(5);
    for (const way of ways) for (let s = 0; s < lengthOf(way); s += 2) {
      const { x, z } = alongWay(way, s)!;
      expect(onRoad(x, z), `${x}, ${z}`).toBe(true);
      expect(fromAnyWay(null, x, z)).toBeLessThan(0.01);
    }
  });

  it('is along the roads of the open country, and at a fork on into the next one', () => {
    const open = waysIn(null).slice(roadWays().length);
    expect(open.length).toBe(ROADS.length);
    open.forEach((way, i) => {
      const at = way.findIndex(({ x, z }) => x === ROADS[i][0][0] && z === ROADS[i][0][1]);
      expect(way.slice(at, at + ROADS[i].length).map(({ x, z }) => [x, z])).toEqual(ROADS[i]);
      // each goes on at both ends, but at the gate of a place
      for (const { x, z } of [way[0], way[way.length - 1]]) if (ROADS[i].some(([a, b]) => a === x && b === z)) expect(Object.values(GATES).some(([a, b]) => a === x && b === z), `${x} ${z}`).toBe(true);
    });
  });

  it('is from the arrival to whoever lives there in each other world', () => {
    for (const world of WORLDS.slice(1)) {
      for (const way of waysIn(world)) expect(lengthOf(way), String(world)).toBeGreaterThan(0);
      expect(landmarksIn(world, []).length, String(world)).toBeGreaterThan(0);
      expect(nameOfWorld(world)).not.toMatch(/^The /);
    }
    expect(['arena', 'dungeon', 'nowhere', ...OWN_DESTINATIONS.map(({ id }) => id)].filter(traveled)).toEqual([]);
    expect(waysIn('dungeon')).toEqual([]);
  });

  it('names nobody whom the player has not met there yet', () => {
    const [king] = NPCS.filter((n) => n.world && traveled(n.world) && n.revealAfterQuest), known = (quests: string[]) => landmarksIn(king.world!, quests).map((l) => l.name);
    expect([known([]).includes(king.name), known([king.revealAfterQuest!]).includes(king.name)]).toEqual([false, true]);
    expect(known([])).toContain('the road out of this valley');
  });

  it('knows how far along one is, which way it goes, and what is left of it', () => {
    const way = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 20 }];
    expect(lengthOf(way)).toBe(30);
    expect(alongWay(way, 4)).toEqual({ x: 4, z: 0, along: { x: 1, z: 0 }, onward: [way[1], way[2]], back: [way[0]] });
    expect(alongWay(way, 15)).toEqual({ x: 10, z: 5, along: { x: 0, z: 1 }, onward: [way[2]], back: [way[1], way[0]] });
    expect(alongWay(way, 31)).toBeNull();
  });
});

describe('the points of the compass', () => {
  it('are the game’s own: north is -z, east +x', () => {
    const from = { x: 5, z: 5 }, to = (x: number, z: number) => bearing(from, { x: 5 + x, z: 5 + z });
    expect([to(0, -9), to(9, -9), to(9, 0), to(9, 9), to(0, 9), to(-9, 9), to(-9, 0), to(-9, -9)])
      .toEqual(['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']);
    expect([turned('north', -1), turned('northwest', 3), turned('east', 0)]).toEqual(['northwest', 'east', 'east']);
  });
});
