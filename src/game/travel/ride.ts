// The player on a journey (journey.ts), a frame of it: where they are, on their horse, and which way they look. In place of walking
// (components/fps/PlayerController.tsx).
import type { Vector3 } from 'three';
import { wrapAngle } from '@/lib/math';
import { audio } from '@/lib/audio';
import { goByFloorOf } from '../ground';
import { floorUnder } from '../playerPhysics/floor';
import { carryCarts } from '../playerPhysics/locomotion';
import { eyeHeight, ridingState } from '../riding';
import { useGameStore } from '../store/gameStore';
import { stepJourney } from './journey';

/** how quickly they look where the road goes, and how high up or down (radians) */
const LOOKS = 3.5, AHEAD = -0.06;

/** `pos` is their eyes */
export function rideAlong(pos: { current: Vector3 }, yaw: { current: number }, pitch: { current: number }, vel: { current: Vector3 }, grounded: { current: boolean }, dt: number): void {
  const on = stepJourney(dt);
  audio.setLoop('canter', on ? 0.5 : 0);
  vel.current.set(0, 0, 0);
  if (!on) return;
  const st = useGameStore.getState(), p = pos.current, eyes = eyeHeight(), feet = p.y - eyes;
  goByFloorOf(on.x, feet + 1, on.z);
  p.set(on.x, floorUnder(st, on.x, on.z, feet + 1, ridingState.active).y + eyes, on.z);
  grounded.current = true;
  carryCarts(st, p, yaw.current, ridingState.active, eyes);
  const by = Math.min(1, dt * LOOKS);
  yaw.current += wrapAngle(Math.atan2(-on.dx, -on.dz) - yaw.current) * by;
  pitch.current += (AHEAD - pitch.current) * by;
}
