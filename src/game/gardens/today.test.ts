// Which maze stands in the Queen's Gardens, and when its hedges sink.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { gameClock } from '../clock';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { solidsIn } from '../solids';
import { ENTRANCE, middleOf } from './maze';
import { MAZE, METRES } from './plan';
import { mazeDay, SINKING, sunk, tendMaze } from './today';

const { origin } = WORLD_DESTINATION_BY_ID['queens-gardens'], KING = { x: origin.x + MAZE.x * METRES.stud, z: origin.z + MAZE.z * METRES.stud + 2 };
const WAY_IN = { x: KING.x + middleOf(ENTRANCE).x, z: KING.z + middleOf(ENTRANCE).z };
/** the player is there now, and it is looked after the maze */
const at = ({ x, z }: { x: number; z: number }) => tendMaze(game(), x, z);
const down = () => sunk(game().places, game().dayCount);
const change = (...[changes]: Parameters<typeof begin>) => { begin({ ...changes, notify: () => {} }); };

beforeEach(() => {
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  tendMaze({ ...game(), destination: null }, 0, 0);
  change({ destination: 'queens-gardens', dayCount: 4 });
});

describe('the hedges on the straight way out', () => {
  it('stand until somebody has come to the King, and then sink before their eyes', () => {
    at(WAY_IN);
    expect([down(), game().places.maze]).toEqual([0, -1]);
    const all = solidsIn('queens-gardens').length;
    at(KING);
    expect([down(), game().places.maze]).toEqual([0, 4]);
    gameClock.advance(SINKING / 2000);
    expect(down()).toBeCloseTo(0.5, 6);
    expect(solidsIn('queens-gardens')).toHaveLength(all); // (nobody runs through them yet)
    gameClock.advance(SINKING / 1000);
    expect(down()).toBe(1);
    expect(solidsIn('queens-gardens').length).toBeLessThan(all);
    at(KING);
    expect(down()).toBe(1); // (they sink once)
  });

  it('are still down for whoever comes back on the same day, or loads the game, and stand again on the next', () => {
    at(KING);
    gameClock.advance(10);
    tendMaze({ ...game(), destination: null }, 0, 0);
    at(WAY_IN);
    expect(down()).toBe(1);
    tendMaze({ ...game(), destination: null }, 0, 0);
    game().setDayCount(5);
    expect([mazeDay(game().dayCount), down()]).toEqual([5, 0]);
  });

  it('are those of the day on which the player came, for as long as they stay', () => {
    at(WAY_IN);
    game().setDayCount(5);
    at(WAY_IN);
    expect(mazeDay(game().dayCount)).toBe(4);
    at(KING);
    expect(game().places.maze).toBe(4);
    gameClock.advance(10);
    expect(down()).toBe(1);
  });
});
