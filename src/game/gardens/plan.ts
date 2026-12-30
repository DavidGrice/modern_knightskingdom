// The Queen's Gardens as they are built: where the maze and the living chessboard lie, the walks between them, the terrace
// one looks down on both from, the fountain and the flower beds. All of it is laid of the original's own bricks, at the size
// a minifigure has them (0.35 m a stud).
//
// Everything is told in studs from the middle of the place, x to the east and z to the south, and in plates up from its lawn.
// The avenue comes in from the south and ends at the terrace; the maze is to the west of it and the chessboard to the east.
import { mulberry32, pickWith } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import { BRICK, BRICKS, heap, lay, moved, pile, PLATES, small, TILES, turnedBy, type Area } from '../brickwork/lay';
import { ball, bench, cone, dish, flowers, hipHigh, hipRoof, tree, tubbed } from '../brickwork/things';
import type { Brick } from '../data/builds';
import { flagOn, type SetDown } from '../data/dressing';
import { measured, type ModelFile } from '../data/modelSizes';
import { deadEnds, hedgeAt, middleOf, SIDE, wayOut, type Maze } from './maze';

/** a way in studs and a height in plates, as metres */
export const METRES = { stud: 8 * UNIT, plate: 3.2 * UNIT };
/** the walks lie half a plate over the lawn, and whatever stands on them so much higher */
export const WALK = 0.5;

/** the middle of the maze, and of the chessboard */
export const MAZE = { x: -112, z: -22 }, BOARD = { x: 112, z: -22 };
/** a square of the chessboard, and so many plates higher than the lawn its top is */
export const SQUARE = 8, BOARD_UP = 1.5;
/** all that lies within the outer hedge */
export const GROUNDS: Area = { x: -190, z: -104, w: 380, d: 252 };
/** the middle of the fountain, where the two walks cross */
export const FOUNTAIN = { x: 0, z: 62 };
/** the pool on the lawn to the east */
export const POOL: Area = { x: 60, z: 86, w: 90, d: 40 };
/** the terrace: from its north-west corner, and so many courses high */
export const TERRACE = { x: -24, z: -88, w: 48, d: 38, high: 12 };

const LEAF = ['#1f7a34', '#238a3c', '#1b6c2e'], BOX = ['#2f9440', '#2b8a3a', '#349c46'];
const SAND = ['#cdb679', '#c6ae70', '#d3bd84'], STONE = ['#a8a294', '#9f998b', '#b0aa9c'], DARK = ['#8b8a86', '#7f7e7b', '#96958f'];
const WHITE = '#cfcbbf', BLUE = '#1d49a8', GOLD = '#e6b325', BLACK = '#24262b', BROWN = '#6b421d', RED = '#b3201c', BARK = '#5c3919', WOOD = '#7a4d22';
const BLOSSOM = ['#e39ab4', '#eab3c6', '#d98aa6', '#f0cdd8'];

/** how many courses high the maze's hedges are: a good deal higher than anybody can look over */
export const HEDGE = 7;
const MAZE_AREA: Area = { x: MAZE.x - SIDE / 2, z: MAZE.z - SIDE / 2, w: SIDE, d: SIDE };

/** The maze of a day: its hedges, with what waits at the end of its blind ways, and those of them that sink for whoever has
 *  found the middle. */
export function hedges(maze: Maze): { stand: Brick[]; sink: Brick[] } {
  const rnd = mulberry32(maze.day + 1), bricks = small(BRICKS, 20, 2);
  const [stand, sink] = (['stands', 'sinks'] as const).map((which) => heap(
    bricks, MAZE_AREA, WALK, HEDGE, LEAF, rnd, (x, _, z) => hedgeAt(maze, x - MAZE_AREA.x, z - MAZE_AREA.z) === which,
  ));
  return { stand: [...stand, ...blindWays(maze, rnd)], sink };
}

/** Something at the end of every blind way, so that nobody goes one for nothing, and knows it again: a bench that looks back
 *  the way one came, a bush in a tub, or a ball of blossom on a foot of stone. (There is none on the straight way out.) */
function blindWays(maze: Maze, rnd: () => number): Brick[] {
  return deadEnds(maze).flatMap((cell) => {
    const [x, z] = Object.values(middleOf(cell)).map((v) => Math.round(v / METRES.stud));
    if (!x && z > 0) return [];
    const way = wayOut(maze, cell), on = (kind: Brick[]) => moved(kind, MAZE.x + x, WALK, MAZE.z + z);
    return on(pickWith(rnd, [
      () => turnedBy(moved(bench(WOOD, DARK[0]), 0, 0, -2), (6 - way) % 4),
      () => tubbed(BOX, rnd),
      () => [...heap(small(BRICKS, 4), { x: -1, z: -1, w: 2, d: 2 }, 0, 2, STONE, rnd, () => true), ...moved(ball(2, BLOSSOM, rnd), 0, 2 * BRICK, 0)],
    ])());
  });
}

/** All of the gardens but the hedges of the maze. */
export function gardens(): Brick[] {
  const rnd = mulberry32(17), bricks: Brick[] = [];
  const add = (...more: Brick[][]) => { for (const some of more) bricks.push(...some); };
  const floor = (area: Area, colours: readonly string[], where?: (x: number, z: number) => boolean) => add(lay(PLATES, area, WALK - 1, colours, rnd, where));
  // the walks: up from the gate, across from the maze to the chessboard, and round the fountain
  const round = (x: number, z: number, r: number) => Math.hypot(x + 0.5 - FOUNTAIN.x, z + 0.5 - FOUNTAIN.z) < r;
  const inMaze = (x: number, z: number) => x >= MAZE_AREA.x && x < MAZE_AREA.x + SIDE && z >= MAZE_AREA.z && z < MAZE_AREA.z + SIDE;
  const branch = (x: number, z: number, of: { x: number }) => z >= 34 && z < 56 && Math.abs(x + 0.5 - of.x) < 6;
  floor({ x: -190, z: -90, w: 380, d: 238 }, SAND, (x, z) => (
    inMaze(x, z) || (Math.abs(x + 0.5) < 8 && z >= -26) || (z >= 56 && z < 68 && Math.abs(x + 0.5) < 118) || round(x, z, 30)
    || branch(x, z, BOARD) || branch(x, z, MAZE)
  ));
  // the court of the chessboard
  const court = { x: BOARD.x - 46, z: BOARD.z - 46, w: 92, d: 102 }, half = 4 * SQUARE;
  floor(court, STONE, (x, z) => Math.max(Math.abs(x + 0.5 - BOARD.x), Math.abs(z + 0.5 - BOARD.z)) > half + 2);
  add(lay(small(PLATES, 24, 2), { x: BOARD.x - half - 2, z: BOARD.z - half - 2, w: 2 * half + 4, d: 2 * half + 4 }, BOARD_UP - 1, [BROWN], rnd,
    (x, z) => Math.max(Math.abs(x + 0.5 - BOARD.x), Math.abs(z + 0.5 - BOARD.z)) > half));
  for (let i = 0; i < 8; i++) {
    for (let k = 0; k < 8; k++) {
      bricks.push({
        what: 'basic/48_l420100', at: [BOARD.x + (i - 3.5) * SQUARE, BOARD_UP - BRICK, BOARD.z + (k - 3.5) * SQUARE], colour: (i + k) % 2 ? BLACK : WHITE,
      });
    }
  }
  add(fountain(rnd), terrace(rnd), wall(rnd), beds(rnd), lawns(rnd), courtyard(rnd), kingsRoom(rnd));
  return bricks;
}

/** The hedge round all of it, between piers of stone, and the gate in the middle of its south side. */
function wall(rnd: () => number): Brick[] {
  const { x, z, w, d } = GROUNDS, bricks: Brick[] = [], piers: [number, number][] = [], gate = 38;
  for (let i = 0; i <= 10; i++) piers.push([x + 1 + i * (w - 2) / 10, z + 1], [x + 1 + i * (w - 2) / 10, z + d - 1]);
  for (let i = 1; i < 7; i++) piers.push([x + 1, z + i * d / 7], [x + w - 1, z + i * d / 7]);
  const taken = (sx: number, sz: number) => piers.some(([px, pz]) => Math.max(Math.abs(sx + 0.5 - Math.round(px)), Math.abs(sz + 0.5 - Math.round(pz))) < 2);
  bricks.push(...heap(small(BRICKS, 20, 2), GROUNDS, 0, 4, LEAF, rnd, (sx, _, sz) => (
    (sx < x + 2 || sx >= x + w - 2 || sz < z + 2 || sz >= z + d - 2) && !taken(sx, sz) && !(sz > 0 && Math.abs(sx + 0.5) < gate / 2)
  )));
  for (const [px, pz] of piers.map((one) => one.map(Math.round))) {
    if (!px && pz > 0) continue; // (the gate is there)
    bricks.push(...moved([
      ...heap(small(BRICKS, 8, 2), { x: -2, z: -2, w: 4, d: 4 }, 0, 6, (y) => (y ? STONE : DARK), rnd, () => true),
      { what: 'slim/44_l395800', at: [0, 6 * BRICK, 0], colour: WHITE }, ...moved(ball(2.5, BOX, rnd), 0, 6 * BRICK + 1, 0),
    ], px, 0, pz));
  }
  // two towers of the gate, and an arch from one to the other
  const at = z + d - 2, tall = 12;
  for (const px of [-13, 13]) {
    bricks.push(...moved([
      ...heap(small(BRICKS, 16, 2), { x: -5, z: -4, w: 10, d: 8 }, 0, tall, (y) => (y < 2 ? DARK : y === tall - 2 ? [WHITE] : STONE), rnd, () => true),
      ...lay(PLATES, { x: -6, z: -5, w: 12, d: 10 }, tall * BRICK, [WHITE], rnd), ...moved(hipRoof(12, 10, BLUE), 0, tall * BRICK + 1, 0),
      ...lay(small(BRICKS, 4), { x: -1, z: -1, w: 2, d: 2 }, tall * BRICK + 1 + hipHigh(12, 10), [GOLD], rnd),
    ], px, 0, at));
  }
  bricks.push(...moved(heap(small(BRICKS, 12, 2), { x: -8, z: -2, w: 16, d: 4 }, 0, 4, (y) => (y === 3 ? [WHITE] : STONE), rnd, (sx, y) => (
    y > 2 || Math.abs(sx + 0.5) > [6, 4, 2][y]
  )), 0, 8 * BRICK, at), ...lay(PLATES, { x: -7, z: at - 2, w: 14, d: 4 }, tall * BRICK, [WHITE], rnd));
  return bricks;
}

/** what holds a bush together that is broader than its stem */
const PLATE_OF_LEAVES: Brick = { what: 'slim/44_l395800', at: [0, BRICK, 0], colour: LEAF[0] };

/** The flower beds between the fountain and the terrace: two long ones with a border of box, their flowers in the colours
 *  of the kingdom. */
function beds(rnd: () => number): Brick[] {
  return [-1, 1].flatMap((side) => {
    const bed: Area = { x: side < 0 ? -40 : 12, z: -30, w: 28, d: 52 }, mx = bed.x + bed.w / 2, mz = bed.z + bed.d / 2;
    const edge = (x: number, z: number) => Math.min(x - bed.x, bed.x + bed.w - 1 - x, z - bed.z, bed.z + bed.d - 1 - z);
    const bush = bed.d / 2 - 5, isBush = (x: number, z: number) => Math.abs(x + 0.5 - mx) < 1 && Math.abs(Math.abs(z + 0.5 - mz) - bush) < 1;
    const ring = (x: number, z: number) => Math.floor((Math.abs(x + 0.5 - mx) * 1.7 + Math.abs(z + 0.5 - mz)) / 4);
    return [
      ...lay(small(PLATES, 64), bed, 0, ['#3d7a2c', '#45842f'], rnd, (x, z) => edge(x, z) > 1),
      ...lay(small(BRICKS, 16, 2), bed, 0, BOX, rnd, (x, z) => edge(x, z) < 2),
      ...flowers(bed, 1, (x, z) => (edge(x, z) < 3 || isBush(x, z) || (x + z) % 2 || rnd() < 0.12 ? null : [GOLD, RED, '#e9e6de', BLUE, RED, GOLD][ring(x, z) % 6])),
      ...[-1, 1].flatMap((end) => moved([...lay(small(BRICKS, 4), { x: -1, z: -1, w: 2, d: 2 }, 0, LEAF, rnd), PLATE_OF_LEAVES, ...moved(cone(3.4, 9, LEAF, rnd), 0, BRICK + 1, 0)], mx, 1, mz + end * bush)),
    ];
  });
}

/** the leaf of a water lily */
export const LILY: ModelFile = 'cylindrical/08_l474000';

/** The lawns on both sides of the avenue: trees along it, an orchard in blossom to the west, a pool to the east. */
function lawns(rnd: () => number): Brick[] {
  const bricks: Brick[] = [];
  for (const z of [98, 120]) for (const x of [-17, 17]) bricks.push(...moved(tree(5, 5.5, BARK, LEAF, rnd), x, 0, z));
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) bricks.push(...moved(tree(4, 4.4, BARK, BLOSSOM, rnd), -52 - i * 30 + (k % 2) * 12, 0, 88 + k * 22));
  for (const x of [-100, -76, -52, 52, 76, 100]) for (const z of [53, 71]) if (Math.abs(x) !== 100 || z > 60) bricks.push(...moved(tubbed(LEAF, rnd), x, 0, z));
  const rim = (x: number, z: number) => Math.min(x - POOL.x, POOL.x + POOL.w - 1 - x, z - POOL.z, POOL.z + POOL.d - 1 - z) < 2;
  bricks.push(...lay(PLATES, POOL, 0, ['#2f5f80', '#2a5674'], rnd, (x, z) => !rim(x, z)), ...lay(small(BRICKS, 16, 2), POOL, 0, STONE, rnd, rim));
  // water lilies, no two on one spot, and some of them in flower
  for (let x = POOL.x + 6; x < POOL.x + POOL.w - 5; x += 6) {
    for (let z = POOL.z + 6; z < POOL.z + POOL.d - 5; z += 6) {
      if (rnd() < 0.7) continue;
      const at = [x + Math.floor(rnd() * 3), z + Math.floor(rnd() * 3)];
      bricks.push({ what: LILY, at: [at[0], 2, at[1]], turn: Math.floor(rnd() * 4), colour: pickWith(rnd, BOX) });
      if (rnd() < 0.5) bricks.push({ what: 'cylindrical/02_l458900', at: [at[0], 2 + measured(LILY)[1] / 3.2, at[1]], colour: pickWith(rnd, BLOSSOM) });
    }
  }
  for (const [x, z] of [[42, 84], [168, 84], [168, 126], [42, 126]]) bricks.push(...moved(tree(5, 5.5, BARK, LEAF, rnd), x, 0, z));
  return bricks;
}

/** What stands round the chessboard: a low hedge, benches for whoever looks on, and a knight and a castle cut out of box */
function courtyard(rnd: () => number): Brick[] {
  const { x, z } = BOARD, hedge: Area = { x: x - 48, z: z - 48, w: 96, d: 106 };
  const bricks = heap(small(BRICKS, 20, 2), hedge, 0, 2, BOX, rnd, (sx, _, sz) => (
    Math.min(sx - hedge.x, hedge.x + hedge.w - 1 - sx, sz - hedge.z, hedge.z + hedge.d - 1 - sz) < 2 && !(sz > z && Math.abs(sx + 0.5 - x) < 6)
  ));
  for (let i = -2; i <= 2; i++) {
    for (const [bx, bz, turn] of [[x - 43, z + i * 15, 1], [x + 43, z + i * 15, 3], [x + i * 15, z - 43, 0]] as const) {
      bricks.push(...turnedBy(bench(WOOD, DARK[0]), turn).map((one): Brick => ({ ...one, at: [one.at[0] + bx, one.at[1] + WALK, one.at[2] + bz] })));
    }
  }
  bricks.push(...moved(topiary(KNIGHT, rnd), x - 13, 0, z + 63), ...moved(topiary(ROOK, rnd), x + 13, 0, z + 63));
  return bricks;
}

/** bushes cut to the shape of two chessmen, seen from the side: a mark for each stud, a line for each course */
const KNIGHT = ['  ##    ', '  ####  ', ' ###### ', ' #######', '########', '######  ', ' ####   ', ' #####  ', ' ###### ', '########'];
const ROOK = ['## ## ##', '########', '########', ' ###### ', ' ###### ', ' ###### ', ' ###### ', ' ###### ', '########', '########'];
const topiary = (shape: readonly string[], rnd: () => number): Brick[] => [
  ...lay(PLATES, { x: -5, z: -5, w: 10, d: 10 }, 0, [WHITE], rnd),
  ...heap(small(BRICKS, 12, 2), { x: -4, z: -2, w: 8, d: 4 }, 1, shape.length, LEAF, rnd, (sx, y) => shape[shape.length - 1 - y][sx + 4] === '#'),
];

/** the room in the middle of the maze: what the King's statue stands on */
function kingsRoom(rnd: () => number): Brick[] {
  return moved([
    ...lay(small(PLATES, 48), { x: -6, z: -6, w: 12, d: 12 }, 0, STONE, rnd), ...heap(small(BRICKS, 16, 2), { x: -4, z: -4, w: 8, d: 8 }, 1, 1, [WHITE], rnd, () => true),
    ...heap(small(BRICKS, 16, 2), { x: -3, z: -3, w: 6, d: 6 }, 1 + BRICK, 2, STONE, rnd, () => true), ...lay(TILES, { x: -3, z: -3, w: 6, d: 6 }, 1 + 3 * BRICK, [WHITE], rnd),
  ], MAZE.x, WALK, MAZE.z);
}

function fountain(rnd: () => number): Brick[] {
  const { x, z } = FOUNTAIN, r = 15, around = { x: x - r - 1, z: z - r - 1, w: 2 * r + 2, d: 2 * r + 2 };
  const far = (sx: number, sz: number) => Math.hypot(sx + 0.5 - x, sz + 0.5 - z), isRim = (sx: number, sz: number) => far(sx, sz) < r && far(sx, sz) >= r - 2.2;
  return [
    ...lay(small(PLATES, 48), around, WALK, ['#3f6f8f', '#386581'], rnd, (sx, sz) => far(sx, sz) < r - 2.2 && far(sx, sz) >= 4.3),
    ...heap(small(BRICKS, 8, 2), around, WALK, 2, STONE, rnd, (sx, _, sz) => isRim(sx, sz)),
    ...lay(small(TILES, 4), around, WALK + 2 * BRICK, [WHITE], rnd, isRim),
    ...heap(small(BRICKS, 12), around, WALK, 6, DARK, rnd, (sx, y, sz) => far(sx, sz) < (y < 2 ? 4.3 : y < 4 ? 2.3 : 1.5)),
    ...moved(dish(STONE[0]), x, WALK + 6 * BRICK, z),
    ...pile('cylindrical/06_l394100', x, z, WALK + 7 * BRICK, 2, WHITE),
    ...pile('cylindrical/16_l622200', x, z, WALK + 9 * BRICK, 1, WHITE),
    ...pile('cylindrical/02_l458900', x, z, WALK + 10 * BRICK, 1, GOLD),
  ];
}

function terrace(rnd: () => number): Brick[] {
  const { x, z, w, d, high } = TERRACE, foot = z + d;
  const isWall = (sx: number, sz: number) => Math.min(sx - x, x + w - 1 - sx, sz - z, foot - 1 - sz) < 2; // (it is filled with earth)
  // the steps come down to the south, two studs to a step, between two cheeks; they lie on plates, which are the lowest of them, so
  // that the last one is no higher than the others (the floor up there is a plate thick, and nobody steps up so much at once)
  const steps: Area = { x: -10, z: foot, w: 20, d: 2 * high };
  return [
    ...heap(small(BRICKS, 16, 2), TERRACE, 0, high, (y) => (y === high - 1 ? [WHITE] : y < 2 ? DARK : STONE), rnd, (sx, _, sz) => isWall(sx, sz)),
    ...lay(PLATES, TERRACE, high * BRICK, SAND, rnd),
    ...lay(PLATES, steps, 0, STONE, mulberry32(3)),
    ...Array.from({ length: high }, (_, y) => lay(small(BRICKS, 16, 2), steps, y * BRICK + 1, STONE, rnd, (sx, sz) => (
      Math.floor((sz - foot) / 2) < high - y + (Math.abs(sx + 0.5) > 8 ? 1 : -1)
    ))).flat(),
    ...moved(pavilion(rnd), 0, high * BRICK + 1, z + 15),
  ];
}

/** the Queen's pavilion, over its own middle: columns on three sides and an open front, and a roof as
 *  blue as the King's banners */
function pavilion(rnd: () => number): Brick[] {
  const bricks: Brick[] = [], tall = 9;
  for (const [cx, cz] of [[-9, -9], [0, -9], [9, -9], [-9, 0], [9, 0], [-9, 9], [9, 9]]) {
    bricks.push(...pile('cylindrical/06_l394100', cx, cz, 0, tall, WHITE));
  }
  const over: Area = { x: -12, z: -12, w: 24, d: 24 };
  bricks.push(...lay(small(BRICKS, 16, 2), over, tall * BRICK, [WHITE], rnd, (x, z) => Math.max(Math.abs(x + 0.5), Math.abs(z + 0.5)) > 9));
  const roof = (tall + 1) * BRICK + 2, top = roof + hipHigh(24, 24);
  bricks.push(...[1, 2].flatMap((under) => lay(PLATES, over, roof - under, [GOLD], rnd)), ...moved(hipRoof(24, 24, BLUE), 0, roof, 0));
  return [...bricks, { what: 'slim/34_l303100', at: [0, top, 0], colour: BLUE }, ...pile('cylindrical/02_l458900', 0, 0, top + 1, 1, GOLD)];
}

/** What is set down among the bricks: the King's flags on the gate and the terrace, and torches where one goes in. */
export const DRESSING: readonly SetDown[] = [
  ...[-13, 13].map((x) => flagOn(x * METRES.stud, (GROUNDS.z + GROUNDS.d - 2) * METRES.stud, (12 * BRICK + 1 + hipHigh(12, 10) + BRICK) * METRES.plate)),
  ...[[1, 1], [1, TERRACE.d - 1], [TERRACE.w - 1, 1], [TERRACE.w - 1, TERRACE.d - 1]].map(([x, z]) => (
    flagOn((TERRACE.x + x) * METRES.stud, (TERRACE.z + z) * METRES.stud, (TERRACE.high * BRICK + 1) * METRES.plate)
  )),
  ...[[-10, 152], [10, 152], [MAZE.x - 8, 48], [MAZE.x + 8, 48], [BOARD.x - 8, 38], [BOARD.x + 8, 38]].map(([x, z]): SetDown => (
    { what: 'torch', x: x * METRES.stud, z: z * METRES.stud }
  )),
];
