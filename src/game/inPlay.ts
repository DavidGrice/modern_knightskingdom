// Whether the player's hands are free. Most keys, the fight, the pointer and the middle of the HUD go by one of these.
import type { GameState } from './store/gameStore';

type Doing = Pick<GameState, 'paused' | 'buildMode' | 'panel'>;

/** the game is not paused */
export const awake = (st: Doing): boolean => !st.paused;
/** ...nor seen from above, for building */
export const afoot = (st: Doing): boolean => !st.paused && !st.buildMode;
/** ...and no window is open: out in the world with nothing before them */
export const inPlay = (st: Doing): boolean => afoot(st) && st.panel === 'none';
