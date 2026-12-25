'use client';

// Real per-piece collision volumes, derived from each model's OWN geometry.
//
// Answering "is there a way to ignore the bbox and simply have the raw OBJ be
// its own item for hit boxing?": yes, and this is the middle road between a
// per-frame trimesh raycast (accurate, far more than the movement code needs)
// and one bounding box (cheap, but a 4.3m arch became a solid wall you could
// see straight through and still not walk under).
//
// scripts/gen-collision.mjs voxelises each OBJ at asset-prep time and merges
// the result into a handful of axis-aligned boxes, in the piece's own
// UNROTATED local space with the origin on the ground at its centre. Runtime
// stays cheap AABB tests; the shape becomes real.
//
// Loaded once, asynchronously. Until it lands, `shapeFor` returns null and
// callers fall back to the authored boxes — so collision is never wrong,
// only coarser for the first moment.

import { exposeDebug } from '@/lib/debugHooks';
import { GRID_UNIT } from '@/lib/scale';
import { GATEWAY } from './data/builds';
import { BUILDABLES } from './data/buildables/catalog';

interface ShapeBox {
  cx: number; cy: number; cz: number;
  hx: number; hy: number; hz: number;
  /** see CollisionBox (data/buildables/collision.ts) */
  stays?: boolean;
}

/** a box between two heights, both told in units of a model that is as large as a castle's masonry */
const between = (cx: number, [from, to]: readonly [number, number], hx: number, hz: number): ShapeBox => ({
  cx, cy: (from + to) / 2 * GRID_UNIT, cz: 0, hx, hy: (to - from) / 2 * GRID_UNIT, hz: hz * GRID_UNIT,
});
const HALF_WAY = GATEWAY / 2, POST = 8 * GRID_UNIT;

/** What the file has nothing of, as it is made of the pieces' single models: the castle's gate (data/builds.ts). Its posts,
 *  the shoulders of the arch between them, the wall over that and the battlement, which stands out before it, all stay when
 *  the portcullis goes up. */
const OURS: Readonly<Record<string, ShapeBox[]>> = {
  gate: [
    ...[
      ...[-1, 1].flatMap((side) => [
        between(side * (HALF_WAY + POST / 2), [0, 115.2], POST / 2, 8), between(side * HALF_WAY * 0.8, [80, 89.6], HALF_WAY * 0.2, 8),
      ]),
      between(0, [89.6, 102.4], HALF_WAY, 8), between(0, [102.4, 115.2], HALF_WAY, 16),
    ].map((box) => ({ ...box, stays: true })),
    between(0, [0, 99.2], HALF_WAY, 1.6),
  ],
};

/** pieces that are another's model over again: the file has their boxes under that one's name */
const SAME_AS: Readonly<Record<string, string>> = {
  gatehouse_arch: 'gen_16_l302721', garden_arch: 'gen_14_l302720', signal_cannon: 'gen_12_l3207401', 'oc6098-5': 'gen_oc6098-5',
};

/** The volumes of every piece that has some, as large as it is now: the file has it as large as it was when the file was
 *  made, which the top of its boxes tells. (What it has for the bed is the barrel's: a bed is as solid as it is long.) */
export function shapesFrom(file: Readonly<Record<string, ShapeBox[]>>): Record<string, ShapeBox[]> {
  return Object.fromEntries(BUILDABLES.flatMap(({ id, size: [, height] }) => {
    const boxes = file[SAME_AS[id] ?? id];
    if (!boxes?.length || id === 'bed' || OURS[id]) return [];
    const times = height / Math.max(...boxes.map((b) => b.cy + b.hy));
    return [[id, boxes.map((b) => ({ cx: b.cx * times, cy: b.cy * times, cz: b.cz * times, hx: b.hx * times, hy: b.hy * times, hz: b.hz * times }))]];
  }));
}

let shapes: Record<string, ShapeBox[]> | null = null;
let loading: Promise<void> | null = null;

function loadCollisionShapes(): Promise<void> {
  if (!loading) {
    loading = fetch('/assets/collision.json')
      .then((r) => (r.ok ? r.json() : {}))
      .then((j) => { shapes = shapesFrom(j as Record<string, ShapeBox[]>); })
      .catch(() => { shapes = {}; });
  }
  return loading;
}

/** the piece's own volumes in local space, or null if it has none (solid
 *  enough that its bounding box is already the truth, or no source OBJ) */
export function shapeFor(type: string): ShapeBox[] | null {
  return OURS[type] ?? shapes?.[type] ?? null;
}

/** whether the file has been read — or failed to be, which leaves every piece
 *  without volumes of its own. From then on shapeFor's answers are final. */
export function shapesLoaded(): boolean {
  return shapes !== null;
}

if (typeof window !== 'undefined') {
  loadCollisionShapes();
  exposeDebug('__kkshapes', () => shapes);
}
