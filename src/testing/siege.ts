// What siege engines have let go, for a test of what it does (game/siege.ts).
import { gameClock } from '@/game/clock';
import { SHOT_R } from '@/game/engines';
import { stepShots, useSiegeStore, type EngineShot } from '@/game/siege';

/** a shot that has come down at (x, z), the player's if nothing else is said of it: siege.ts's `burst` bursts it there */
export const shotAt = (x: number, z: number, over: Partial<EngineShot> = {}): EngineShot => ({
  id: 1, byPlayer: true, at: 0, wait: 0, flown: 1, seconds: 1, pos: { x, y: SHOT_R, z }, vel: { x: 0, y: -6, z: 0 },
  load: { type: 'cannon', nth: 0, scale: 1, look: 0, swing: 0 }, ...over,
});

/** The game goes on, `each` frame of it, until all that is in the air has come down and burst. */
export function comeDown(each: () => void = () => {}, dt = 1 / 60): void {
  while (useSiegeStore.getState().shots.length) {
    gameClock.advance(dt);
    stepShots();
    each();
  }
}
