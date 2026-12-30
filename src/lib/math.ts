// Tiny zero-import math helpers, importable from any layer (ai/, game/data/,
// components/) without creating an import cycle. Every body here is a VERBATIM
// port of the copy it replaced — same operations, same order — so results are
// bit-identical to the inline code, including for multi-turn angles and values
// exactly at ±PI.

/** `v` limited to [lo, hi]. Ternary form (not Math.max/Math.min): a NaN `v`
 *  propagates, and a `-0` `v` stays `-0`. Do not "simplify" this into
 *  `Math.max(lo, Math.min(hi, v))` — that one differs for `-0`, and for
 *  inverted bounds (lo > hi). */
export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** `clamp(x, 0, 1)`. NaN propagates (see ai/core/curves.ts's own NaN guard). */
export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** A share of a whole, 0 to 1, in words. */
export const percent = (share: number): string => `${Math.round(share * 100)}%`;

/** An angle difference folded into [-PI, PI]. Deliberately the two `while`
 *  loops the call sites always pasted, NOT a modulo/atan2 formulation: the
 *  loops subtract/add exactly `Math.PI * 2` step by step, which is the
 *  floating-point behaviour every turn-toward-heading site was tuned against. */
export function wrapAngle(a: number): number {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Where in the world a spot of something is that stands at (x, z) and is turned by `turn` about the upright, as three
 *  turns it (rotation.y): `u` from its middle along its own x, and `v` along its own z. */
export function ownToWorld({ x, z, turn = 0 }: { x: number; z: number; turn?: number }, u: number, v: number): { x: number; z: number } {
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return { x: x + u * cos + v * sin, z: z - u * sin + v * cos };
}
/** ...and the other way about: how far (px, pz) is from its middle along its own x and z */
export function worldToOwn({ x, z, turn = 0 }: { x: number; z: number; turn?: number }, px: number, pz: number): { u: number; v: number } {
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return { u: (px - x) * cos - (pz - z) * sin, v: (px - x) * sin + (pz - z) * cos };
}

/** the one of these that is nearest to a spot, or null if there is none */
export function nearestTo<T extends { readonly x: number; readonly z: number }>({ x, z }: { x: number; z: number }, all: readonly T[]): T | null {
  let nearest: T | null = null, least = Infinity;
  for (const one of all) {
    const far = Math.hypot(one.x - x, one.z - z);
    if (far < least) [nearest, least] = [one, far];
  }
  return nearest;
}

/** the quarter turn next to a turn, as a placed piece has it: `rot` r is a turn of r·π/2 */
export function quarterTurnOf(turn: number): 0 | 1 | 2 | 3 {
  return (((Math.round(turn / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
}
