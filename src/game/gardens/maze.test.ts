import { describe, expect, it } from 'vitest';
import { CELLS, deadEnds, ENTRANCE, hasFoundMiddle, hedgeAt, mazeOf, MIDDLE, middleOf, cellAt, PITCH, SIDE, THICK, type Hedge, type Maze } from './maze';

const DAYS = Array.from({ length: 400 }, (_, day) => day);

/** the maze as it stands on its studs: '#' a hedge, '-' one that sinks, ' ' a way */
const drawn = (maze: Maze): string[] => Array.from({ length: SIDE }, (_, z) => (
  Array.from({ length: SIDE }, (_, x) => ({ stands: '#', sinks: '-', none: ' ' })[hedgeAt(maze, x, z) ?? 'none']).join('')
));

/** how many studs one walks from just outside the entrance to the middle, going only where no hedge of these is; and to how
 *  many studs one can come */
function walk(maze: Maze, stop: readonly Hedge[]): { toMiddle: number; reached: number } {
  const key = (x: number, z: number) => z * SIDE + x, half = SIDE / 2;
  const far = new Map([[key(half, SIDE - 1), 0]]), next = [[half, SIDE - 1]];
  for (const [x, z] of next) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [a, b] = [x + dx, z + dz];
      if (a < 0 || b < 0 || a >= SIDE || b >= SIDE || far.has(key(a, b)) || stop.includes(hedgeAt(maze, a, b))) continue;
      far.set(key(a, b), far.get(key(x, z))! + 1);
      next.push([a, b]);
    }
  }
  return { toMiddle: far.get(key(half, half)) ?? Infinity, reached: far.size };
}

describe('the maze of a day', () => {
  it('is the same one all day, and another one tomorrow', () => {
    const all = DAYS.map((day) => drawn(mazeOf(day)).join('\n'));
    expect(new Set(all).size).toBe(DAYS.length);
    expect(drawn(mazeOf(7)).join('\n')).toBe(all[7]);
  });

  it('has a way to every cell, and only one', () => {
    for (const day of DAYS) {
      const { ways, steps } = mazeOf(day);
      expect(steps.every(Number.isFinite)).toBe(true);
      // the cells hang together like a tree does, but for the nine of the room, which are all open to each other
      const through = ways.reduce((sum, out) => sum + [1, 2, 4, 8].filter((bit) => out & bit).length, 0) / 2;
      expect(through).toBe(CELLS * CELLS - 1 + 4);
    }
  });

  it('leads a long way round to the middle', () => {
    const far = DAYS.map((day) => mazeOf(day).steps[MIDDLE]);
    expect(Math.min(...far)).toBeGreaterThanOrEqual(24);
    expect(far.reduce((a, b) => a + b) / far.length).toBeGreaterThan(60);
  });

  it('has corners to be lost in', () => {
    for (const day of DAYS) expect(deadEnds(mazeOf(day)).length).toBeGreaterThanOrEqual(8);
  });
});

describe('its hedges', () => {
  it('stand as they are drawn: one way in, to the south, and none out over the edge', () => {
    for (const day of DAYS.slice(0, 40)) {
      const rows = drawn(mazeOf(day)), gap = ' '.repeat(PITCH - THICK);
      const side = (CELLS - 1) / 2 * PITCH + THICK;
      for (const row of rows.slice(-THICK)) expect(row).toBe('#'.repeat(side) + gap + '#'.repeat(side));
      for (const row of rows.slice(0, THICK)) expect(row).toBe('#'.repeat(SIDE));
      for (const row of rows) expect(`${row.slice(0, THICK)}${row.slice(-THICK)}`).toBe('#'.repeat(2 * THICK));
    }
  });

  it('leave a way to the middle, as long as the cells say', () => {
    for (const day of DAYS.slice(0, 40)) {
      const maze = mazeOf(day), { toMiddle } = walk(maze, ['stands', 'sinks']);
      // (one cuts the corners a little, and the last steps are across the room)
      expect(toMiddle).toBeLessThanOrEqual(maze.steps[MIDDLE] * PITCH + PITCH);
      expect(toMiddle).toBeGreaterThan(maze.steps[MIDDLE] * PITCH * 0.6);
    }
  });

  it('sink for whoever has found the middle, and then the way back is straight', () => {
    for (const day of DAYS.slice(0, 40)) expect(walk(mazeOf(day), ['stands']).toMiddle).toBe(SIDE / 2 - 1);
  });
});

describe('where somebody stands in it', () => {
  it('is told by the cell', () => {
    for (let cell = 0; cell < CELLS * CELLS; cell++) {
      const { x, z } = middleOf(cell);
      expect(cellAt(x + 1.3, z - 1.3)).toBe(cell);
    }
    expect(cellAt(0, 24)).toBeNull();
    expect(middleOf(ENTRANCE)).toEqual({ x: 0, z: 21 });
  });

  it('counts as the middle anywhere in its room', () => {
    expect([hasFoundMiddle(0, 0), hasFoundMiddle(-4.5, 4.5), hasFoundMiddle(-5.5, 0), hasFoundMiddle(0, 60)]).toEqual([true, true, false, false]);
  });
});
