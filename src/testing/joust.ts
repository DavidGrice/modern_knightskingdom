// A joust that is on, for whoever stands back for one or shows it.
import { RICHARD } from '@/game/data/tilt';
import { useLists, type Joust } from '@/game/tilt/now';
import { newTilt } from '@/game/tilt/rules';

/** The player and Richard stand ready at either end of the rail. (Over with `useLists.setState({ joust: null })`.) */
export function jousting(): Joust {
  const joust: Joust = { foe: RICHARD, tilt: newTilt([RICHARD.top, RICHARD.top], RICHARD.skill, 1) };
  useLists.setState({ joust });
  return joust;
}
