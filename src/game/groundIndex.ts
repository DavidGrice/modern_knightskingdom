// How high a piece of ground is at a spot, without asking every one of its triangles.
//
// A ray through a world's bake asks all of its parts, and every triangle of each part the ray comes near: some 15,000 at
// the Tourney Grounds, for every person, animal and tent peg, on every frame. Here the triangles are sorted once, by the
// squares they lie over seen from above, and a question looks only at the few over its own square.
//
// "The ground" at a spot is its highest surface, as a ray from the sky finds it. Three only: a leaf.
import * as THREE from 'three';

export interface GroundIndex {
  /** the highest surface over (x, z), or null where there is none */
  heightAt(x: number, z: number): number | null;
  /** how far the ground reaches, or null when there is none at all */
  readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null;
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

const NOTHING: GroundIndex = { heightAt: () => null, bounds: null };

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
  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let count = 0;
  for (const mesh of meshes) {
    const { index, attributes: { position } } = mesh.geometry;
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
        const o = t * KEPT;
        const dx = x - kept[o], dz = z - kept[o + 2];
        const wa = dx * kept[o + 3] + dz * kept[o + 4], wb = dx * kept[o + 5] + dz * kept[o + 6];
        if (wa < -EDGE || wb < -EDGE || wa + wb > 1 + EDGE) continue;
        const y = kept[o + 1] + dx * kept[o + 7] + dz * kept[o + 8];
        if (y > best) best = y;
      }
      return best === -Infinity ? null : best;
    },
  };
}

function cornersOf(geometry: THREE.BufferGeometry): number {
  return (geometry.index ?? geometry.attributes.position).count;
}
