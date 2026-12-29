// The Queen's Gardens as they are built: bricks that could be, and ways one can go.
import { describe, expect, it } from 'vitest';
import { clashes, falling, walkFrom } from '@/testing/bricks';
import { BRICK } from '../brickwork/lay';
import { solidsOf } from '../brickwork/solid';
import { frameOf } from '../playerPhysics/body';
import { LAND_HALF, landAt, wayInX, WOODS } from './land';
import { mazeOf, SIDE } from './maze';
import { BOARD, BOARD_UP, FOUNTAIN, gardens, GROUNDS, hedges, HEDGE, LILY, MAZE, METRES, SQUARE, TERRACE } from './plan';

const laid = gardens(), HERE = { x: 0, z: 0 };
const { stud: STUD, plate: PLATE } = METRES;

describe('the bricks of the gardens', () => {
  const { stand, sink } = hedges(mazeOf(1)), all = [...laid, ...stand, ...sink];

  it('are not in one another', () => {
    expect(clashes(all)).toEqual([]);
  });

  it('stand on the ground, or hold on to what does', () => {
    // (the water lilies lie on the water, and the floor of the terrace on earth)
    expect(falling(all, ({ what }, { x0, x1, y0, z0, z1 }) => what === LILY || (
      y0 === TERRACE.high * BRICK && x0 >= TERRACE.x && x1 <= TERRACE.x + TERRACE.w && z0 >= TERRACE.z && z1 <= TERRACE.z + TERRACE.d
    ))).toEqual([]);
  });

  it('are as they are every day, but for the maze', () => {
    expect(gardens()).toEqual(laid);
    expect(hedges(mazeOf(2)).stand).not.toEqual(stand);
  });
});

describe('the land of the gardens', () => {
  it('is level where anything is built, and as far as one walks round it', () => {
    for (let x = GROUNDS.x - 4; x <= GROUNDS.x + GROUNDS.w + 4; x += 8) {
      for (let z = GROUNDS.z - 4; z <= GROUNDS.z + GROUNDS.d + 4; z += 8) expect(landAt(x * STUD, z * STUD)).toBe(0);
    }
  });

  it('has hills round it, and a way in that a horse can go', () => {
    const highest = (at: (a: number) => [number, number]) => Math.max(...Array.from({ length: 60 }, (_, i) => landAt(...at(60 + i * 2))));
    for (const side of [(a: number): [number, number] => [-a, 0], (a: number): [number, number] => [a, 0], (a: number): [number, number] => [0, -a]]) {
      expect(highest(side)).toBeGreaterThan(6);
    }
    for (let z = 52; z < LAND_HALF - 1; z++) expect(Math.abs(landAt(wayInX(z + 1), z + 1) - landAt(wayInX(z), z))).toBeLessThan(0.5);
  });

  it('has woods on the hills, and none where anybody walks', () => {
    for (const { x, y, z } of [...WOODS.tall, ...WOODS.low]) {
      expect(y).toBeGreaterThan(1.5);
      if (z > 0) expect(Math.abs(x - wayInX(z))).toBeGreaterThan(8);
    }
  });
});

describe('whoever walks in the gardens', () => {
  const area = { ...GROUNDS, d: GROUNDS.d + 20 }, gate = { x: 0, z: GROUNDS.z + GROUNDS.d + 10 }, own = solidsOf(laid, HERE);
  const onDay = (day: number) => {
    const { stand, sink } = hedges(mazeOf(day)), stands = [...own, ...solidsOf(stand, HERE)];
    return { shut: walkFrom([...stands, ...solidsOf(sink, HERE)], area, gate), open: walkFrom(stands, area, gate) };
  };
  const { shut: at } = onDay(1);

  it('comes to the fountain, onto the chessboard and up to the pavilion', () => {
    expect(at(FOUNTAIN.x + 20, FOUNTAIN.z)).toBe(0);
    for (const [i, k] of [[0, 0], [7, 0], [0, 7], [7, 7]]) {
      expect(at(BOARD.x + (i - 3.5) * SQUARE, BOARD.z + (k - 3.5) * SQUARE)).toBeCloseTo(BOARD_UP * PLATE, 6);
    }
    expect(at(0, TERRACE.z + 20)).toBeCloseTo((TERRACE.high * BRICK + 1) * PLATE, 6);
  });

  it('cannot climb the hedges of the maze, nor see over them', () => {
    const { tall, step } = frameOf(false);
    expect(HEDGE * BRICK * PLATE).toBeGreaterThan(tall + 0.9);
    for (let x = -SIDE / 2; x < SIDE / 2; x++) for (let z = -SIDE / 2; z < SIDE / 2; z++) expect(at(MAZE.x + x, MAZE.z + z) ?? 0).toBeLessThan(2 * step);
  });

  it.each([1, 2, 77])('finds a way to the King in the middle of the maze, on day %i, and a straight way out', (day) => {
    const { shut, open } = onDay(day);
    expect(shut(MAZE.x, MAZE.z + 9)).toBeDefined();
    const blocked = Array.from({ length: SIDE / 2 - 7 }, (_, i) => i + 9).filter((z) => open(MAZE.x, MAZE.z + z) === undefined);
    expect(blocked).toEqual([]);
  });
});
