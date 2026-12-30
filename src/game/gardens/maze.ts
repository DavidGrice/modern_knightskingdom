// The hedge maze of the Queen's Gardens, which is another one every day.
//
// It is a square of cells with a hedge or a way through between any two that lie side by side, and an open room of nine in
// the middle, where the King stands in stone. Nobody drew it: the day's number is the seed of a walk through all of its
// cells, and wherever that went there is no hedge. So every cell can be reached, there is only one way from any to any
// other, and the same day has the same maze for everybody, however often the game is begun again.
//
// The room has one door, and it is where the way from the entrance is the longest. Whoever has found it has seen most of
// the maze, and need not go all of that way back: the hedges between the room and the entrance sink into the ground for them.
//
// Cells are told by their number, row after row from the north-west corner. Beside them there are the studs the hedges are
// laid on (gardens/plan.ts), and the metres somebody stands at, both from the middle of the maze.
import { hashId, mulberry32, pickWith } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import { memoLast } from '@/lib/memo';

/** so many cells to a side, and to a side of the room in the middle */
export const CELLS = 13, ROOM = 3;
/** from one hedge to the next, and how thick a hedge is (studs) */
export const PITCH = 10, THICK = 2;
/** the side of all of it, its outer hedges included (studs) */
export const SIDE = CELLS * PITCH + THICK;

/** the four ways out of a cell: north, east, south, west (its bit in a cell's ways is 1, 2, 4, 8) */
const WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const back = (way: number): number => (way + 2) % 4;

const HALF = (CELLS - 1) / 2;
const cellOf = (col: number, row: number): number => row * CELLS + col;
/** the cell inside the entrance, in the middle of the south side, and the one in the middle of all */
export const ENTRANCE = cellOf(HALF, CELLS - 1), MIDDLE = cellOf(HALF, HALF);

const inRoom = (cell: number): boolean => (
  Math.max(Math.abs((cell % CELLS) - HALF), Math.abs(Math.floor(cell / CELLS) - HALF)) <= (ROOM - 1) / 2
);
/** the cell that lies next to `cell`, or null at the edge */
function beside(cell: number, way: number): number | null {
  const col = (cell % CELLS) + WAYS[way][0], row = Math.floor(cell / CELLS) + WAYS[way][1];
  return col < 0 || row < 0 || col >= CELLS || row >= CELLS ? null : cellOf(col, row);
}

export interface Maze {
  readonly day: number;
  /** the ways out of each cell */
  readonly ways: readonly number[];
  /** how many cells one has to go from the entrance to each */
  readonly steps: readonly number[];
}

/** how many steps it is from the entrance to every cell that can be reached */
function stepsIn(ways: readonly number[]): number[] {
  const steps = new Array<number>(CELLS * CELLS).fill(Infinity), next = [ENTRANCE];
  steps[ENTRANCE] = 0;
  for (const cell of next) {
    for (let way = 0; way < 4; way++) {
      const to = beside(cell, way);
      if (to === null || !(ways[cell] & (1 << way)) || steps[to] <= steps[cell] + 1) continue;
      steps[to] = steps[cell] + 1;
      next.push(to);
    }
  }
  return steps;
}

/** The maze of a day. */
export const mazeOf = memoLast((day: number): Maze => {
  const rnd = mulberry32(hashId(`the Queen's maze, day ${day}`)), ways = new Array<number>(CELLS * CELLS).fill(0);
  const open = (cell: number, way: number): number => {
    const to = beside(cell, way)!;
    ways[cell] |= 1 << way;
    ways[to] |= 1 << back(way);
    return to;
  };
  // a walk from the entrance through all cells outside of the room, that goes back only where it is stuck
  const been = new Set([ENTRANCE]), trail = [ENTRANCE];
  while (trail.length) {
    const cell = trail[trail.length - 1];
    const on = [0, 1, 2, 3].filter((way) => {
      const to = beside(cell, way);
      return to !== null && !inRoom(to) && !been.has(to);
    });
    if (!on.length) { trail.pop(); continue; }
    const to = open(cell, pickWith(rnd, on));
    been.add(to);
    trail.push(to);
  }
  // the room, and its door
  const steps = stepsIn(ways), doors: { cell: number; way: number }[] = [];
  for (let cell = 0; cell < CELLS * CELLS; cell++) {
    if (!inRoom(cell)) continue;
    for (let way = 0; way < 4; way++) {
      if (inRoom(beside(cell, way)!)) open(cell, way);
      else doors.push({ cell, way });
    }
  }
  const far = ({ cell, way }: { cell: number; way: number }): number => steps[beside(cell, way)!];
  const door = doors.reduce((best, one) => (far(one) > far(best) ? one : best));
  open(door.cell, door.way);
  return { day, ways, steps: stepsIn(ways) };
});

/** the cells one has to turn round in, the nearest to the entrance first */
export const deadEnds = ({ ways, steps }: Maze): number[] => (
  ways.flatMap((out, cell) => (cell !== ENTRANCE && (out === 1 || out === 2 || out === 4 || out === 8) ? [cell] : []))
    .sort((a, b) => steps[a] - steps[b] || a - b)
);

/** on which side the room in the middle has its door: an index of north, east, south, west */
export const doorOf = ({ ways }: Maze): number => (
  [0, 1, 2, 3].find((way) => ways.some((out, cell) => inRoom(cell) && out & (1 << way) && !inRoom(beside(cell, way)!)))!
);

/** which way out a dead end has: an index of north, east, south, west */
export const wayOut = ({ ways }: Maze, cell: number): number => Math.log2(ways[cell]);

/** What stands on one stud of the ground the maze is laid out on, counted from its north-west corner: a hedge, one of those
 *  that sink for whoever has found the middle, or nothing. */
export type Hedge = 'stands' | 'sinks' | null;

/** the hedge to the north of the cell at (col, row), which may lie one row beyond the last */
function northOf({ ways }: Maze, col: number, row: number): Hedge {
  if (col < 0 || row < 0 || col >= CELLS) return null;
  if (row === CELLS) return cellOf(col, row - 1) === ENTRANCE ? null : 'stands';
  if (ways[cellOf(col, row)] & 1) return null;
  // the ones that sink lie across the straight way from the room to the entrance
  return col === HALF && row > HALF ? 'sinks' : 'stands';
}

/** ...and to the west of it */
const westOf = ({ ways }: Maze, col: number, row: number): Hedge => (
  col < 0 || row < 0 || row >= CELLS || (col < CELLS && ways[cellOf(col, row)] & 8) ? null : 'stands'
);

export function hedgeAt(maze: Maze, x: number, z: number): Hedge {
  if (x < 0 || z < 0 || x >= SIDE || z >= SIDE) return null;
  const col = Math.floor(x / PITCH), row = Math.floor(z / PITCH), alongX = z % PITCH < THICK, alongZ = x % PITCH < THICK;
  if (alongX && alongZ) {
    // a corner stands as long as anything does that meets there
    const meet = [northOf(maze, col, row), northOf(maze, col - 1, row), westOf(maze, col, row), westOf(maze, col, row - 1)];
    return meet.find((one) => one === 'stands') ?? meet.find((one) => one === 'sinks') ?? null;
  }
  return alongX ? northOf(maze, col, row) : alongZ ? westOf(maze, col, row) : null;
}

/** metres from the middle of one cell to that of the next */
const STEP = PITCH * 8 * UNIT;

/** where the middle of a cell is (metres from the middle of the maze) */
export const middleOf = (cell: number): { x: number; z: number } => (
  { x: ((cell % CELLS) - HALF) * STEP, z: (Math.floor(cell / CELLS) - HALF) * STEP }
);

/** the cell somebody stands in; null outside of the maze */
export function cellAt(x: number, z: number): number | null {
  const col = Math.round(x / STEP) + HALF, row = Math.round(z / STEP) + HALF;
  return col < 0 || row < 0 || col >= CELLS || row >= CELLS ? null : cellOf(col, row);
}

/** whether somebody there has found the room in the middle */
export const hasFoundMiddle = (x: number, z: number): boolean => {
  const cell = cellAt(x, z);
  return cell !== null && inRoom(cell);
};
