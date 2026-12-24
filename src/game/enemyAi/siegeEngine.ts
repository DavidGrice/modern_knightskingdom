// A siege crew's man at his engine (crew.ts's MannedEngine: Cedric's war party brings one). It stands by the road, where it
// was set up. While it is loaded he turns it on one piece of the homestead after another, going round behind it as it
// turns, and looses it once it points there. He leaves it for nobody but whoever comes up to fight him (step.ts's chain),
// and goes back to it afterwards.
import type { EnemyData } from '@/game/combat';
import type { GameState } from '@/game/store/gameStore';
import { crewPost, type MannedEngine } from '@/game/crew';
import { labAssetId } from '@/game/data/buildables';
import { KEEP_SOCKETS } from '@/game/data/keep';
import { labCanFire } from '@/game/data/labCapabilities';
import { yawTo } from '@/game/facing';
import { fireSound } from '@/game/siege';
import { isBuilt, isHomeBuilding } from '@/game/types';
import { fireProp } from '@/components/world/RiggedProp';
import { audio } from '@/lib/audio';
import { clamp, wrapAngle } from '@/lib/math';
import { pick } from '@/lib/rng';
import { swingAt } from './engage';

/** what a shot of it takes off the piece it strikes, and how long it takes to load (seconds): this, or up to 3 more */
const DMG = 20;
const LOADING = 7;
/** how long he watches where a shot goes before he turns it on the next piece (seconds) */
const WATCHES = 1.5;
/** how fast it turns (radians a second): half round in the time that is left */
const TURN_RATE = 0.6;
/** this near to pointing at its mark it does, and this near to his post he is at it */
const THERE = 0.02;

type Mark = NonNullable<MannedEngine['mark']>;

/** the engine of the enemy `id`, as its model is known to whatever sets its arm off */
export const engineId = (id: number): string => `siegeCrew_${id}`;

/** every finished piece of the homestead, the keep's one by one */
function marksIn({ buildings, keep }: GameState): Mark[] {
  return [
    ...buildings.filter((b) => isBuilt(b) && isHomeBuilding(b) && b.type !== 'keep')
      .map(({ id, x, z }) => ({ id, keep: false, x, z })),
    ...(keep ? KEEP_SOCKETS.filter((s) => keep.parts[s.id] && (keep.built[s.id] ?? 0) >= 1)
      .map((s) => ({ id: s.id, keep: true, x: keep.x + s.x, z: keep.z + s.z })) : []),
  ];
}

function loose({ id, mob: m }: EnemyData, engine: MannedEngine, mark: Mark, st: GameState): void {
  m.attackCd = LOADING + Math.random() * 3;
  engine.mark = undefined;
  fireProp(engineId(id));
  fireSound(labAssetId(engine.type), engine.x, engine.z);
  audio.playAt('explosion', mark.x, mark.z, 0.7);
  const cause = 'was battered by a Siege Engineer';
  if (mark.keep) st.damageKeepPart(mark.id, DMG, cause);
  else st.damageBuilding(mark.id, DMG, cause, true); // (it is left a ruin)
}

/** one frame of his work; `pace` is how fast he goes */
export function workEngine(data: EnemyData, engine: MannedEngine, st: GameState, dt: number, pace: number): void {
  const m = data.mob;
  if (labCanFire(labAssetId(engine.type))) {
    // what it is turned on may have fallen to somebody else by the time it is loaded
    const { mark } = engine;
    if (mark && m.attackCd <= dt && !marksIn(st).some((p) => p.id === mark.id && p.keep === mark.keep)) engine.mark = undefined;
    if (!engine.mark && m.attackCd < LOADING - WATCHES) {
      const marks = marksIn(st);
      if (marks.length) engine.mark = pick(marks);
    }
  }
  const { mark } = engine;
  const off = mark ? wrapAngle(yawTo(engine, mark) - engine.yaw) : 0;
  engine.yaw += clamp(off, -TURN_RATE * dt, TURN_RATE * dt);
  // he keeps behind it, looking where it points; and on his way back to it, where he goes
  const post = crewPost(engine), away = Math.hypot(post.x - m.x, post.z - m.z), step = pace * dt;
  m.yaw += wrapAngle((away > step ? yawTo(m, post) : engine.yaw) - m.yaw) * Math.min(1, dt * 6);
  if (away > step) {
    m.x += ((post.x - m.x) / away) * step;
    m.z += ((post.z - m.z) / away) * step;
  } else Object.assign(m, post);
  if (Math.abs(off) > THERE || away > THERE) {
    m.state = 'wander';
  } else if (mark) {
    swingAt(m, dt, null, () => loose(data, engine, mark, st));
    return;
  } else m.state = 'attack'; // (at rest)
  m.attackCd = Math.max(0, m.attackCd - dt);
}
