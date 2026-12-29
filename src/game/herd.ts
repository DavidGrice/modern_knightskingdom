// What a horse does that nobody rides: one that has a stall goes there and stands in it, and any other grazes, here and there
// about its home.
import { wrapAngle } from '@/lib/math';
import type { HorseMob } from './riding';
import { goToStall, stallOf } from './stalls';
import type { GameState } from './store/gameStore';

/** how fast one goes on to the next tuft (m/s) */
const AMBLES = 0.9;

/** It grazes a while, and then goes on to somewhere else near its home. */
function graze(h: HorseMob, dt: number): number {
  h.y = 0;
  if (h.pause > 0) {
    h.pause -= dt;
    return 0;
  }
  const dx = h.tx - h.x, dz = h.tz - h.z, far = Math.hypot(dx, dz);
  if (far < 0.4) {
    h.pause = 6 + Math.random() * 10;
    const way = Math.random() * Math.PI * 2, out = 4 + Math.random() * 9;
    h.tx = h.homeX + Math.cos(way) * out;
    h.tz = h.homeZ + Math.sin(way) * out;
    return 0;
  }
  h.x += (dx / far) * AMBLES * dt;
  h.z += (dz / far) * AMBLES * dt;
  h.yaw += wrapAngle(Math.atan2(dx, dz) - h.yaw) * Math.min(1, dt * 3);
  return AMBLES;
}

/** The next `dt` seconds of a horse that nobody rides. Returns how fast its legs go (m/s): 0 as it stands. */
export function leftAlone(h: HorseMob, st: Pick<GameState, 'buildings' | 'movingBuilding'>, dt: number): number {
  const stall = stallOf(h.id, st);
  return stall ? goToStall(h, stall, dt) : graze(h, dt);
}
