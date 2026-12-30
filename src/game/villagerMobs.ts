'use client';

// Live villager world positions, mutated in place by the Villagers renderer
// and read by the minimap (mirrors the pattern in riding.ts for horses).

import { exposeDebug } from '@/lib/debugHooks';
import { defenderState } from './defenders';
import type { Seat } from './seats';
import type { Villager } from './types';

export interface VillagerMob {
  x: number;
  z: number;
  /** Newcomers WALK IN. Someone who joins the homestead arrives along the
   *  road from the south rather than appearing on the doorstep — the road is
   *  the way in, and seeing them come up it is what makes them arrive rather
   *  than spawn. Cleared by villagerRoutine.ts once they reach the holding. */
  arriving?: boolean;
  /** the house they are in, out of the rain (ai/actions/takeShelter.ts) or asleep (sleep.ts): nobody outside sees them */
  indoors?: string;
  /** ...and which of its spots they have there (game/indoors.ts), once somebody has looked */
  spot?: number;
  /** the seat they are on (game/tables.ts): their record stays where they stood before they sat down */
  sits?: Seat;
  /** the bed they lie in (game/beds.ts): out in the open, or that house if it is their hut */
  abed?: string;
  /** Mirrors the renderer's own `clip` state, written every frame — debug/
   *  test visibility only (iteration 3.5's AnimationController has nothing
   *  else exposed to confirm which animation actually ended up playing). */
  clip?: string;
}

export const villagerMobs: Record<string, VillagerMob> = {};

export function registerVillagerMob(id: string, x: number, z: number): VillagerMob {
  if (!villagerMobs[id]) villagerMobs[id] = { x, z };
  return villagerMobs[id];
}

/** Where one of your people is to be seen just now, or null: before their figure has stood anywhere, and as long as they are
 *  in a house. A defender's place is kept with his guard (defenders.ts), and what is here of him is where he was when he was
 *  sworn. */
export function villagerAt(v: Pick<Villager, 'id' | 'job'>): { x: number; z: number } | null {
  if (v.job === 'defender') return defenderState[v.id] ?? null;
  const mob = villagerMobs[v.id];
  return mob && !mob.indoors ? mob.sits ?? mob : null;
}

/** They leave the house that they are in, if they are in one, and their spot there. */
export function comeOut(id: string): void {
  delete villagerMobs[id]?.indoors;
  delete villagerMobs[id]?.spot;
}

/** Put a newcomer on the road, at the far end, and set them walking. */
export function arriveByRoad(id: string, x: number, z: number) {
  const m = villagerMobs[id] ?? (villagerMobs[id] = { x, z });
  m.x = x;
  m.z = z;
  m.arriving = true;
}

/** A new session: the next save's villagers may have the last one's ids, and are not where those were. */
export function resetVillagerMobs(): void {
  for (const id in villagerMobs) delete villagerMobs[id];
}

exposeDebug('__kkvillagers', villagerMobs);
