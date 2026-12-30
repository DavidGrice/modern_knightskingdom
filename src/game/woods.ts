// The trees of the original's landscapes, made to stand on the ground.
//
// A tree there is a print on an upright card, or on two that cross, and a wood is a row of such cards, a hundred metres long
// and more. They are where the original has them, and one in four of them stands on nothing: it hangs up to ten metres over
// the ground. So what hovers comes down: a tree as it is, and a wood by as much as each of its cards needs, for it goes up
// hill and down dale. What stands too deep stays as it is, and is a smaller tree.
//
// Three only: a leaf.
import * as THREE from 'three';
import type { Tree } from '@/lib/land';
import { isTree } from '@/lib/landscape';
import { meshesOf } from '@/lib/meshesOf';
import type { GroundIndex } from './groundIndex';

/** A card or a row of them that is wider than this is a wood, and any other has one tree on it (metres), whose trunk takes up
 *  so much of its width, in the middle. */
const WOOD = 16, TRUNK = 0.25;
/** how far apart the trees of a wood are on a map, and how far the branches of each reach (metres) */
const BESIDE = 4.6, BRANCHES = 2.8;
/** how deep in the ground they stand, and how far apart the spots are at which a wood's foot is looked at (metres) */
const DEEP = 0.2, APART = 1;
/** corners as close together as this are one (metres) */
const ONE = 1e-3;

/** Has the trees in `rest` that hover over the `ground` come down to it, and says where all of them are, for the map. (What was
 *  loaded stays as it is.) */
export function plantTrees(rest: THREE.Object3D, ground: GroundIndex): Tree[] {
  const trees: Tree[] = [];
  rest.updateWorldMatrix(true, true);
  for (const mesh of meshesOf(rest)) {
    if (!isTree(mesh.material)) continue;
    const { index, attributes: { position } } = mesh.geometry;
    const corners = Array.from({ length: position.count }, (_, n) => new THREE.Vector3().fromBufferAttribute(position, n).applyMatrix4(mesh.matrixWorld));
    const one = firstThere(corners), triangles = Array.from({ length: index?.count ?? corners.length }, (_, i) => one[index?.getX(i) ?? i]);
    const drops = new Map<number, number>();
    for (const card of cardsOf(triangles)) {
      const columnOf = columnsOf(card, corners);
      trees.push(...treesOn(card, corners, columnOf));
      for (const { of, drop } of comingDown(card, corners, columnOf, ground)) for (const n of of) drops.set(n, drop);
    }
    if (![...drops.values()].some((drop) => drop > 0)) continue;
    const geometry = mesh.geometry.clone(), back = mesh.matrixWorld.clone().invert();
    const down = corners.map(({ x, y, z }, n) => new THREE.Vector3(x, y - (drops.get(one[n]) ?? 0), z).applyMatrix4(back));
    down.forEach(({ x, y, z }, n) => geometry.attributes.position.setXYZ(n, x, y, z));
    geometry.boundingBox = geometry.boundingSphere = null;
    mesh.geometry = geometry;
  }
  return trees;
}

/** each of these corners by the first of them that is on the same spot */
function firstThere(corners: readonly THREE.Vector3[]): number[] {
  const spots = new Map<string, number>();
  return corners.map(({ x, y, z }, n) => {
    const spot = [x, y, z].map((at) => Math.round(at / ONE)).join();
    if (!spots.has(spot)) spots.set(spot, n);
    return spots.get(spot)!;
  });
}

/** which corners hang together, where each of these `pairs` does: what every one of them is known by, the same for all that do */
function together(pairs: readonly (readonly [number, number])[]): (n: number) => number {
  const next = new Map<number, number>();
  const known = (n: number): number => {
    const to = next.get(n) ?? n;
    if (to === n) return n;
    next.set(n, known(to));
    return next.get(n)!;
  };
  for (const [p, q] of pairs) next.set(known(p), known(q));
  return known;
}

/** the sides of these triangles, each of them once: from which corner to which */
const sidesOf = (triangles: readonly number[]) => triangles.map((n, i) => [n, triangles[i - (i % 3) + ((i + 1) % 3)]] as const);

/** the triangles of each card and each row of cards: those that hang together, three corners after three */
function cardsOf(triangles: readonly number[]): number[][] {
  const known = together(sidesOf(triangles)), cards = new Map<number, number[]>();
  for (const n of triangles) cards.set(known(n), [...cards.get(known(n)) ?? [], n]);
  return [...cards.values()];
}

/** The corners of a card that stand one over the other: which they are, where the lowest is, and how far they come down. */
interface Column { of: number[]; foot: THREE.Vector3; drop: number }

/** An upper corner and the one it stands over are the two ends of the steepest side of either. (Some woods lean, by one metre
 *  in four, and some go up a hill as steep as another's cards are from corner to corner.) */
function columnsOf(triangles: readonly number[], corners: readonly THREE.Vector3[]): Map<number, Column> {
  const steepest = new Map<number, { to: number; up: number }>();
  for (const [p, q] of sidesOf(triangles)) {
    const { x, y, z } = corners[q].clone().sub(corners[p]), up = Math.abs(y) / (Math.hypot(x, z) + ONE);
    for (const [from, to] of [[p, q], [q, p]]) if (up > (steepest.get(from)?.up ?? 1)) steepest.set(from, { to, up });
  }
  const known = together([...steepest].map(([from, { to }]) => [from, to])), columns = new Map<number, Column>(), columnOf = new Map<number, Column>();
  for (const n of new Set(triangles)) {
    const column = columns.get(known(n)) ?? { of: [], foot: corners[n], drop: 0 };
    columns.set(known(n), column);
    columnOf.set(n, column);
    column.of.push(n);
    if (corners[n].y < column.foot.y) column.foot = corners[n];
  }
  return columnOf;
}

/** the ground that a card, or all the cards of a row, take up from above: its box, and how wide that is from corner to corner */
function reachOf(triangles: readonly number[], corners: readonly THREE.Vector3[]) {
  const box = new THREE.Box3().setFromPoints(triangles.map((n) => corners[n])), { x, z } = box.getSize(new THREE.Vector3());
  return { box, wideX: x, wideZ: z, wide: Math.hypot(x, z) };
}
/** the sides of these triangles that a row of cards stands on: from the foot of a column to that of the next */
const feetOf = (triangles: readonly number[], corners: readonly THREE.Vector3[], columnOf: ReadonlyMap<number, Column>): [Column, Column][] => (
  sidesOf(triangles).map(([from, to]) => [from, to, columnOf.get(from)!, columnOf.get(to)!] as const)
    .filter(([from, to, p, q]) => p !== q && corners[from] === p.foot && corners[to] === q.foot).map(([, , p, q]) => [p, q])
);

/** The trees of a card as a map has them: the one that is on it, or along a wood one beside the other. */
function treesOn(triangles: readonly number[], corners: readonly THREE.Vector3[], columnOf: ReadonlyMap<number, Column>): Tree[] {
  const { box, wideX, wideZ, wide } = reachOf(triangles, corners);
  if (wide <= WOOD) return [{ x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, r: Math.max(wideX, wideZ) / 2 }];
  return feetOf(triangles, corners, columnOf).flatMap(([{ foot: p }, { foot: q }]) => {
    const many = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.z - p.z) / BESIDE));
    return Array.from({ length: many }, (_, k) => {
      const share = (k + 0.5) / many;
      return { x: p.x + (q.x - p.x) * share, z: p.z + (q.z - p.z) * share, r: BRANCHES };
    });
  });
}

function comingDown(
  triangles: readonly number[], corners: readonly THREE.Vector3[], columnOf: ReadonlyMap<number, Column>, { heightAt }: GroundIndex,
): Column[] {
  const columns = [...new Set(columnOf.values())];
  /** how far what stands there has to come down to have its foot in the ground */
  const need = ({ x, y, z }: THREE.Vector3): number => y + DEEP - (heightAt(x, z) ?? Infinity);

  const { box, wide } = reachOf(triangles, corners);
  if (wide <= WOOD) {
    const [p, q, more] = columns, middle = box.getCenter(new THREE.Vector3()).setY(box.min.y), aside = (wide * TRUNK) / 2;
    const trunk = q && !more ? [-TRUNK / 2, 0, TRUNK / 2].map((t) => p.foot.clone().lerp(q.foot, 0.5 + t))
      // (two cards that cross, cut to the shape of the tree: it stands on the lowest of it)
      : [[0, 0], [aside, 0], [-aside, 0], [0, aside], [0, -aside]].map(([x, z]) => new THREE.Vector3(x, 0, z).add(middle));
    const drop = Math.max(0, ...trunk.map(need));
    for (const column of columns) column.drop = drop;
    return columns;
  }
  // first each column by itself, and then what hovers still in between two of them, which has both come down
  for (const column of columns) column.drop = Math.max(0, need(column.foot));
  for (const [p, q] of feetOf(triangles, corners, columnOf)) {
    const many = Math.ceil(Math.hypot(q.foot.x - p.foot.x, q.foot.z - p.foot.z) / APART);
    const needs = Array.from({ length: many + 1 }, (_, k) => need(p.foot.clone().lerp(q.foot, k / many)));
    for (let time = 0; time < many; time++) { // (where it hovers most first, and each spot no more than once)
      const short = needs.map((far, k) => far - p.drop * (1 - k / many) - q.drop * (k / many)), most = Math.max(...short), t = short.indexOf(most) / many;
      if (most <= 0) break;
      const share = most / ((1 - t) ** 2 + t ** 2);
      p.drop += share * (1 - t);
      q.drop += share * t;
    }
  }
  return columns;
}
