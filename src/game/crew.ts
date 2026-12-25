'use client';
// The siege engine the player crews (E at it: interaction/performAction.ts). They are where its crew is as it turns
// (engines.ts's crewSpot), it turns on what they look at, and the attack button looses it (playerPhysics/locomotion.ts's
// crewEngine); E again, and they stand where they did when they took it up.
//
// A mutable leaf module for the same reason ridingState is: the frame loop reads and writes it every frame, and both the
// HUD tree and the world tree read it, so routing it through Zustand would churn the store 60 times a second.
import { engineOf } from './data/engines';
import { engineAtWork } from './engines';
import type { Stood } from './playerState';
import { onSessionReset } from './store/sessionHooks';
import { exposeDebug } from '@/lib/debugHooks';

export const crewState = {
  /** id of the building being crewed, or null when on foot */
  engineId: null as string | null,
  /** G-13 · shots loosed since they took it up (siege.ts's fireEngine): what Richard's Challenge IV waits on */
  loosed: 0,
  /** where they were when they took it up, for as long as they are not back there */
  from: null as Stood | null,
};

/** the player takes up the engine that the placed piece `id` is, from where they are */
export function manEngine(id: string, from: Stood): void {
  Object.assign(crewState, { engineId: id, loosed: 0, from });
}

/** ...and leaves it: put back where they were on the next frame (locomotion.ts's stepDown) */
export function leaveEngine(): void {
  crewState.engineId = null;
}

// kept over a session's start, it pinned the next session's player to whichever of its buildings had the id of the engine
// they had crewed: after Save & Quit while crewing, Continue started them at the engine, and could not leave it
onSessionReset(() => { Object.assign(crewState, { engineId: null, loosed: 0, from: null }); });

/** whether they sit at the engine they crew */
export function crewSits(): boolean {
  const engine = crewState.engineId ? engineAtWork(crewState.engineId) : undefined;
  return !!engine && !!engineOf(engine.type)?.crew?.seated;
}

exposeDebug('__kkcrew', crewState);
