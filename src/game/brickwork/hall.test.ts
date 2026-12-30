// The floor and the windows of the great hall: that they lie where the walls leave room for them, and show what the skills are.
import { describe, expect, it } from 'vitest';
import { clashes, falling, takes } from '@/testing/bricks';
import type { Brick } from '../data/builds';
import { floorMap } from '../mosaic/floorPlan';
import { FLOORS, type FloorId } from '../mosaic/floors';
import type { Levels } from '../mosaic/mosaic';
import { SKILL_IDS } from '../mosaic/plates';
import { SKILL_GLOWS } from '../data/lights';
import { claspsOf, CLEAR, FLOOR_AT, flagsRound, gemsOf, glassOf, HALF, lightsOf, onFloor, PANE, stonesOf, WINDOWS } from './hall';

const levels = (level: number, others: Partial<Levels> = {}): Levels => ({ ...Object.fromEntries(SKILL_IDS.map((skill) => [skill, level])) as Record<string, number>, ...others }) as Levels;
const IDS = Object.keys(FLOORS) as FloorId[], far = ([x, z]: readonly number[], [a, b]: readonly number[]) => Math.hypot(x - a, z - b);

describe.each(IDS)('the floor "%s"', (id) => {
  it('lies stud by stud between the flags, on what is under it, however much of it is laid', () => {
    for (const { laid, bare } of [stonesOf(id, levels(1)), stonesOf(id, levels(6))]) {
      const stones = [...laid, ...bare], all = [...stones, ...flagsRound('keep')];
      expect(stones).toHaveLength(floorMap(id).stones.length);
      expect(stones.every(({ at }) => at.every(Number.isInteger) && Math.abs(at[0]) < HALF.x - 4 && Math.abs(at[2]) < HALF.z - 4)).toBe(true);
      expect(clashes(all)).toEqual([]);
      // each lies on one of the plates that are under all of it (raised here, so that only those lie on the ground)
      const raised = [...stones, ...flagsRound('keep').filter(({ at }) => at[1] === -2)].map((it): Brick => ({ ...it, at: [it.at[0], it.at[1] + 2, it.at[2]] }));
      expect(falling(raised)).toEqual([]);
    }
  });

  it('has more stones at each level, and all of them in the end', () => {
    const many = [1, 3, 6, 12].map((level) => stonesOf(id, levels(level)).laid.length);
    expect(many).toEqual([...many].sort((a, b) => a - b));
    expect(new Set(many).size).toBe(4);
    expect(stonesOf(id, levels(12)).bare).toEqual([]);
  });

  it('has the windows round it in the order of its homes', () => {
    const { homes } = floorMap(id);
    expect(homes.map(({ skill }) => skill)).toEqual(FLOORS[id].order);
    const [first, ...others] = homes.map(onFloor), [door, ...sides] = WINDOWS, wall = (side: string) => others.filter((_, i) => sides[i].side === side);
    // the first is straight before the throne, and its window straight over the door
    expect(first[0]).toBeCloseTo(0);
    expect(first[1]).toBeGreaterThan(FLOOR_AT.z);
    expect(door).toMatchObject({ side: 'north', at: 0 });
    // the others, along either wall, as their windows are: to the west from the throne to the door, to the east back again
    expect(wall('west').every(([x]) => x < 0) && wall('east').every(([x]) => x > 0)).toBe(true);
    for (const [side, way] of [['west', -1], ['east', 1]] as const) {
      const along = wall(side).map(([, z]) => z * way), at = sides.filter((it) => it.side === side).map((it) => it.at * way);
      expect(along).toEqual([...along].sort((a, b) => a - b));
      expect(at).toEqual([...at].sort((a, b) => a - b));
    }
    expect(lightsOf(id, levels(1)).map(({ skill }) => skill)).toEqual(FLOORS[id].order);
  });

  it('has four gems to a skill, lit at 2, 5, 8 and 11, and clasps that shut once both their skills are at 6', () => {
    const gems = (level: number) => gemsOf(id, levels(1, { mining: level })).filter(({ open }) => open);
    expect(gemsOf(id, levels(1))).toHaveLength(28);
    expect([1, 2, 4, 5, 8, 11].map((level) => gems(level).length)).toEqual([0, 1, 1, 2, 3, 4]);
    expect(gems(11).every(({ skill }) => skill === 'mining')).toBe(true);

    const homes = new Map(floorMap(id).homes.map((home) => [home.skill, onFloor(home)]));
    expect(claspsOf(id, levels(5)).some(({ shut }) => shut)).toBe(false);
    expect(claspsOf(id, levels(6, { mining: 5 })).filter(({ shut }) => !shut).map(({ pair }) => pair.includes('mining'))).toEqual([true, true]);
    for (const { pair, at, hands } of claspsOf(id, levels(6))) {
      hands.forEach((hand, i) => expect(far(hand, homes.get(pair[i])!)).toBeLessThan(far(at, homes.get(pair[i])!) - 1));
    }
  });
});

describe('the windows', () => {
  /** how much colour is in one: how far its red, green and blue are from one another */
  const richness = (colour: string) => { const parts = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)); return Math.max(...parts) - Math.min(...parts); };

  it('are as wide and as high as the gaps in the walls', () => {
    const bricks = glassOf('star', levels(1)).map(takes);
    expect(clashes(glassOf('star', levels(1)))).toEqual([]);
    expect(bricks).toHaveLength(7 * (2 * PANE.half + 2) * (PANE.high + 4));
    expect(Math.min(...bricks.map(({ x0 }) => x0))).toBe(-HALF.x - 2);
    expect(Math.max(...bricks.map(({ x1 }) => x1))).toBe(HALF.x + 2);
  });

  it('fill with colour from the foot up as the skill grows', () => {
    // (a miner's; what is over the arch is behind the wall)
    const { side, at: middle, low } = WINDOWS[1], over = (low + PANE.high + 2) * 3;
    const pane = (level: number) => glassOf('wheel', levels(1, { mining: level })).filter(({ at: [x, up, z] }) => x < 0 && Math.abs(z - middle) < 6 && up < over);
    const heights = (level: number) => pane(level).filter(({ colour }) => richness(colour!) > 40).map(({ at }) => at[1]), all = pane(1).map(({ at }) => at[1]);
    expect([side, FLOORS.wheel.order[1]]).toEqual(['west', 'mining']);
    expect(richness(CLEAR)).toBeLessThan(30);
    expect(richness(SKILL_GLOWS.mining)).toBeGreaterThan(100);
    const tops = [2, 6, 12].map((level) => Math.max(...heights(level)));
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    expect(new Set(tops).size).toBe(3);
    expect(Math.min(...heights(2))).toBe(Math.min(...all));
    expect(heights(12)).toHaveLength(all.length);
  });

  it('light the hall as far as they are filled, from inside of it', () => {
    expect(lightsOf('star', levels(12)).map(({ lit }) => lit)).toEqual(Array(7).fill(1));
    for (const { lit, at: [x, up, z] } of lightsOf('star', levels(3))) {
      expect(lit).toBeGreaterThan(0);
      expect(lit).toBeLessThan(0.5);
      expect(Math.abs(x) < HALF.x && Math.abs(z) < HALF.z && up > 0).toBe(true);
    }
  });
});
