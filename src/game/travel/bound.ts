// Where the player has asked the travel map to show them the way to: a place of the realm that they have never been to, and have to find
// by themselves. The map marks it, a stretch ahead of them on the road, until they are there. A leaf: goal.ts asks it.
import { onCrossing } from '../realm/crossing';
import { alongLine } from '../realm/lines';
import { GATES } from '../realm/lines.data';
import { HOME_GATE, type Point } from '../realm/routes';
import { ON_THE_PIER } from './ferry.data';
import { onSessionReset } from '../store/sessionHooks';
import { BY_SEA, FERRY_FROM, isAtHome, wayTo, type Goal } from './ways';

let place: Goal | null = null;
export const boundFor = (): Goal | null => place;
export function showTheWay(to: Goal | null): void { place = to; }
onCrossing((to) => { if (to !== null && to === place) place = null; });
onSessionReset(() => { place = null; });

/** how far ahead of them it is marked (metres), and how far they go before the way is looked for anew */
const AHEAD = 110, ANEW = 24;
let known: { to: Goal; i: number; j: number; way: readonly Point[] | null } | null = null;
/** the next stretch of the way for whoever is at (x, z) of the place they are in (null: the open country, or home) */
export function nextOnTheWay(to: Goal, from: string | null, x: number, z: number): { x: number; z: number } | null {
  // (over the sea by the ferry, whose captain stands on the pier)
  if (to === BY_SEA && from === FERRY_FROM) return ON_THE_PIER;
  // (out of a place by its pass, and from home by the gate to the road)
  if (from !== null) { const [gx, gz] = GATES[from as keyof typeof GATES] ?? [x, z]; return { x: gx, z: gz }; }
  if (isAtHome(from, x, z)) return { x: HOME_GATE[0], z: HOME_GATE[1] };
  const [i, j] = [Math.round(x / ANEW), Math.round(z / ANEW)];
  if (known?.to !== to || known.i !== i || known.j !== j) known = { to, i, j, way: wayTo(to === BY_SEA ? FERRY_FROM : to, from, x, z) };
  if (!known.way) return null;
  const { x: ax, z: az } = alongLine(known.way, AHEAD);
  return { x: ax, z: az };
}
