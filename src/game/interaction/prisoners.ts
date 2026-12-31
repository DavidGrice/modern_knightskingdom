// What there is to do with prisoners (game/prisoners/): whoever lies beaten can be bound, and whom the player leads can be locked
// up in any finished jail of his, or let go. In the room of a jail he can talk to whoever sits there (prisoners/fate.ts).
import type { GameState } from '@/game/store/gameStore';
import { foesIn, type EnemyData } from '@/game/combat';
import { isBeaten } from '@/game/combat/knockdown';
import { KIND_LABEL } from '@/game/data/enemies';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { beforeIt } from '@/game/data/interiors';
import { INTERACT_RANGE } from '@/game/data/world';
import { feetOfFolk } from '@/game/encounters/folk';
import { bladeReaches, feetOf, standingY } from '@/game/hitbox';
import { inTheCell } from '@/game/indoors';
import { inSight } from '@/game/navgrid';
import { playerState } from '@/game/playerState';
import { ledFolk } from '@/game/prisoners/led';
import { heldIn, jailsOf, ledOne, placesIn, takesOneMore, wordsFor } from '@/game/prisoners/rules';
import type { PlacedBuilding } from '@/game/types';
import { capital, inSentence, theName } from '@/lib/words';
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
  return jailsOf(st.buildings).map((b) => {
    const name = theName(BUILDABLE_BY_ID[b.type].name), goesIn = takesOneMore(b, st.prisoners), isFull = heldIn(b, st.prisoners).length >= placesIn(b.type);
    return {
      x: b.x, y: 2, z: b.z, range: Math.max(INTERACT_RANGE, beforeIt(b.type) + 1),
      t: {
        id: b.id, kind: 'lock_up', duration: 1, actionable: isHere && goesIn,
        label: !goesIn ? `${capital(name)} cannot hold one more` : !isHere ? `Wait for ${inSentence(led.name)}`
          : `Lock ${wordsFor(led).them} in ${name}${isFull ? '. It is full: they may break out.' : ''}`,
      },
    };
  });
}

/** Whom the player looks at in the room of the jail he is in, through the bars. */
export function cellmate(st: Pick<GameState, 'prisoners'>, jail: PlacedBuilding, y: number, looksAt: (x: number, z: number, y: number) => number | null): Target | null {
  let best: { t: Target; score: number } | null = null;
  for (const { p, at } of inTheCell(jail, st.prisoners)) {
    const score = looksAt(at.x, at.z, y);
    if (score !== null && score > (best?.score ?? -Infinity)) {
      best = { score, t: { id: `${p.id}`, kind: 'prisoner', duration: 0, actionable: true, once: true, label: `Talk to ${p.name}` } };
    }
  }
  return best?.t ?? null;
}

/** whom the player leads, if he looks at them: they are always near, so they are offered only where nothing else is */
export function letGo(st: Pick<GameState, 'prisoners'>, looksAt: (x: number, z: number, y: number) => number | null): { t: Target; score: number } | null {
  const led = ledOne(st.prisoners), f = ledFolk(), score = f && looksAt(f.x, f.z, feetOfFolk(f) + 1.3);
  if (!led || score === null) return null;
  return { score, t: { id: CAPTIVE, kind: 'let_go', duration: 1.5, actionable: true, label: `Let ${wordsFor(led).them} go`, at: f! } };
}
