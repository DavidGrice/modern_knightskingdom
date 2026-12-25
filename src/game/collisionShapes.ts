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
import { BUILDABLES } from './data/buildables/catalog';

interface ShapeBox {
  cx: number; cy: number; cz: number;
  hx: number; hy: number; hz: number;
}

/** pieces that are another's model over again: the file has their boxes under that one's name */
const SAME_AS: Readonly<Record<string, string>> = {
  gatehouse_arch: 'gen_16_l302721', garden_arch: 'gen_14_l302720', signal_cannon: 'gen_12_l3207401', 'oc6098-5': 'gen_oc6098-5',
};

/** The volumes of every piece that has some, as large as it is now: the file has it as large as it was when the file was
 *  made, which the top of its boxes tells. (What it has for the bed is the barrel's: a bed is as solid as it is long.) */
export function shapesFrom(file: Readonly<Record<string, ShapeBox[]>>): Record<string, ShapeBox[]> {
  return Object.fromEntries(BUILDABLES.flatMap(({ id, size: [, height] }) => {
    const boxes = file[SAME_AS[id] ?? id];
    if (!boxes?.length || id === 'bed') return [];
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
  return shapes?.[type] ?? null;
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
