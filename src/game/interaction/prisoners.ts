// What there is to do with prisoners (game/prisoners/): whoever lies beaten can be bound, and whom the player leads can be locked
// up in any finished jail of his, or let go.
import type { GameState } from '@/game/store/gameStore';
import { foesIn, type EnemyData } from '@/game/combat';
import { isBeaten } from '@/game/combat/knockdown';
import { KIND_LABEL } from '@/game/data/enemies';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { beforeIt } from '@/game/data/interiors';
import { INTERACT_RANGE } from '@/game/data/world';
import { groundYIn } from '@/game/ground';
import { bladeReaches, feetOf, standingY } from '@/game/hitbox';
import { inSight } from '@/game/navgrid';
import { playerState } from '@/game/playerState';
import { ledFolk } from '@/game/prisoners/led';
import { jailsOf, ledOne, wordsFor } from '@/game/prisoners/rules';
import { inSentence, theName } from '@/lib/words';
import type { Target } from './types';

/** the length of the rope, and a little: farther behind, whoever he leads is not at the jail yet */
const AT_HIS_BACK = 5;
/** whether the player could lay his hands on somebody whose feet are there: not from up on a wall, nor through one */
function atHand({ mob }: EnemyData, world: string | null): boolean {
  const feet = feetOf(mob);
  return bladeReaches(playerState.y, feet.y) && inSight(playerState, feet, world);
}

interface Offered { x: number; y: number; z: number; range?: number; t: Target }

/** (the same for binding somebody and for letting them go: the key held on past the one does not do the other as well) */
const CAPTIVE = 'captive';

/** All there is to do now, each at the height it is looked at. (A jail from a step farther off than its door is offered: there
 *  are two of them before it.) */
export function captives(st: Pick<GameState, 'destination' | 'prisoners' | 'buildings'>): Offered[] {
  const led = ledOne(st.prisoners), world = st.destination ?? null;
  if (!led) {
    return foesIn(world).filter((e) => isBeaten(e) && atHand(e, world)).map((e) => ({
      x: e.mob.x, y: standingY(e.mob) + 0.4, z: e.mob.z,
      t: { id: CAPTIVE, kind: 'bind', duration: 1, actionable: true, label: `Bind ${e.who?.name ?? theName(KIND_LABEL[e.kind])}` },
    }));
  }
  if (world !== null) return [];
  const f = ledFolk(), isHere = !!f && Math.hypot(f.x - playerState.x, f.z - playerState.z) < AT_HIS_BACK;
  return jailsOf(st.buildings).map((b) => ({
    x: b.x, y: 2, z: b.z, range: Math.max(INTERACT_RANGE, beforeIt(b.type) + 1),
    t: {
      id: b.id, kind: 'lock_up', duration: 1, actionable: isHere,
      label: isHere ? `Lock ${wordsFor(led).them} in ${theName(BUILDABLE_BY_ID[b.type].name)}` : `Wait for ${inSentence(led.name)}`,
    },
  }));
}

/** whom the player leads, if he looks at them: they are always near, so they are offered only where nothing else is */
export function letGo(st: Pick<GameState, 'prisoners'>, looksAt: (x: number, z: number, y: number) => number | null): { t: Target; score: number } | null {
  const led = ledOne(st.prisoners), f = ledFolk(), score = f && looksAt(f.x, f.z, groundYIn(f.region, f.x, f.z) + (f.lift ?? 0) + 1.3);
  if (!led || score === null) return null;
  return { score, t: { id: CAPTIVE, kind: 'let_go', duration: 1.5, actionable: true, label: `Let ${wordsFor(led).them} go` } };
}
