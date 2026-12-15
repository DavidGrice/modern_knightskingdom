// G-15a · the player finding an outlaw band: at its destination, within HIDEOUT_SIGHT of where it lies up.
import type { GameState } from '@/game/store/gameStore';
import { HIDEOUT_AT, hideoutSpot } from '@/game/data/hideouts';
import { HIDEOUT_SIGHT } from '@/game/hideouts';
import { playerState } from '@/game/playerState';

export function hideoutScoutDirector(st: GameState): void {
  const site = st.destination ? HIDEOUT_AT[st.destination] : undefined;
  if (!site) return;
  const at = hideoutSpot(site);
  if (Math.hypot(playerState.x - at.x, playerState.z - at.z) < HIDEOUT_SIGHT) st.scoutHideout(site.destination, 'visit');
}
