// How high a piece of ground is at a spot, and what stands in the way on it, without asking every one of its triangles.
//
// A ray through a world's bake asks all of its parts, and every triangle of each part the ray comes near: some 15,000 at
// the Tourney Grounds, for every person, animal and tent peg, on every frame. Here the triangles are sorted once, by the
// squares they lie over seen from above, and a question looks only at the few over its own square.
//
// "The ground" at a spot is its highest surface, as a ray from the sky finds it, and all below that is under the ground.
// Three only: a leaf.
import * as THREE from 'three';
import { materialsOf } from '@/lib/meshesOf';

export interface GroundIndex {
  /** the highest surface over (x, z), or null where there is none */
  heightAt(x: number, z: number): number | null;
  /** Where a body that goes to (x, z), `r` wide to every side, stops for the walls, posts and rocks there: for all of the
   *  ground that is higher than `above`. That is (x, z) itself when it is clear of them, and else straight off the nearest
   *  one's side, so that whoever walks into a wall slantwise slides along it. Null when (x, z) lies under one. */
  keepOff(x: number, z: number, r: number, above: number): { x: number; z: number } | null;
  /** whether a body that stands at (x, z), `r` wide to every side, is clear of all of the ground that is higher than `above` */
  roomAt(x: number, z: number, r: number, above: number): boolean;
  /** how far along the straight way from `a` to `b`, 0 to 1, it first comes under the ground; null when it never does. With
   *  `fromAbove` only where it goes down through it, and not where it is under it as soon as there is any. */
  meets(ax: number, ay: number, az: number, bx: number, by: number, bz: number, fromAbove?: boolean): number | null;
  /** how far the ground reaches, or null when there is none at all */
  readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null;
  /** All of it at once, for whoever would ask for its height everywhere: about a quarter of the time that takes. */
  survey(): Survey;
}

/** The heights of a whole piece of ground, read off at every full metre. */
export interface Survey {
  /** where the first of the points lies: `cols` of them to a row, each a metre east of the last, and the rows a metre apart
   *  from north to south */
  readonly x0: number;
  readonly z0: number;
  readonly cols: number;
  readonly rows: number;
  /** the highest surface over each point, or NaN where there is none: as over the outermost, all the way round */
  readonly heights: Float32Array;
  /** and which of these materials that the ground `wears` is on it there */
  readonly on: Uint16Array;
  readonly wears: readonly THREE.Material[];
}

/** Two surveys as one: `over` wherever that has any ground, and what lies `under` it everywhere else. */
export function overlaid(over: Survey, under: Survey): Survey {
  const x0 = Math.min(over.x0, under.x0), z0 = Math.min(over.z0, under.z0);
  const cols = Math.max(over.x0 + over.cols, under.x0 + under.cols) - x0, rows = Math.max(over.z0 + over.rows, under.z0 + under.rows) - z0;
  const heights = new Float32Array(cols * rows).fill(NaN), on = new Uint16Array(cols * rows);
  const lay = (one: Survey, first: number) => one.heights.forEach((y, n) => {
    if (Number.isNaN(y)) return;
    const at = (Math.floor(n / one.cols) + one.z0 - z0) * cols + (n % one.cols) + one.x0 - x0;
    heights[at] = y;
    on[at] = first + one.on[n];
  });
  lay(under, 0);
  lay(over, under.wears.length);
  return { x0, z0, cols, rows, heights, on, wears: [...under.wears, ...over.wears] };
}

/** what is kept of a triangle: its third corner (x, y, z), how fast each of the first two corners' weights grows along x
 *  and along z from there, and how fast the height does */
const KEPT = 9;
/** a triangle seen edge on has no ground to stand on: this much of a square metre from above, or less */
const FLAT = 1e-8;
/** how far past a triangle's edge still counts, as a share of its size: two that share an edge leave no gap along it */
const EDGE = 1e-6;
/** squares per triangle: more of them take longer to fill, and leave less to look through */
const SQUARES_PER_TRIANGLE = 2;
const MIN_SQUARES = 64;
const MAX_SQUARES = 1 << 16;
/** a body is put off one wall and then off the next: this often, for where it is held between two there is no end to it */
const PUTS = 4;
/** and this much further than it has to be, so that it is clear of that one and not all but */
const HAIR = 1e-6;

const NOTHING: GroundIndex = {
  heightAt: () => null, keepOff: (x, z) => ({ x, z }), roomAt: () => true, meets: () => null, bounds: null,
  survey: () => ({ x0: 0, z0: 0, cols: 0, rows: 0, heights: new Float32Array(0), on: new Uint16Array(0), wears: [] }),
};

/** which of a mesh's materials is on its triangle that begins with the corner `i`: the only one, for most */
const wornAt = ({ material, geometry: { groups } }: THREE.Mesh, i: number): number => (
  Array.isArray(material) ? groups.find(({ start, count }) => i >= start && i < start + count)?.materialIndex ?? 0 : 0
);

/** Index the ground under `root` as it stands now. Every mesh in it counts, whether shown or not; an instanced one, whose
 *  triangles are drawn somewhere else, does not. */
export function indexGround(root: THREE.Object3D): GroundIndex {
  root.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  let most = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || !mesh.geometry.attributes.position) return;
    meshes.push(mesh);
    most += Math.floor(cornersOf(mesh.geometry) / 3);
  });

  // every triangle, in the world's coordinates
  const kept = new Float64Array(most * KEPT);
  const tops = new Float64Array(most);
  const boxes = new Float64Array(most * 4);
  const worn = new Uint16Array(most), wears: THREE.Material[] = [];
  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let count = 0;
  for (const mesh of meshes) {
    const { index, attributes: { position } } = mesh.geometry, first = wears.length;
    wears.push(...materialsOf(mesh));
    const corner = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    for (let i = 0, end = cornersOf(mesh.geometry) - 2; i < end; i += 3) {
      corner(a, i); corner(b, i + 1); corner(c, i + 2);
      const area = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (!(Math.abs(area) > FLAT)) continue;
      const ax = (b.z - c.z) / area, az = (c.x - b.x) / area, bx = (c.z - a.z) / area, bz = (a.x - c.x) / area;
      kept.set([
        c.x, c.y, c.z, ax, az, bx, bz,
        ax * (a.y - c.y) + bx * (b.y - c.y), az * (a.y - c.y) + bz * (b.y - c.y),
      ], count * KEPT);
      tops[count] = Math.max(a.y, b.y, c.y);
      worn[count] = first + wornAt(mesh, i);
      const minX = Math.min(a.x, b.x, c.x), maxX = Math.max(a.x, b.x, c.x);
      const minZ = Math.min(a.z, b.z, c.z), maxZ = Math.max(a.z, b.z, c.z);
      boxes.set([minX, maxX, minZ, maxZ], count * 4);
      bounds.minX = Math.min(bounds.minX, minX);
      bounds.maxX = Math.max(bounds.maxX, maxX);
      bounds.minZ = Math.min(bounds.minZ, minZ);
      bounds.maxZ = Math.max(bounds.maxZ, maxZ);
      count++;
    }
  }
  if (count === 0) return NOTHING;

  // the squares: enough of them that few triangles share one, whether the ground is a courtyard or a county
  const wide = bounds.maxX - bounds.minX, deep = bounds.maxZ - bounds.minZ;
  const squares = THREE.MathUtils.clamp(count * SQUARES_PER_TRIANGLE, MIN_SQUARES, MAX_SQUARES);
  const size = Math.sqrt((wide * deep) / squares);
  const cols = Math.floor(wide / size) + 1, rows = Math.floor(deep / size) + 1;
  const eachSquareOf = (t: number, visit: (square: number) => void) => {
    const i1 = Math.floor((boxes[t * 4 + 1] - bounds.minX) / size), j0 = Math.floor((boxes[t * 4 + 2] - bounds.minZ) / size);
    const j1 = Math.floor((boxes[t * 4 + 3] - bounds.minZ) / size);
    for (let i = Math.floor((boxes[t * 4] - bounds.minX) / size); i <= i1; i++) {
      for (let j = j0; j <= j1; j++) visit(i * rows + j);
    }
  };
  // which triangles lie over each square, all in one list: `from[s]` to `from[s + 1]` are square s's, the highest first
  const from = new Uint32Array(cols * rows + 1);
  for (let t = 0; t < count; t++) eachSquareOf(t, (s) => { from[s + 1]++; });
  for (let s = 0; s < cols * rows; s++) from[s + 1] += from[s];
  const over = new Uint32Array(from[cols * rows]);
  const next = from.slice();
  const highestFirst = Uint32Array.from({ length: count }, (_, t) => t).sort((p, q) => tops[q] - tops[p]);
  for (const t of highestFirst) eachSquareOf(t, (s) => { over[next[s]++] = t; });

  /** the point nearest to (x, z) of all of the ground that is higher than `above`, and how far away; `r` when none is nearer */
  const nearestAbove = (x: number, z: number, r: number, above: number): Near => {
    const col = (at: number) => THREE.MathUtils.clamp(Math.floor((at - bounds.minX) / size), 0, cols - 1);
    const row = (at: number) => THREE.MathUtils.clamp(Math.floor((at - bounds.minZ) / size), 0, rows - 1);
    const near: Near = { away: r, x: 0, z: 0 };
    const i1 = col(x + r), j0 = row(z - r), j1 = row(z + r);
    for (let i = col(x - r); i <= i1; i++) for (let j = j0; j <= j1; j++) {
      for (let k = from[i * rows + j], end = from[i * rows + j + 1]; k < end; k++) {
        if (tops[over[k]] <= above) break; // nor does any after it reach higher
        nearestOf(partAbove(kept, over[k] * KEPT, above), x, z, near);
      }
    }
    return near;
  };

  return {
    bounds,
    heightAt(x, z) {
      const i = Math.floor((x - bounds.minX) / size), j = Math.floor((z - bounds.minZ) / size);
      if (!(i >= 0 && i < cols && j >= 0 && j < rows)) return null;
      const square = i * rows + j;
      let best = -Infinity;
      for (let k = from[square], end = from[square + 1]; k < end; k++) {
        const t = over[k];
        if (tops[t] <= best) break; // nor does any after it reach higher
        best = Math.max(best, heightOf(kept, t * KEPT, x, z));
      }
      return best === -Infinity ? null : best;
    },
    survey() {
      const x0 = Math.floor(bounds.minX) - 1, z0 = Math.floor(bounds.minZ) - 1;
      const cols = Math.ceil(bounds.maxX) + 2 - x0, rows = Math.ceil(bounds.maxZ) + 2 - z0;
      const heights = new Float32Array(cols * rows).fill(-Infinity), on = new Uint16Array(cols * rows);
      for (let t = 0; t < count; t++) {
        const [minX, maxX, minZ, maxZ] = [boxes[t * 4], boxes[t * 4 + 1], boxes[t * 4 + 2], boxes[t * 4 + 3]];
        const last = Math.floor(maxX + EDGE) - x0, lastRow = Math.floor(maxZ + EDGE) - z0;
        for (let row = Math.ceil(minZ - EDGE) - z0; row <= lastRow; row++) {
          for (let col = Math.ceil(minX - EDGE) - x0; col <= last; col++) {
            const at = row * cols + col, y = heightOf(kept, t * KEPT, x0 + col, z0 + row);
            if (y <= heights[at]) continue;
            heights[at] = y;
            on[at] = worn[t];
          }
        }
      }
      for (let at = 0; at < heights.length; at++) if (heights[at] === -Infinity) heights[at] = NaN;
      return { x0, z0, cols, rows, heights, on, wears };
    },
    roomAt: (x, z, r, above) => nearestAbove(x, z, r, above).away === r,
    keepOff(x, z, r, above) {
      for (let put = 0; ; put++) {
        const near = nearestAbove(x, z, r, above);
        if (near.away === 0) return null;
        if (near.away === r || put === PUTS) return { x, z };
        const by = (r + HAIR) / near.away;
        x = near.x + (x - near.x) * by;
        z = near.z + (z - near.z) * by;
      }
    },
    meets(ax, ay, az, bx, by, bz, fromAbove = false) {
      const dx = bx - ax, dy = by - ay, dz = bz - az;
      let first = Infinity;
      // the squares it passes over, a column of them at a time: in each, the part of the way that lies in that column
      const i1 = Math.min(Math.floor((Math.max(ax, bx) - bounds.minX) / size), cols - 1);
      for (let i = Math.max(Math.floor((Math.min(ax, bx) - bounds.minX) / size), 0); i <= i1; i++) {
        const west = bounds.minX + i * size, east = west + size;
        const t0 = dx === 0 ? 0 : Math.max(0, ((dx > 0 ? west : east) - ax) / dx);
        const t1 = dx === 0 ? 1 : Math.min(1, ((dx > 0 ? east : west) - ax) / dx);
        const lowest = ay + dy * (dy < 0 ? t1 : t0), z0 = az + dz * t0, z1 = az + dz * t1;
        const j1 = Math.min(Math.floor((Math.max(z0, z1) - bounds.minZ) / size), rows - 1);
        for (let j = Math.max(Math.floor((Math.min(z0, z1) - bounds.minZ) / size), 0); j <= j1; j++) {
          for (let k = from[i * rows + j], end = from[i * rows + j + 1]; k < end; k++) {
            if (tops[over[k]] <= lowest) break; // nor does any after it reach up to it
            first = Math.min(first, comesUnder(kept, over[k] * KEPT, ax, ay, az, dx, dy, dz, fromAbove));
          }
        }
      }
      return first <= 1 ? first : null;
    },
  };
}

/** how high the kept triangle at `o` is over (x, z), or -Infinity where it does not lie over that */
function heightOf(kept: Float64Array, o: number, x: number, z: number): number {
  const dx = x - kept[o], dz = z - kept[o + 2];
  const wa = dx * kept[o + 3] + dz * kept[o + 4], wb = dx * kept[o + 5] + dz * kept[o + 6];
  return wa < -EDGE || wb < -EDGE || wa + wb > 1 + EDGE ? -Infinity : kept[o + 1] + dx * kept[o + 7] + dz * kept[o + 8];
}

/** the part of a way that is left as one bound after another is put to it */
const left = { from: 0, to: 1 };
/** only where `start + slope * t` is not below 0 */
function where(start: number, slope: number): void {
  if (slope > 0) left.from = Math.max(left.from, -start / slope);
  else if (slope < 0) left.to = Math.min(left.to, -start / slope);
  else if (start < 0) left.to = -1;
}

/** how far along the way from a, d long, it first comes under the kept triangle at `o`; Infinity when it never does, or, with
 *  `fromAbove`, when it is under it from where it first has it over or under it */
function comesUnder(kept: Float64Array, o: number, ax: number, ay: number, az: number, dx: number, dy: number, dz: number, fromAbove: boolean): number {
  const x = ax - kept[o], z = az - kept[o + 2];
  const wa = x * kept[o + 3] + z * kept[o + 4], wb = x * kept[o + 5] + z * kept[o + 6];
  const da = dx * kept[o + 3] + dz * kept[o + 4], db = dx * kept[o + 5] + dz * kept[o + 6];
  left.from = 0;
  left.to = 1;
  where(wa + EDGE, da);
  where(wb + EDGE, db);
  where(1 + EDGE - wa - wb, -da - db);
  const comes = left.from;
  where(kept[o + 1] + x * kept[o + 7] + z * kept[o + 8] - ay, dx * kept[o + 7] + dz * kept[o + 8] - dy);
  return left.from <= left.to && !(fromAbove && left.from === comes) ? left.from : Infinity;
}

/** the part of the kept triangle at `o` that is higher than `above`, seen from above: its corners in turn, x and z */
function partAbove(kept: Float64Array, o: number, above: number): number[] {
  const x = kept[o], y = kept[o + 1], z = kept[o + 2], ax = kept[o + 3], az = kept[o + 4], bx = kept[o + 5], bz = kept[o + 6];
  // the first two corners are where the weight of each is 1 and the other's is 0
  const area = 1 / (ax * bz - az * bx);
  const corners = [[bz * area, -bx * area], [-az * area, ax * area], [0, 0]].map(([dx, dz]) => (
    { x: x + dx, z: z + dz, over: y + dx * kept[o + 7] + dz * kept[o + 8] - above }));
  const part: number[] = [];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % 3];
    if (p.over > 0) part.push(p.x, p.z);
    if (p.over > 0 === q.over > 0) return;
    const t = p.over / (p.over - q.over);
    part.push(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t);
  });
  return part;
}

interface Near { away: number; x: number; z: number }

/** the point of `part` nearest to (x, z), in `near`, where it is nearer than what is in there; 0 away within it */
function nearestOf(part: readonly number[], x: number, z: number, near: Near): void {
  let left = false, right = false;
  for (let i = 0; i < part.length; i += 2) {
    const px = part[i], pz = part[i + 1], next = (i + 2) % part.length, ex = part[next] - px, ez = part[next + 1] - pz;
    const side = ex * (z - pz) - ez * (x - px);
    if (side < 0) left = true; else if (side > 0) right = true;
    const long = ex * ex + ez * ez, t = long > 0 ? THREE.MathUtils.clamp(((x - px) * ex + (z - pz) * ez) / long, 0, 1) : 0;
    const qx = px + ex * t, qz = pz + ez * t, away = Math.hypot(x - qx, z - qz);
    if (away < near.away) { near.away = away; near.x = qx; near.z = qz; }
  }
  if (part.length > 0 && !(left && right)) near.away = 0;
}

function cornersOf(geometry: THREE.BufferGeometry): number {
  return (geometry.index ?? geometry.attributes.position).count;
}
