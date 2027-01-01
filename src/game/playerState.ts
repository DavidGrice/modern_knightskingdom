'use client';
// Live player transform, shared across systems without store churn.
// Written by PlayerController's frame (components/fps/publishPlayerState.ts)
// every frame; read by the avatar, viewmodel,
// combat, wildlife, map and riding systems.

import { SPAWN } from './data/world';
import { exposeDebug } from '@/lib/debugHooks';

/** where somebody's eyes are, and whether they stand on something there */
export interface Stood { x: number; y: number; z: number; grounded: boolean }

export const playerState = {
  x: 0, y: 0, z: 26, yaw: 0, pitch: 0,
  speed: 0, grounded: true, acting: false, riding: false,
  /** set by systems that need to relocate the player (e.g. keep enter/exit);
   * relocate (game/playerPhysics/locomotion.ts), at the top of PlayerController's
   * frame, applies it once per frame and clears it. */
  pendingTeleport: null as { x: number; z: number; yaw?: number } | null,
  /** Wave 69 (G-02) · where Photo Mode found the player (his eye, and whether he stood on the ground), put back when it
   *  ends (game/playerPhysics/locomotion.ts's photoReturn). Kept here, not in PlayerController, which is remounted —
   *  build mode, the pause menu's own screens — while Photo Mode stays on. */
  photoFrom: null as Stood | null,
  /** F-20 · the bare ground under him this frame, beside his feet (`y`): at home the terrain — never the top of a piece
   *  or a wall-walk he stands on —, away from home the bake his floor is (his own feet while a destination's bake has
   *  not mounted yet). Published by his walk (game/playerPhysics/locomotion.ts), so that what asks whether he stands
   *  high (combat/state.ts's onBattlement) measures from the ground, not from 0: a destination's ground lies 13-16 m up
   *  its bake. */
  groundY: 0,
};

/** how high the player is over the ground beneath them: up on a wall or a bridge, in the hall of a castle, or in a jump */
export const overGround = (): number => playerState.y - playerState.groundY;

/** Put the player back at the spawn point. PlayerController resumes from
 *  this module on mount (it is unmounted and remounted every time build mode
 *  opens), so starting or loading a game must clear it explicitly: nothing
 *  else does. (A game that is loaded puts them where they stood after that: slices/sessionSlice.ts) */
export function resetPlayerState() {
  playerState.x = SPAWN[0];
  playerState.y = 0;
  playerState.groundY = 0;
  playerState.z = SPAWN[2];
  playerState.yaw = 0;
  playerState.pitch = 0;
  playerState.speed = 0;
  playerState.grounded = true;
  playerState.acting = false;
  playerState.riding = false;
  playerState.pendingTeleport = null;
  playerState.photoFrom = null;
}

exposeDebug('__kkp', playerState);
