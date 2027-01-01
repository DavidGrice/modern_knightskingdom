// The player's own part in the realm, once in every frame that they walk: which place of it they are in now, and what is about.
import { isOnTheWay } from '../combat';
import { isLaid } from '../ground';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import { lookAbout } from './about';
import { inRealm, placeFrom } from './plan';

/** They stand at (x, z). (Whoever is about to be put elsewhere has not gone there.) */
export function stepRealm(x: number, z: number): void {
  const st = useGameStore.getState();
  if (st.interior || !inRealm(st.destination) || playerState.pendingTeleport || isOnTheWay()) return;
  lookAbout(x, z);
  const now = placeFrom(st.destination, x, z);
  // (nobody gets into a place whose land is not there yet: playerPhysics/collide.ts)
  if (now !== st.destination && (now === null || isLaid(now))) st.comeTo(now);
}
