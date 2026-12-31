// Blueprints: a patch of the player's buildings kept as a pattern, to be laid again elsewhere, turned by quarter turns.
// The rules alone: what of a patch a blueprint holds, and where its pieces fall when it is stamped. The store's
// build-tools slice (store/slices/buildToolsSlice.ts) takes the patch from the game, asks evalPlacement about each piece
// a stamp would lay, and lays them. The two starters are in data/blueprints.ts.
//
// A piece's height is not in the pattern, only its place in the order: the lowest first, so whatever a piece rests on is
// laid before it, and each comes to rest on what is under it wherever the pattern is stamped — on the ground, or on a
// wall already standing there.
import type { Blueprint, BlueprintPiece, ItemId, PlacedBuilding } from './types';
import { BUILDABLE_BY_ID, GRID, STUD } from './data/buildables';
import { STARTER_BLUEPRINT_BY_ID } from './data/blueprints';
import { buildingBase } from './repair';

/** how far from the middle of the build view a capture reaches, in metres, and the most pieces it takes */
export const CAPTURE_RADIUS = 9;
export const MAX_BLUEPRINT_PIECES = 60;

export function blueprintById(custom: readonly Blueprint[], id: string | null): Blueprint | null {
  return id === null ? null : STARTER_BLUEPRINT_BY_ID[id] ?? custom.find((b) => b.id === id) ?? null;
}

/** The lattice a blueprint is captured about and stamped on: the coarsest its pieces snap to. Bricks alone keep to the
 *  studs, so what is built on beside a stamped brick house still meets it. */
export function blueprintPitch(pieces: readonly { type: string }[]): number {
  return pieces.reduce((pitch, p) => Math.max(pitch, BUILDABLE_BY_ID[p.type]?.snap ?? GRID), STUD);
}

/** The buildings a capture about (x, z) takes. Left where they are: a challenge's fixtures, which no placement lays
 *  (G-13), nor what the game offers no more; a siege's copies, the siege's to pack away (G-16b); the castle's foundation, which is founded rather than laid
 *  — stamped, it was a plate with no keep to it; and a charge mounted on a wall, which the wall's own menu mounts: it
 *  stacks on nothing by itself, so a stamp put it on the ground inside the wall. */
export function piecesToCapture(buildings: readonly PlacedBuilding[], x: number, z: number): PlacedBuilding[] {
  const near = buildings.filter((b) => Math.hypot(b.x - x, b.z - z) <= CAPTURE_RADIUS
    && b.type !== 'keep' && !b.siegeOf && !BUILDABLE_BY_ID[b.type]?.fixture && !BUILDABLE_BY_ID[b.type]?.retired);
  const ground = Math.min(...near.map((b) => b.y ?? 0));
  return near.filter((b) => BUILDABLE_BY_ID[b.type]?.stackable || (b.y ?? 0) <= ground + 0.02);
}

const round3 = (n: number) => Math.round(n * 1000) / 1000 + 0; // (+ 0: never a -0)

/** those buildings as a blueprint keeps them, about the middle of the patch: each the piece it was placed as, not the
 *  form the blows on it have left it in (`hp`: the store's buildingHp) */
export function blueprintPieces(from: readonly PlacedBuilding[], hp: Readonly<Record<string, number>>): BlueprintPiece[] {
  const lowestFirst = [...from].sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
  const pieces = lowestFirst.map((b) => ({ ...b, type: buildingBase(b, hp[b.id]) }));
  const pitch = blueprintPitch(pieces);
  const middle = (axis: 'x' | 'z') => Math.round(pieces.reduce((sum, p) => sum + p[axis], 0) / pieces.length / pitch) * pitch;
  const midX = middle('x');
  const midZ = middle('z');
  return pieces.map((p) => ({
    type: p.type,
    dx: round3(p.x - midX),
    dz: round3(p.z - midZ),
    rot: p.rot,
    ...(p.yaw === undefined ? {} : { yaw: p.yaw }),
    ...(p.scale === undefined ? {} : { scale: p.scale }),
  }));
}

/** the pieces of a blueprint a stamp lays: not one the game no longer has, or offers no more, nor a castle's foundation (blueprints caught
 *  it once) */
const laidBy = (bp: Blueprint) => bp.pieces.filter((p) => BUILDABLE_BY_ID[p.type] && !BUILDABLE_BY_ID[p.type].retired && p.type !== 'keep');

/** what a blueprint's pieces cost between them */
export function blueprintCost(bp: Blueprint): Partial<Record<ItemId, number>> {
  const cost: Partial<Record<ItemId, number>> = {};
  for (const p of laidBy(bp)) {
    for (const [id, n] of Object.entries(BUILDABLE_BY_ID[p.type].cost)) cost[id as ItemId] = (cost[id as ItemId] ?? 0) + (n as number);
  }
  return cost;
}

export type StampPiece = Pick<PlacedBuilding, 'type' | 'x' | 'z' | 'rot' | 'yaw' | 'scale'>;

/** Where a blueprint's pieces fall, its middle at (x, z) and all of it turned `rot` quarter turns — round the way the
 *  pieces themselves are drawn turned, about +Y: one turn takes +x to -z. */
export function stampOf(bp: Blueprint, x: number, z: number, rot: 0 | 1 | 2 | 3): StampPiece[] {
  const cos = [1, 0, -1, 0][rot];
  const sin = [0, 1, 0, -1][rot];
  return laidBy(bp).map((p) => ({
    type: p.type,
    x: x + p.dx * cos + p.dz * sin,
    z: z - p.dx * sin + p.dz * cos,
    rot: ((p.rot + rot) % 4) as 0 | 1 | 2 | 3,
    ...(p.yaw === undefined ? {} : { yaw: p.yaw + (rot * Math.PI) / 2 }),
    ...(p.scale === undefined ? {} : { scale: p.scale }),
  }));
}
