// A siege crew's man at his engine (foesEngines.ts: Cedric's war party brings one). It stands by the road, where it was
// set up. While it is loaded he turns it on one piece of the homestead after another, going round with it as it turns, and
// looses it once it points there. He leaves it for nobody but whoever comes up to fight him (step.ts's chain), and goes
// back to it afterwards.
import type { EnemyData } from '@/game/combat';
import type { GameState } from '@/game/store/gameStore';
import { crewSpot } from '@/game/engines';
import { takeAim, throwAtMark, type FoesEngine } from '@/game/foesEngines';
import { wrapAngle } from '@/lib/math';
import { swingAt } from './engage';

/** what a shot of it takes off the piece it strikes, and how long it takes to load (seconds): this, or up to 3 more */
const DMG = 20;
const LOADING = 7;
/** this near to his place at it he is there (metres) */
const THERE = 0.02;

/** farther from it than this he goes round what stands in between, and that is his engine as often as not (metres) */
const CLOSE_BY = 1.5;

/** one frame of his work; `pace` is how fast he goes, and `way` which way round to a spot */
export function workEngine(
  { mob: m }: EnemyData, engine: FoesEngine, st: GameState, dt: number, pace: number, way: (x: number, z: number) => { nx: number; nz: number },
): void {
  const points = takeAim(engine, st, m.attackCd, dt);
  // he keeps with it, looking where it points; and on his way back to it, where he goes
  const post = crewSpot(engine)!, away = Math.hypot(post.x - m.x, post.z - m.z), step = pace * dt;
  const { nx, nz } = away > CLOSE_BY ? way(post.x, post.z) : { nx: (post.x - m.x) / (away || 1), nz: (post.z - m.z) / (away || 1) };
  m.yaw += wrapAngle((away > step ? Math.atan2(-nx, -nz) : engine.yaw) - m.yaw) * Math.min(1, dt * 6);
  if (away > step) {
    m.x += nx * step;
    m.z += nz * step;
  } else Object.assign(m, { x: post.x, z: post.z });
  if (away > THERE || (engine.mark && !points)) {
    m.state = 'wander';
  } else if (engine.mark) {
    swingAt(m, dt, null, () => {
      m.attackCd = LOADING + Math.random() * 3;
      throwAtMark(engine, DMG, 'was knocked down by a stone thrower');
    });
    return;
  } else m.state = 'attack'; // (at rest)
  m.attackCd = Math.max(0, m.attackCd - dt);
}
