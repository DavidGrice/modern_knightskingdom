// What is solid of a piece, and of anything else that is one of the original's models: a few boxes. They stop people and
// shots, and carry whoever stands on them (game/solids.ts has all there are in a world).
//
// Nobody types them in. As the models' sizes are (modelSizes.ts), they are measured from the models' own triangles, by
// `npx vitest run src/game/data/shapes.test.ts -u` on a machine that has the files, and kept in pieceShapes.measured.json.
// So an arch is open below, a wall is as thick as its stone, and a tower has a floor behind its battlements.
import type { Size } from '../types';
import { layOut, type Build } from './builds';
import { BUILDABLE_BY_ID } from './buildables/catalog';
import { measured, type ModelFile } from './modelSizes';
import MEASURED from './pieceShapes.measured.json';

/** A cell of the lattice that a model is measured in: half a stud, a plate and half a stud, in units of the models' files. */
export const CELL = [4, 3.2, 4] as const;

/** a box of cells, from its low corner to its high one */
export type CellBox = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

/** What is solid of a model as it stands at a turn of 0: boxes of cells, counted from where its lattice begins on the ground
 *  (in units, from the middle of the model's foot). `opens` is what of a door, a window or a gate is not there when it
 *  stands open, and `spans` what of a drawbridge is there only while it is down. */
export interface Measured {
  from: readonly [x: number, z: number];
  solid: readonly CellBox[];
  opens?: readonly CellBox[];
  spans?: readonly CellBox[];
}

/** a box of something solid: from where to where it reaches, in metres from the middle of the thing's foot */
export type Block = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

/** All that is solid of a thing, as it stands at a turn of 0. */
export interface Shape {
  readonly blocks: readonly Block[];
  /** how far from the upright through the middle of its foot any of it is, and between which heights */
  readonly reach: number;
  readonly low: number;
  readonly top: number;
}

export const shapeFrom = (blocks: readonly Block[]): Shape => ({
  blocks,
  reach: Math.max(0, ...blocks.map(([x0, , z0, x1, , z1]) => Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)))),
  low: Math.min(...blocks.map(([, y0]) => y0)),
  top: Math.max(...blocks.map(([, , , , y1]) => y1)),
});

/** as solid as a box of its size */
export const boxShape = ([w, h, d]: Size): Shape => shapeFrom([[-w / 2, 0, -d / 2, w / 2, h, d / 2]]);

/** in so many steps a slope is told */
const STEPS = 3;
/** as solid as a ridge tent of its size, whose ridge runs along z */
export const tentShape = ([w, h, d]: Size): Shape => shapeFrom(Array.from({ length: STEPS }, (_, i): Block => {
  const half = (w / 2) * (1 - (i + 0.5) / STEPS);
  return [-half, (h * i) / STEPS, -d / 2, half, (h * (i + 1)) / STEPS, d / 2];
}));

const within = (v: number, half: number): number => Math.max(-half, Math.min(half, v));

/** The boxes of a model with `unit` metres to a unit of its file: as it is there, or as it stands open, or shut. The cells at
 *  its edges are cut off where it ends. */
function blocksOf(file: ModelFile, unit: number, open?: boolean): Block[] {
  const { from: [fx, fz], solid, opens = [], spans = [] } = (MEASURED as unknown as Readonly<Record<ModelFile, Measured>>)[file];
  const [w, h, d] = measured(file);
  const x = (cell: number) => within(fx + cell * CELL[0], w / 2) * unit, z = (cell: number) => within(fz + cell * CELL[2], d / 2) * unit;
  const y = (cell: number) => Math.min(cell * CELL[1], h) * unit;
  return [...solid, ...(open ? [] : opens), ...(open === false ? [] : spans)].map(([x0, y0, z0, x1, y1, z1]) => [x(x0), y(y0), z(z0), x(x1), y(y1), z(z1)]);
}

/** A model by itself, as solid as it is. Of a castle's gate and of a drawbridge one says whether they stand open: in their
 *  files the one is shut, and the other down. */
export const modelShape = (file: ModelFile, unit: number, open?: boolean): Shape => shapeFrom(blocksOf(file, unit, open));

/** a block turned to the left by so many quarters about the upright through the origin */
export function turned([x0, y0, z0, x1, y1, z1]: Block, quarters: number): Block {
  return quarters <= 0 ? [x0, y0, z0, x1, y1, z1] : turned([z0, y0, -x1, z1, y1, -x0], quarters - 1);
}

/** how near two sides of blocks are to each other if they are to count as one (metres) */
const FLUSH = 1e-3;

/** every two that lie end to end along an axis, and are as wide as each other, as one */
function joinedAlong(axis: 0 | 1 | 2, blocks: readonly Block[]): Block[] {
  const sides = [0, 1, 2, 3, 4, 5].filter((i) => i % 3 !== axis), kept: [number, number, number, number, number, number][] = [];
  for (const block of [...blocks].sort((a, b) => a[axis] - b[axis])) {
    const before = kept.find((k) => block[axis] < k[axis + 3] + FLUSH && sides.every((i) => Math.abs(block[i] - k[i]) < FLUSH));
    if (before) before[axis + 3] = Math.max(before[axis + 3], block[axis + 3]);
    else kept.push([...block]);
  }
  return kept;
}

/** The same with fewer blocks: a wall that is laid of bricks is one then. */
export function joined(blocks: readonly Block[]): readonly Block[] {
  const fewer = joinedAlong(1, joinedAlong(2, joinedAlong(0, blocks)));
  return fewer.length < blocks.length ? joined(fewer) : blocks;
}

/** a build of the original's models (builds.ts), as solid as its bricks are together */
export function buildShape(build: Build, open = false): Shape {
  const { bricks } = layOut(build);
  // (a drawbridge among what the player builds stays down: `|| undefined`)
  const blocks = bricks.flatMap(({ what, x, y, z, yaw }) => blocksOf(what, build.unit, open || undefined).map((block): Block => {
    const [x0, y0, z0, x1, y1, z1] = turned(block, Math.round(yaw / (Math.PI / 2)));
    return [x0 + x, y0 + y, z0 + z, x1 + x, y1 + y, z1 + z];
  }));
  return shapeFrom(bricks.length > 1 ? joined(blocks) : blocks);
}

const shapes = new Map<string, Shape>();

/** What is solid of a piece of the catalogue, or with `open` what still is when it stands open; `times` as large. What
 *  is no build yet (Richard's jail) is as solid as a box of its size, and so is one that `burns`, or that something is
 *  `hung` on. */
export function shapeOf(type: string, open = false, times = 1): Shape {
  const key = `${type} ${open} ${times}`;
  let shape = shapes.get(key);
  if (!shape) {
    if (times === 1) {
      const piece = BUILDABLE_BY_ID[type];
      shape = piece?.made && !piece.burns && !piece.hung ? buildShape(piece.made, open) : boxShape(piece?.size ?? [1, 1, 1]);
    } else shape = shapeFrom(shapeOf(type, open).blocks.map((block) => block.map((v) => v * times) as unknown as Block));
    shapes.set(key, shape);
  }
  return shape;
}
