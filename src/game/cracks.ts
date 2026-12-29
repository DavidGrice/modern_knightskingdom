// The cracks between the pieces of the original's landscapes, and those of the pieces that hover.
//
// Each landscape is laid together of some dozens of them. Where the edge of one has a corner that its neighbour's has not,
// where one ends a little above the next, and where the ground made for it (missingGround.ts) begins a hair lower than a rim,
// what is behind shows through: dots of sky up a mountain's side, and a thin bright line along its foot. So a hem hangs from
// every edge that nothing shares: down, and a little outwards under whatever comes next, which has it close the crack from
// wherever one looks.
//
// And some pieces end metres above the next, with nothing in between: to whoever stands at the foot such a meadow is a green
// sheet in the air, with the sky under it. From an edge like that a wall goes down, into the land below.
//
// Three only: a leaf.
import * as THREE from 'three';
import { isLand, ROCKS } from '@/lib/landscape';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { pictureOn } from '@/lib/modelPictures';
import { mulberry32 } from '@/lib/rng';
import { indexGround, type GroundIndex } from './groundIndex';

/** how far down a hem hangs, and how far out it goes on the way (metres) */
const DOWN = 0.5, OUT = 0.1;
/** corners as close together as this are one (metres), and no landscape has as many of them as that */
const ONE = 1e-3, MANY = 2 ** 24;

/** how far out from an edge one asks how deep the land lies there (metres), one after the other until there is any: past a slit
 *  it is that on the other side. A wall stands wherever that is deeper than a hem hangs. */
const BESIDE = [0.03, 0.25, 0.5, 1, 2];
/** A wall is as rock is: of faces so long and so high, or a little less, and its corners stand out or back by up to so much.
 *  At its foot it goes so far into the land (metres). */
const FACE = 2, UNEVEN = 0.3, INTO = 0.3;
/** Under grass or sand a wall is a bank, as the original draws those of its rivers: stones, with grass hanging over them.
 *  A landscape that has none has earth there, and one that has neither, more of the same. */
const BANK = 189, EARTH = 186;
/** how much of a wall a picture covers from side to side (metres): the bank's as on the original's own banks, any other */
const BANKS = 16, OTHERS = 60;

/** The hems and the walls of `land` as it stands now, in the world's own coordinates: of its own materials. `ground` is where
 *  its surface lies. Null for a landscape that has no edge. */
export function hemOf(land: THREE.Object3D, ground: GroundIndex = indexGround(land)): THREE.Mesh | null {
  land.updateWorldMatrix(true, true);
  const pieces = meshesOf(land).filter((mesh) => materialsOf(mesh).every(isLand)), hung = new Map<THREE.Material, Hung>();
  const worn = pieces.flatMap(materialsOf), wearing = (picture: number) => worn.find((material) => pictureOn(material) === picture);
  const bank = wearing(BANK) ?? wearing(EARTH), dice = mulberry32(1);
  const inIt = (material: THREE.Material): Hung => {
    if (!hung.has(material)) hung.set(material, { position: [], normal: [], uv: [] });
    return hung.get(material)!;
  };
  for (const free of freeEdges(pieces)) {
    const [own] = materialsOf(free.of), edge = edgeOf(free);
    hang(inIt(own), edge);
    const stone = ROCKS.has(pictureOn(own)!) ? own : bank ?? own;
    wall(() => inIt(stone), edge, ground, pictureOn(stone) === BANK ? BANKS : OTHERS, dice);
  }
  if (!hung.size) return null;

  const geometry = new THREE.BufferGeometry(), all = [...hung.values()];
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(all.flatMap((of) => of[name]), size));
  }
  let from = 0;
  all.forEach(({ position: { length } }, i) => {
    geometry.addGroup(from, length / 3, i);
    from += length / 3;
  });
  const mesh = new THREE.Mesh(geometry, [...hung.keys()]);
  mesh.receiveShadow = true;
  return mesh;
}

/** an edge `of` a mesh: its two corners and the third one of its triangle, each by its number in the geometry */
interface Free { of: THREE.Mesh; from: number; to: number; third: number }

/** the edges in these meshes that belong to one triangle alone */
function freeEdges(meshes: readonly THREE.Mesh[]): Free[] {
  const spots = new Map<string, number>(), edges = new Map<number, Free | null>(), at = new THREE.Vector3(); // (null: it is shared)
  for (const of of meshes) {
    const { index, attributes: { position } } = of.geometry;
    for (let i = 0, last = (index ?? position).count - 2; i < last; i += 3) {
      const corners = [i, i + 1, i + 2].map((n) => index?.getX(n) ?? n);
      const [p, q, r] = corners.map((n) => {
        const { x, y, z } = at.fromBufferAttribute(position, n).applyMatrix4(of.matrixWorld).divideScalar(ONE).round();
        const spot = `${x} ${y} ${z}`;
        if (!spots.has(spot)) spots.set(spot, spots.size);
        return spots.get(spot)!;
      });
      for (const [from, a, b] of [[0, p, q], [1, q, r], [2, r, p]]) {
        if (a === b) continue;
        const edge = Math.min(a, b) * MANY + Math.max(a, b);
        edges.set(edge, edges.has(edge) ? null : { of, from: corners[from], to: corners[(from + 1) % 3], third: corners[(from + 2) % 3] });
      }
    }
  }
  return [...edges.values()].filter((edge) => edge !== null);
}

/** a corner of what hangs there */
interface Corner { at: THREE.Vector3; up: THREE.Vector3; u: number; v: number }

/** An edge as it lies in the world: its two ends, as the land has them there, and the level way out from it, a metre long: none
 *  at the top and the foot of an upright cliff. What hangs from the one end to the other and down faces that way. */
interface Edge { ends: [Corner, Corner]; out: THREE.Vector3 }

function edgeOf({ of: { geometry: { attributes: { position, normal, uv } }, matrixWorld }, from, to, third }: Free): Edge {
  const [a, b] = [from, to].map((n): Corner => {
    const up = new THREE.Vector3().fromBufferAttribute(normal, n).transformDirection(matrixWorld);
    return { at: new THREE.Vector3().fromBufferAttribute(position, n).applyMatrix4(matrixWorld), up: up.y < 0 ? up.negate() : up, u: uv.getX(n), v: uv.getY(n) };
  });
  // away from the third corner of its triangle, square to the edge
  const along = b.at.clone().sub(a.at), out = a.at.clone().sub(new THREE.Vector3().fromBufferAttribute(position, third).applyMatrix4(matrixWorld));
  out.addScaledVector(along, -out.dot(along) / along.lengthSq()).setY(0);
  out.setLength(out.length() > ONE ? 1 : 0);
  return { ends: along.z * out.x < along.x * out.z ? [b, a] : [a, b], out };
}

/** the corners of the triangles of all that wears the same */
interface Hung { position: number[]; normal: number[]; uv: number[] }

function put({ position, normal, uv }: Hung, corners: readonly Corner[]): void {
  for (const { at, up, u, v } of corners) {
    position.push(...at);
    normal.push(...up);
    uv.push(u, v);
  }
}

/** Hangs a hem from an edge. It is as light as the land is there, and all the way down it wears the same spot of its picture. */
function hang(hung: Hung, { ends: [a, b], out }: Edge): void {
  const [under, next] = [a, b].map((end) => ({ ...end, at: end.at.clone().addScaledVector(out, OUT).setY(end.at.y - DOWN) }));
  put(hung, [a, b, next, a, next, under]);
}

/** Builds what there is to build of a wall under an edge: in columns, each as deep as the land lies beside it or beside the
 *  next to either side, for in between it may fall. At the ends of the edge a wall stands straight, and meets the next one's. */
function wall(hung: () => Hung, { ends: [a, b], out }: Edge, ground: GroundIndex, picture: number, dice: () => number): void {
  if (out.lengthSq() === 0) return;
  const along = b.at.clone().sub(a.at), many = Math.ceil(along.length() / FACE);
  const tops = Array.from({ length: many + 1 }, (_, i) => a.at.clone().addScaledVector(along, i / many));
  const deep = tops.map(({ x, y, z }) => {
    for (const far of BESIDE) {
      const there = ground.heightAt(x + out.x * far, z + out.z * far);
      if (there !== null) return y - there;
    }
    return 0; // (the ground that is made there begins at this edge)
  });
  const deepest = Math.max(...deep), rows = Math.ceil((deepest + INTO) / FACE);
  if (deepest <= DOWN) return;
  const columns = tops.map((top, i) => {
    const down = Math.max(...deep.slice(Math.max(i - 1, 0), i + 2)) + INTO;
    return Array.from({ length: rows + 1 }, (_, j) => {
      const at = top.clone().addScaledVector(out, i % many && j ? UNEVEN * (2 * dice() - 1) : 0).setY(top.y - (down * j) / rows);
      return { at, u: (Math.abs(out.x) > Math.abs(out.z) ? at.z : at.x) / picture, v: (top.y - at.y) / picture };
    });
  });
  for (let i = 0; i < many; i++) {
    if (Math.max(deep[i], deep[i + 1]) <= DOWN) continue;
    for (let j = 0; j < rows; j++) {
      const [p, q, r, s] = [columns[i][j], columns[i + 1][j], columns[i + 1][j + 1], columns[i][j + 1]];
      for (const face of [[p, q, r], [p, r, s]]) {
        const up = face[2].at.clone().sub(face[1].at).cross(face[0].at.clone().sub(face[1].at)).normalize();
        put(hung(), face.map((corner) => ({ ...corner, up })));
      }
    }
  }
}
