// What ground a piece takes up: its footprint and how tall it is, by the quarter turn, for whatever is laid out in squares
// (placing and stacking, the marquee, walls that meet); and where its model stands on that. What of it is solid is another
// question (data/shapes.ts), and goes by how it stands.
import { ownToWorld, quarterTurnOf, wrapAngle } from '@/lib/math';
import { memoEach } from '@/lib/memo';
import type { BuildRect, PlacedBuilding } from '../../types';
import { layOut } from '../builds';
import { shapeOf, type Block } from '../shapes';
import { BUILDABLE_BY_ID } from './catalog';

/** footprint (x, z) in meters after rotation */
export function sizeFor(type: string, rot: number): [number, number] {
  const b = BUILDABLE_BY_ID[type];
  if (!b) return [1, 1];
  return rot % 2 === 1 ? [b.size[2], b.size[0]] : [b.size[0], b.size[2]];
}

type Ground = readonly [w: number, d: number];
/** Whether two pieces take up some of the same ground, by where the middle of each is and how much it takes up (sizeFor). Up to
 *  2 cm of each other's they only touch. */
export const footprintsMeet = (a: { x: number; z: number }, [aw, ad]: Ground, b: { x: number; z: number }, [bw, bd]: Ground): boolean => (
  Math.abs(a.x - b.x) < (aw + bw) / 2 - 0.02 && Math.abs(a.z - b.z) < (ad + bd) / 2 - 0.02
);

/** Whether two pieces only run through each other: two walls of stakes, or two runs of castle wall, laid crosswise. Neither can
 *  be stood on the other then, where most of it would hang in the air with a way in under it: both stand on the ground, and
 *  close the corner. So it is with a river and what floats on it or goes over it. */
export const crossing = (a: { type: string; rot: number }, b: { type: string; rot: number }): boolean => {
  const one = BUILDABLE_BY_ID[a.type], other = BUILDABLE_BY_ID[b.type];
  if ((a.rot + b.rot) % 2 === 1 && ((!!one?.crosses && !!other?.crosses) || (!!one?.onItsStone && !!other?.onItsStone))) return true;
  return (!!one?.flows && !!other?.afloat) || (!!other?.flows && !!one?.afloat);
};

/** how tall it stands, unscaled */
export function heightOf(type: string): number {
  return BUILDABLE_BY_ID[type]?.size[1] ?? 1;
}
/** ...and how high the bricks go that it is laid of: it counts as higher where it burns, or something hangs on it */
export const heightOfBricks = memoEach((type: string): number => {
  const made = BUILDABLE_BY_ID[type]?.made;
  return made ? layOut(made).size[1] : heightOf(type);
});

/**
 * Wave 9 · which standing pieces a dragged-out patch of ground actually takes.
 * Footprint OVERLAP, not centre-inside: a marquee that clips the end of an 8m
 * wall obviously means that wall, and asking the player to lasso an exact
 * centre point is a precision game nobody wants to play.
 *
 * Lives here, next to `sizeFor`, because it is pure footprint geometry — and
 * because the area-demolish tool has to ask it twice from two places (the
 * live marquee in BuildController, the armed confirmation in the store) and
 * those two must never disagree about what is inside the box.
 *
 * The Grand Keep's foundation is always excluded: its parts/progress/HP live
 * outside PlacedBuilding and only `pickupKeep` knows how to carry them, so a
 * castle is taken down deliberately or not at all.
 */
export function buildingsInRect(
  buildings: PlacedBuilding[],
  world: string | null,
  rect: BuildRect,
): PlacedBuilding[] {
  return buildings.filter((b) => {
    if ((b.world ?? null) !== (world ?? null)) return false;
    if (b.type === 'keep') return false;
    const [bsx, bsz] = sizeFor(b.type, b.rot);
    return b.x + bsx / 2 > rect.minX && b.x - bsx / 2 < rect.maxX
      && b.z + bsz / 2 > rect.minZ && b.z - bsz / 2 < rect.maxZ;
  });
}

const volume = ([x0, y0, z0, x1, y1, z1]: Block): number => (x1 - x0) * (y1 - y0) * (z1 - z0);

/** How far before the middle of its model (along its own z) the stone of a run of castle wall stands, its shaft; 0 for every
 *  other piece. A wall's stone is a slab 0.4 m thick, over which its walk hangs out 2 m to one side: by the middle of the two
 *  together a wall that is turned round jumped to the other side of the line it is built on, and walls of two kinds did not
 *  meet. */
const stoneOf = memoEach((type: string): number => {
  if (!BUILDABLE_BY_ID[type]?.onItsStone) return 0;
  const [, , z0, , , z1] = shapeOf(type).blocks.filter(([, y0]) => y0 <= 0).reduce((a, b) => (volume(b) > volume(a) ? b : a));
  return (z0 + z1) / 2;
});

/** a piece as far as it says where it stands: one that is placed, or about to be */
export type Placing = Pick<PlacedBuilding, 'type' | 'x' | 'y' | 'z' | 'rot' | 'yaw' | 'scale'>;

/** Where a placed piece stands and which way: the middle of the foot its model is drawn on, how far that is turned
 *  (rotation.y), and how many times as large as the catalogue has it. */
export function standsAt({ type, x, y = 0, z, rot, yaw, scale = 1 }: Placing): { x: number; y: number; z: number; turn: number; scale: number } {
  const turn = yaw ?? (rot * Math.PI) / 2, stone = stoneOf(type) * scale;
  return stone ? { x: x - stone * Math.sin(turn), y, z: z - stone * Math.cos(turn), turn, scale } : { x, y, z, turn, scale };
}
/** a spot of a piece that stands `at` such a place, told from the middle of its foot as it stands at a turn of 0 */
export const spotOnPiece = (at: { x: number; y: number; z: number; turn: number; scale: number }, { x, y = 0, z }: { x: number; y?: number; z: number }): { x: number; y: number; z: number } => (
  { ...ownToWorld(at, x * at.scale, z * at.scale), y: at.y + y * at.scale }
);
/** ...and the other way about: how a piece of `type` is placed that is to stand there, turned so */
export function placedAt(type: string, { x, y, z, turn }: { x: number; y: number; z: number; turn: number }): Required<Pick<PlacedBuilding, 'x' | 'y' | 'z' | 'rot' | 'yaw'>> {
  const stone = stoneOf(type);
  return { x: x + stone * Math.sin(turn), y, z: z + stone * Math.cos(turn), rot: quarterTurnOf(turn), yaw: wrapAngle(turn) };
}
