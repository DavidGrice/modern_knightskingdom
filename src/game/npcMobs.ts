'use client';

// Live court-NPC world positions, mutated in place by Npc.tsx's CourtNpc
// (mirrors villagerMobs.ts) — lets findTarget's "Talk to X" interact (game/interaction/)
// check use wherever an NPC actually is right now instead of their static
// data/npcs.ts spot, which used to leave a stale prompt floating at their
// old daytime post after Phase 15's night schedule moved them elsewhere.

import { exposeDebug } from '@/lib/debugHooks';

interface NpcMob {
  x: number;
  z: number;
  /** Mirrors CourtNpc's own `clip` state, written every frame — debug/test
   *  visibility only, same as VillagerMob.clip (iteration 3.5). */
  clip?: string;
}

export const npcMobs: Record<string, NpcMob> = {};

export function registerNpcMob(id: string, x: number, z: number): NpcMob {
  if (!npcMobs[id]) npcMobs[id] = { x, z };
  return npcMobs[id];
}

/** A new session: somebody met in the last one may have joined the homestead in the next, and stands at his old post no
 *  more. */
export function resetNpcMobs(): void {
  for (const id in npcMobs) delete npcMobs[id];
}

exposeDebug('__kknpcs', npcMobs);
