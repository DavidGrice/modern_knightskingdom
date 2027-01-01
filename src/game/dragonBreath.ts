// The jet of fire out of a dragon's mouth: when it blows, where it goes, and where each of its flames is at a moment. What it
// does to the homestead is dragonfire.ts's to say; what is seen of it, components/world/DragonBreath.tsx's.
//
// It leaves the mouth a little before the harm is done, so that the fire is there as a roof catches. It is held on that roof,
// or goes from one to the next of those that burn.
import { clamp01 } from '@/lib/math';

/** a spot in the world (metres) */
export interface Spot { x: number; y: number; z: number }

/** for how long the dragon blows, and how long a flame is on its way (seconds) */
export const BLOWS = 1.1, FLIES = 0.5;
export const BREATH_SECONDS = BLOWS + FLIES;
/** how many flames there are to a breath: so many that they run into each other on their way, for it goes over some 30 metres */
export const TONGUES = 64;

/** one breath: how long ago it began (seconds), and what it goes over */
export interface Breath { t: number; readonly over: readonly Spot[] }

/** where the flames go that leave the mouth `t` seconds into it */
export function aimedAt({ over }: Breath, t: number, out: Spot): Spot {
  const along = clamp01(t / BLOWS) * (over.length - 1), i = Math.min(Math.floor(along), Math.max(0, over.length - 2)), k = along - i;
  const a = over[i], b = over[i + 1] ?? a;
  out.x = a.x + (b.x - a.x) * k;
  out.y = a.y + (b.y - a.y) * k;
  out.z = a.z + (b.z - a.z) * k;
  return out;
}

/** The flame number `i`, on its way from `mouth`: puts where it is into `out`, and says how far along it is, 0 to 1; null if it
 *  has not left yet, or is there. (It goes from where the mouth is now, or the jet would hang in the air behind the dragon.) */
export function tongueAt(breath: Breath, i: number, mouth: Spot, out: Spot): number | null {
  const left = (i / TONGUES) * BLOWS, along = (breath.t - left) / FLIES;
  if (along < 0 || along >= 1) return null;
  aimedAt(breath, left, out);
  // (the farther, the wider apart they are)
  const strays = 1.4 * along * (1 - along), way = i * 2.4;
  out.x = mouth.x + (out.x - mouth.x) * along + strays * Math.sin(way);
  out.y = mouth.y + (out.y - mouth.y) * along + strays * Math.cos(way * 1.7);
  out.z = mouth.z + (out.z - mouth.z) * along + strays * Math.cos(way);
  return along;
}

/** how bright it is, 0 to 1: it swells as it is blown, and dies down with its last flames */
export const breathGlow = ({ t }: Breath): number => Math.min(clamp01(t / 0.35), clamp01((BREATH_SECONDS - t) / 0.5));

/** how far on its way the thick of the fire is, 0 at the mouth and 1 where it strikes: the light that falls on the ground is there */
export const thickOf = ({ t }: Breath): number => 0.8 * clamp01(t / FLIES);
