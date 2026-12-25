// CLN-26 · what the player stands on: the ground of the world they are in, or whatever solid there is on it that is under
// them and no higher than they could step up to (game/solids.ts): a crate, a stair of bricks, the walk behind a castle's
// battlements. (A cart the player has along with them is asked about in the same way, wherever it is then.)
import type { useGameStore } from '@/game/store/gameStore';
import { PLAYER_RADIUS } from '@/game/data/world';
import { destinationGroundY, getMountedRegion, homeGroundY } from '@/game/ground';
import { topUnder } from '@/game/solidGeometry';
import { solidsHere } from '@/game/solids';
import { STEP } from '@/game/valley';
import { frameOf } from './body';

type State = ReturnType<typeof useGameStore.getState>;

/** something still holds them up that is no farther than this from the middle of their feet (metres) */
export const FOOTING = PLAYER_RADIUS * 0.6;

/** G-12b · the bake's ground at (x, z) while the destination the player is at has mounted, else undefined — at home, or in
 *  the frames before the bake mounts. */
export function destinationFloorAt(st: State, x: number, z: number): number | undefined {
  return st.destination && getMountedRegion() === st.destination ? destinationGroundY(x, z) : undefined;
}

/** as far as the player's shoulders reach, four ways through them */
const ACROSS = [0, 1, 2, 3].map((i) => [Math.cos(i * Math.PI / 4) * PLAYER_RADIUS, Math.sin(i * Math.PI / 4) * PLAYER_RADIUS]);

/** The ground of a visited world as whoever walks on it feels it, their feet at `feetY`: over a crack no wider than their
 *  shoulders reach, it is the crack's edges. There are some where two pieces of a landscape meet, two metres deep: too
 *  deep to climb out of again. */
function footing(x: number, z: number, feetY: number): number {
  let y = destinationGroundY(x, z);
  for (const [dx, dz] of ACROSS) {
    const edge = Math.min(destinationGroundY(x - dx, z - dz), destinationGroundY(x + dx, z + dz));
    if (edge > y && edge <= feetY + STEP) y = edge; // (what is higher is no edge, but walls to either side)
  }
  return y;
}

/** What is under somebody at (x, z) whose feet are at `feetY`: how high it is, and how high the bare ground there. That is
 *  the least of it, for one cannot fail to step onto the earth; anything on it has to be within a step. */
export function floorUnder(st: State, x: number, z: number, feetY: number, riding: boolean): { y: number; ground: number } {
  // Not the ground of the place they have left: `destination` is another the moment they travel, and its own is laid some
  // frames after, when its bake has loaded. Whatever stood at the new coordinates on the old bake was up to 234 m high, and
  // they were flown up to it and dropped. Until then their floor is where their feet are, so that nothing moves them.
  if (st.destination && getMountedRegion() !== st.destination) return { y: feetY, ground: feetY };
  const ground = st.destination ? footing(x, z, feetY) : homeGroundY(x, z);
  return { ground, y: Math.max(ground, topUnder(solidsHere(st), x, z, FOOTING, feetY + frameOf(riding).step)) };
}
