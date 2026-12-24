'use client';
// What the crosshair is on.
//
// One answer for the three who ask: the readout under the crosshair (who is that, how hurt is he), the crosshair's own
// colour, and the scan that enters a foe in the collection book. components/fps/aimReadout.ts works it out ten times a
// second and pins the name over his head; whoever needs it reads aimState.
//
// A leaf, for the store reads it too (questSlice.ts's scan): nothing here may lead back to the store, so who there is to
// look at is handed in.
import { hitTestCharacter, hitboxes } from './hitbox';
import { exposeDebug } from '@/lib/debugHooks';

export type Standing = 'hostile' | 'friendly' | 'neutral';

interface Vec { x: number; y: number; z: number }

export interface AimTarget {
  /** stable key: `enemy:<id>`, `npc:<id>`, `villager:<id>` */
  key: string;
  kind: string;
  name: string;
  standing: Standing;
  /** metres from the player */
  distance: number;
  hp?: number;
  maxHp?: number;
  /** set for a foe the player has already scanned into the book */
  known?: boolean;
  /** where they stand, so the nameplate can be pinned over their head
   *  instead of parked in the middle of the screen */
  x: number;
  z: number;
  /** the height of the top of their head: the plate hangs just above it */
  height: number;
}

/** somebody the crosshair can be on, and where they stand */
export interface Aimable extends Omit<AimTarget, 'distance' | 'height'> {
  /** the height of the ground, or the wall, under their feet */
  feet: number;
  /** a foe is looked at by the hit boxes shots are tested against (game/hitbox.ts): the id they are kept under, the way
   *  he looks, and the height they are measured up from */
  boxes?: { id: string; yaw: number; y: number };
}

export const aimState = {
  target: null as AimTarget | null,
  /** the target's head, projected to CSS pixels by pinNameplate
   *  (components/fps/aimReadout.ts, run from PlayerController's frame, which
   *  has the camera). `vis` is false when the head is
   *  behind the camera or off-screen. The HUD is plain DOM in a different
   *  React tree, so it reads this rather than doing its own projection. */
  screen: { x: 0, y: 0, vis: false },
};

/** how far one can make somebody out (metres) */
const AIM_RANGE = 70;
/** everybody is looked at as an upright post, this wide and this tall; a foe by his boxes first, but a look that just
 *  misses those is still a look at him */
const GIRTH = 0.55;
const TALL = 1.8;

/** how far along `look` (a unit vector) from `eye` the post standing at `at` is met from outside; null: not at all */
function toPost(eye: Vec, look: Vec, at: { x: number; z: number; feet: number }): number | null {
  const mx = eye.x - at.x, mz = eye.z - at.z;
  // where the look is within its girth, seen from above…
  const a = look.x * look.x + look.z * look.z;
  if (a < 1e-9) return null; // (straight up or down)
  const b = mx * look.x + mz * look.z;
  const root = b * b - a * (mx * mx + mz * mz - GIRTH * GIRTH);
  if (root < 0) return null;
  const enters = (-b - Math.sqrt(root)) / a, leaves = (-b + Math.sqrt(root)) / a;
  if (enters < 0) return null; // behind the eye, or round it
  // …and, of that, where it is between the feet and the head
  const slope = Math.abs(look.y) < 1e-9 ? 1e-9 : look.y;
  const one = (at.feet - eye.y) / slope, other = (at.feet + TALL - eye.y) / slope;
  const t = Math.max(enters, Math.min(one, other));
  return t <= Math.min(leaves, AIM_RANGE, Math.max(one, other)) ? t : null;
}

/** how far along the look a foe's hit boxes are met; null: not at all, or they are not measured yet */
function toBoxes(eye: Vec, look: Vec, who: Aimable): number | null {
  if (!who.boxes || !hitboxes[who.boxes.id]) return null;
  const hit = hitTestCharacter(
    who.boxes.id, who.x, who.z, who.boxes.yaw, who.boxes.y,
    eye.x, eye.y, eye.z, eye.x + look.x * AIM_RANGE, eye.y + look.y * AIM_RANGE, eye.z + look.z * AIM_RANGE,
  );
  return hit && hit.t * AIM_RANGE;
}

/** whom somebody looking along `look` (a unit vector) from `eye` has before them: the nearest of `people` on that line */
export function aimAt(eye: Vec, look: Vec, people: readonly Aimable[]): AimTarget | null {
  let best: Aimable | null = null;
  let nearest = Infinity;
  for (const one of people) {
    const t = toBoxes(eye, look, one) ?? toPost(eye, look, one);
    if (t === null || t >= nearest) continue;
    nearest = t;
    best = one;
  }
  if (!best) return null;
  const { feet, boxes, ...who } = best;
  return { ...who, distance: nearest, height: (boxes?.y ?? feet) + TALL };
}

exposeDebug('__kkaim', aimState);
