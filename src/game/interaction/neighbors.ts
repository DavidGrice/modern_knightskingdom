// The player's own people as somebody to talk to (game/villageTalk.ts): whoever is up and about where he is, or in the house
// that he is in. One of them is offered to a player who looks at them and has nothing else in reach: they are at work where he
// is at work, and a word of greeting is not to be in the way of it.
import { livesIn } from '@/game/data/villagers';
import { EYE_HEIGHT } from '@/game/data/world';
import { guardAt, defenderState } from '@/game/defenders';
import { standingIn } from '@/game/indoors';
import type { GameState } from '@/game/store/gameStore';
import type { Villager } from '@/game/types';
import { hasTime } from '@/game/villageTalk';
import { villagerAt, villagerMobs } from '@/game/villagerMobs';
import { feetAt } from '@/game/walking';
import type { Target } from './types';

type Spot = { x: number; z: number };

/** how high somebody's chest is over their feet, which is where one looks at them */
const CHEST = 1.2;
/** who stands so much higher or lower than the player, on a wall or at the foot of one, is not beside him (metres) */
const LEVEL = 1.2;

/** where somebody is for a player in the same world, or in the same house (its id); null: out of his sight */
function whereabouts(v: Villager, st: GameState): Spot | null {
  if (livesIn(v) !== (st.destination ?? null)) return null;
  if (!st.interior) return villagerAt(v);
  const house = villagerMobs[v.id]?.indoors === st.interior && st.buildings.find((b) => b.id === st.interior);
  return house ? standingIn(house, v.id) : null;
}

/** Whom the player can talk to, whose eyes are at `eye`: the one he looks at best (`looksAt`, null for whom he does not look
 *  at, or cannot reach). */
export function neighbor(st: GameState, eye: Spot & { y: number }, looksAt: (x: number, z: number, y: number) => number | null): Target | null {
  let best: { who: Villager; score: number } | null = null;
  for (const v of st.villagers) {
    const at = whereabouts(v, st);
    // (taken to be as high as the player first: how high the ground is under each of them costs more to ask)
    if (!at || looksAt(at.x, at.z, eye.y - EYE_HEIGHT + CHEST) === null || !hasTime(v)) continue;
    const feet = st.interior ? eye.y - EYE_HEIGHT : v.job === 'defender' ? guardAt(defenderState[v.id]).y : feetAt(st.destination ?? null, at.x, at.z);
    const score = Math.abs(eye.y - EYE_HEIGHT - feet) <= LEVEL ? looksAt(at.x, at.z, feet + CHEST) : null;
    if (score !== null && score > (best?.score ?? -Infinity)) best = { who: v, score };
  }
  return best && { id: best.who.id, kind: 'villager', duration: 0, actionable: true, once: true, label: `Talk to ${best.who.name}` };
}

/** whether any of them is so near */
export const neighborsWithin = (st: GameState, at: Spot, range: number): boolean => (
  st.villagers.some((v) => { const w = whereabouts(v, st); return !!w && Math.hypot(w.x - at.x, w.z - at.z) <= range; })
);
