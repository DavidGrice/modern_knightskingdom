// What of a model is solid, found from its triangles: what data/pieceShapes.measured.json holds (game/data/shapes.ts).
//
// The triangles alone do not say it, for a brick is a hollow thing with thin walls. So the model is stood in a lattice of
// small cells. One is solid if a triangle goes through it, or if there is no way into it from outside: from a cell to the
// next there is none where a triangle lies between them. All that is solid is told as a few boxes of cells.
import * as THREE from 'three';
import { isCloth } from '@/lib/cloth';
import { isFlame } from '@/lib/flames';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { CELL, shapeFrom, type Block, type CellBox, type Measured } from '@/game/data/shapes';
import { frameOf } from '@/game/playerPhysics/body';
import { trapsIn } from './traps';

/** How much of a cell, at each of its sides, is that side and not its inside: a wall that is not quite where a side of the
 *  lattice is counts as being there. */
const SIDE = 0.15;
/** how many cells high, and how wide, a hollow under a brick can be: shut in all round and roofed over, it is no way in */
const HOLLOW = { high: 3, wide: 12 };
/** what of a model is out of its place when it stands open, what is in its place only then, and what gives way to whoever comes */
const OPENS = /^(leaf|portcullis) /, SPANS = /^drawbridge /, GIVES = /^beam /;
const isIn = (mesh: THREE.Object3D, called: RegExp): boolean => {
  for (let o: THREE.Object3D | null = mesh; o; o = o.parent) if (called.test(o.name)) return true;
  return false;
};

type Three = readonly [x: number, y: number, z: number];
const AXES = [0, 1, 2] as const;

/** the triangles of `thing` where it stands, those that open, those of a drawbridge and the others; a fire's and a flag's are
 *  none of them */
function trianglesOf(thing: THREE.Object3D): Record<'stays' | 'opens' | 'spans', THREE.Triangle[]> {
  thing.updateWorldMatrix(true, true);
  const found: ReturnType<typeof trianglesOf> = { stays: [], opens: [], spans: [] };
  for (const mesh of meshesOf(thing)) {
    if (isCloth(mesh) || materialsOf(mesh).some(isFlame) || isIn(mesh, GIVES)) continue;
    const corners = mesh.geometry.getAttribute('position'), order = mesh.geometry.getIndex();
    const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(corners, order ? order.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    const into = found[isIn(mesh, OPENS) ? 'opens' : isIn(mesh, SPANS) ? 'spans' : 'stays'];
    for (let i = 0; i < (order ?? corners).count; i += 3) {
      const triangle = new THREE.Triangle(corner(i), corner(i + 1), corner(i + 2));
      if (triangle.getArea() > 1e-6) into.push(triangle);
    }
  }
  return found;
}

const boxAbout = (triangles: readonly THREE.Triangle[]): THREE.Box3 => (
  new THREE.Box3().setFromPoints(triangles.flatMap(({ a, b, c }) => [a, b, c]))
);

/** where the lattice's sides are along an axis, to a tenth of a unit: where the most of the surface is that faces that way */
function sidesAlong(axis: 0 | 2, triangles: readonly THREE.Triangle[]): number {
  const step = CELL[axis], areas = new Map<number, number>(), way = new THREE.Vector3();
  for (const triangle of triangles) {
    if (Math.abs(triangle.getNormal(way).getComponent(axis)) < 0.999) continue;
    const at = Math.round(THREE.MathUtils.euclideanModulo(triangle.a.getComponent(axis), step) * 10) % (step * 10);
    areas.set(at, (areas.get(at) ?? 0) + triangle.getArea());
  }
  let most = 0, side = 0;
  for (const [at, area] of areas) if (area > most) { most = area; side = at / 10; }
  return side;
}

/** A lattice with a model in it: where it begins, and how many cells it has each way. It has a row of empty ones to every
 *  side of the model and over it: the outside. Under it is the ground. */
interface Lattice { from: Three; n: Three }

function latticeAbout(triangles: readonly THREE.Triangle[]): Lattice {
  const { min, max } = boxAbout(triangles), sides: Three = [sidesAlong(0, triangles), 0, sidesAlong(2, triangles)];
  // (what is less than a third of a unit past a side is not past it)
  const from = AXES.map((i) => (i === 1 ? 0 : (Math.floor((min.getComponent(i) - sides[i] + 0.3) / CELL[i]) - 1) * CELL[i] + sides[i]));
  const n = AXES.map((i) => Math.max(1, Math.ceil((max.getComponent(i) - from[i] - 0.3) / CELL[i])) + 1);
  return { from: from as unknown as Three, n: n as unknown as Three };
}

const cellsOf = ({ n }: Lattice): number => n[0] * n[1] * n[2];
const nth = ({ n }: Lattice, x: number, y: number, z: number): number => (x * n[1] + y) * n[2] + z;

/** which cells of the lattice are solid (1) if these are all the triangles there are */
function solidCells(lattice: Lattice, triangles: readonly THREE.Triangle[]): Uint8Array {
  const { from, n } = lattice, all = cellsOf(lattice);
  const solid = new Uint8Array(all), shut = AXES.map(() => new Uint8Array(all)); // `shut`: the side towards the cell before it
  const part = new THREE.Box3();
  /** whether a triangle goes through the inside of a cell, or (`side`) lies in its side towards the one before it that way */
  const meets = (triangle: THREE.Triangle, cell: Three, side: number): boolean => {
    for (const i of AXES) {
      part.min.setComponent(i, from[i] + (cell[i] + (i === side ? -SIDE : SIDE)) * CELL[i]);
      part.max.setComponent(i, from[i] + (cell[i] + (i === side ? SIDE : 1 - SIDE)) * CELL[i]);
    }
    return part.intersectsTriangle(triangle);
  };
  for (const triangle of triangles) {
    const { min, max } = boxAbout([triangle]);
    const [x0, y0, z0] = AXES.map((i) => Math.max(0, Math.floor((min.getComponent(i) - from[i]) / CELL[i] - SIDE)));
    const [x1, y1, z1] = AXES.map((i) => Math.min(n[i] - 1, Math.floor((max.getComponent(i) - from[i]) / CELL[i] + SIDE)));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const cell: Three = [x, y, z], k = nth(lattice, x, y, z);
      if (!solid[k] && meets(triangle, cell, -1)) solid[k] = 1;
      for (const i of AXES) if (!shut[i][k] && meets(triangle, cell, i)) shut[i][k] = 1;
    }
  }

  /** the cell next to one, `way` along an axis, and whether nothing lies between the two; -1 at the end of the lattice */
  const next = (cell: number[], axis: 0 | 1 | 2, way: 1 | -1): { k: number; open: boolean } => {
    const to = [...cell];
    to[axis] += way;
    if (to[axis] < 0 || to[axis] >= n[axis]) return { k: -1, open: false };
    const k = nth(lattice, to[0], to[1], to[2]);
    return { k, open: !solid[k] && !shut[axis][way === 1 ? k : nth(lattice, cell[0], cell[1], cell[2])] };
  };
  // from outside in, by every way there is
  const reached = new Uint8Array(all), corner = [0, n[1] - 1, 0], queue = [corner];
  reached[nth(lattice, 0, n[1] - 1, 0)] = 1;
  for (let cell = queue.pop(); cell; cell = queue.pop()) {
    for (const axis of AXES) for (const way of [1, -1] as const) {
      const { k, open } = next(cell, axis, way);
      if (!open || reached[k]) continue;
      reached[k] = 1;
      const to = [...cell];
      to[axis] += way;
      queue.push(to);
    }
  }
  for (let k = 0; k < all; k++) if (!reached[k]) solid[k] = 1;

  /** whether there is something in the way within so many cells of one */
  const shutIn = (cell: Three, axis: 0 | 1 | 2, way: 1 | -1, within: number): boolean => {
    const at = [...cell];
    for (let i = 0; i < within; i++) {
      const { k, open } = next(at, axis, way);
      if (k < 0) return false;
      if (!open) return true;
      at[axis] += way;
    }
    return false;
  };
  const hollow: number[] = [];
  for (let x = 1; x < n[0] - 1; x++) for (let y = 0; y < n[1] - 1; y++) for (let z = 1; z < n[2] - 1; z++) {
    const cell: Three = [x, y, z], k = nth(lattice, x, y, z);
    if (!solid[k] && shutIn(cell, 1, 1, HOLLOW.high)
      && ([0, 2] as const).every((axis) => shutIn(cell, axis, 1, HOLLOW.wide) && shutIn(cell, axis, -1, HOLLOW.wide))) hollow.push(k);
  }
  for (const k of hollow) solid[k] = 1;
  return solid;
}

/** how many of the `marked` cells there are in a box, whichever is asked about */
function counting(lattice: Lattice, marked: Uint8Array): (box: CellBox) => number {
  const { n: [nx, ny, nz] } = lattice, row = nz + 1, slice = (ny + 1) * row, sums = new Int32Array((nx + 1) * slice);
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) {
    const k = (x + 1) * slice + (y + 1) * row + z + 1;
    sums[k] = marked[nth(lattice, x, y, z)] + sums[k - 1] + sums[k - row] + sums[k - slice]
      - sums[k - row - 1] - sums[k - slice - 1] - sums[k - slice - row] + sums[k - slice - row - 1];
  }
  return ([x0, y0, z0, x1, y1, z1]) => {
    const upTo = (x: number, y: number, z: number) => sums[x * slice + y * row + z];
    return upTo(x1, y1, z1) - upTo(x0, y1, z1) - upTo(x1, y0, z1) - upTo(x1, y1, z0)
      + upTo(x0, y0, z1) + upTo(x0, y1, z0) + upTo(x1, y0, z0) - upTo(x0, y0, z0);
  };
}

const volume = ([x0, y0, z0, x1, y1, z1]: CellBox): number => (x1 - x0) * (y1 - y0) * (z1 - z0);
const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;

/** Boxes that hold all the solid cells and no other, few of them: always the one next that holds the most of what no box does
 *  yet. They may reach into one another. */
function boxesOf(lattice: Lattice, solid: Uint8Array): CellBox[] {
  const { n } = lattice, solids = counting(lattice, solid), found = new Map<number, CellBox>();
  // every cell's: as far as it can be grown along one axis, then along the next and the last
  for (let x = 0; x < n[0]; x++) for (let y = 0; y < n[1]; y++) for (let z = 0; z < n[2]; z++) {
    if (!solid[nth(lattice, x, y, z)]) continue;
    for (const order of ORDERS) {
      const box: [number, number, number, number, number, number] = [x, y, z, x + 1, y + 1, z + 1];
      for (const axis of order) {
        const layer: typeof box = [...box], full = volume(box) / (box[axis + 3] - box[axis]);
        for (; box[axis + 3] < n[axis]; box[axis + 3]++) {
          layer[axis] = box[axis + 3];
          layer[axis + 3] = box[axis + 3] + 1;
          if (solids(layer) < full) break;
        }
        for (; box[axis] > 0; box[axis]--) {
          layer[axis] = box[axis] - 1;
          layer[axis + 3] = box[axis];
          if (solids(layer) < full) break;
        }
      }
      found.set(box.reduce((key, v) => key * 256 + v, 0), box);
    }
  }
  // (by how much they would hold: that only gets less)
  const worth: CellBox[][] = [], taken: CellBox[] = [], left = solid.slice();
  for (const box of found.values()) (worth[volume(box)] ??= []).push(box);
  let holds = solids;
  for (let much = worth.length - 1; much > 0; much--) {
    for (const box of worth[much] ?? []) {
      const now = holds(box);
      if (now < much) {
        if (now > 0) (worth[now] ??= []).push(box);
        continue;
      }
      taken.push(box);
      for (let x = box[0]; x < box[3]; x++) for (let y = box[1]; y < box[4]; y++) left.fill(0, nth(lattice, x, y, box[2]), nth(lattice, x, y, box[5]));
      holds = counting(lattice, left);
    }
  }
  return taken;
}

/** Raises the floor by a cell wherever somebody would be caught (traps.ts), if the thing is built with so many metres to a unit:
 *  in a tower that has nothing but windows, in a shaft. Says whether there was any such place. */
function fillTraps(lattice: Lattice, solid: Uint8Array, { min, max }: THREE.Box3, unit: number): boolean {
  const { from, n } = lattice, end = [...min.toArray(), ...max.toArray()], { r } = frameOf(false);
  const edge = (cell: number, i: number) => {
    const at = from[i % 3] + cell * CELL[i % 3];
    return (i < 3 ? Math.max(end[i], at) : Math.min(end[i], at)) * unit;
  };
  const traps = trapsIn(shapeFrom(boxesOf(lattice, solid).map((box) => box.map(edge) as unknown as Block)));
  /** the cells along an axis whose middle is less than `r` from somebody */
  const beside = (axis: 0 | 2, at: number): number[] => (
    Array.from({ length: n[axis] }, (_, cell) => cell).filter((cell) => Math.abs((from[axis] + (cell + 0.5) * CELL[axis]) * unit - at) < r)
  );
  for (const { x, y, z } of traps) {
    const row = Math.round(y / (CELL[1] * unit));
    for (const i of beside(0, x)) for (const k of beside(2, z)) solid[nth(lattice, i, row, k)] = 1;
  }
  return traps.length > 0;
}

/** What is solid of `thing` as it stands (game/data/shapes.ts), one unit of the lattice being one of its own. If it is built,
 *  with so many metres to a unit (`units`), nobody is caught in it. */
export function solidOf(thing: THREE.Object3D, units: readonly number[] = []): Measured {
  const { stays, opens, spans } = trianglesOf(thing), all = [...stays, ...opens, ...spans];
  if (!all.length) return { from: [0, 0], solid: [] };
  const lattice = latticeAbout(all), tenths = (v: number) => Math.round(v * 10) / 10 || 0, solid = solidCells(lattice, stays);
  while (units.some((unit) => fillTraps(lattice, solid, boxAbout(all), unit)));
  // (told without the row of empty cells round it)
  const told = (cells: Uint8Array) => boxesOf(lattice, cells).map(([x0, y0, z0, x1, y1, z1]): CellBox => [x0 - 1, y0, z0 - 1, x1 - 1, y1, z1 - 1]);
  return {
    from: [tenths(lattice.from[0] + CELL[0]), tenths(lattice.from[2] + CELL[2])],
    solid: told(solid), ...(opens.length ? { opens: told(solidCells(lattice, opens)) } : {}),
    ...(spans.length ? { spans: told(solidCells(lattice, spans)) } : {}),
  };
}
