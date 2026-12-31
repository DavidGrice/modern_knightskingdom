// What somebody who fights beside the player away from home does in a frame (game/allies.ts): he goes for the nearest foe he can
// see, strikes or shoots at him, and with nobody left goes back to his post.
import { foesIn, resolveEnemyKill, type EnemyData } from './combat';
import { biteOf, leapOn } from './combat/bite';
import { stillStands } from './combat/knockdown';
import { aimFor } from './combat/sightline';
import type { Swing } from './combat/fightClips';
import { guardWields } from './crafting/allies';
import { allyState, type Ally, type Fellow } from './allies';
import { guardAt } from './defenders';
import { feetOf } from './hitbox';
import { playerState } from './playerState';
import { headFor, inSight } from './navgrid';
import { useGameStore } from './store/gameStore';
import { footing, stopAtSolids } from './walking';
import { GUARD } from './data/posts';
import { wrapAngle } from '@/lib/math';

/** how far he sees a foe from where he is, and how far from his post he goes after one (metres) */
const SEES = 24, GOES = 34;
const REACHES = 1.9, SHOOTS = 17;
/** his paces to a fight and back to his post (metres a second), and how near his post is near enough */
const RUN = 3, WALK = 1.5, AT_HIS_POST = 1.2;
/** how near they keep to the player whom they follow, and from how far off they are simply beside them again: one can ride */
const KEEPS = 2.5, LEFT_BEHIND = 40;
/** no two of them stand closer than this */
const APART = 1.4;

/** what he keeps from one frame to the next beside his state: where he looks, how many swings he has begun, and a shot he has drawn */
export interface Bearing { yaw: number; swings: number; drawn: { at: number; t: number } | null }
export type Does = 'rests' | 'walks' | 'runs' | 'fights';

/** the one he goes for: the nearest whom he sees and who is not too far off his post */
function foeOf(a: Ally, foes: readonly EnemyData[]): EnemyData | null {
  let best: EnemyData | null = null, near = SEES;
  for (const e of foes) {
    if (!stillStands(e) || e.kind === 'storm' || Math.hypot(e.mob.x - a.postX, e.mob.z - a.postZ) > GOES) continue;
    const d = Math.hypot(e.mob.x - a.x, e.mob.z - a.z);
    if (d < near) [best, near] = [e, d];
  }
  return best;
}

/** One frame of one who is on his feet. */
export function stepAlly(a: Ally, who: Fellow, b: Bearing, swing: Swing, dt: number): Does {
  const shot = b.drawn, from = { x: a.x, z: a.z }, isArcher = who.loadout === 'bow', foes = who.follows ? [] : foesIn(a.world);
  b.drawn = null;
  a.attackCd = Math.max(0, a.attackCd - dt);
  const turn = (dx: number, dz: number, pace: number) => { b.yaw += wrapAngle(Math.atan2(-dx, -dz) - b.yaw) * Math.min(1, dt * pace); };
  const goes = (x: number, z: number, pace: number) => {
    const { nx, nz, dist } = headFor(a, x, z, dt), step = Math.min(dist, pace * dt);
    a.x += nx * step;
    a.z += nz * step;
    turn(nx, nz, 5);
  };
  let does: Does = 'rests', target = foeOf(a, foes), blocked = false;
  const sees = (e: EnemyData) => inSight(guardAt(a), feetOf(e.mob), a.world);
  const farTo = (e: EnemyData) => Math.hypot(e.mob.x - a.x, e.mob.z - a.z);
  if (target && isArcher) ({ target, blocked } = aimFor(target, foes.filter((e) => stillStands(e) && e.kind !== 'storm'), farTo, SHOOTS, sees));
  a.busy = !!target;
  if (target && farTo(target) <= (isArcher ? SHOOTS : REACHES) && !blocked) {
    const it = target;
    does = 'fights';
    turn(it.mob.x - a.x, it.mob.z - a.z, 6);
    const strike = () => {
      const { pieces } = useGameStore.getState(), arms = who.villager ? guardWields(pieces, who.villager) : null;
      const cause = who.villager ? { by: 'defender', villager: who.villager } as const : { by: 'villager', villager: who } as const;
      const leap = biteOf(it, who.strike, arms?.weapon ?? null, cause);
      if (it.hp <= 0 && it.mob.state !== 'dying') resolveEnemyKill(it, cause);
      if (leap) leapOn(leap);
    };
    if (isArcher && shot?.at === it.id) {
      if ((shot.t -= dt) > 0) b.drawn = shot;
      else if (sees(it)) strike();
    } else if (a.attackCd <= 0) {
      a.attackCd = who.every;
      b.swings += 1;
      if (isArcher) b.drawn = { at: it.id, t: swing.hit };
      else strike();
    }
  } else if (target) {
    does = 'runs';
    goes(target.mob.x, target.mob.z, RUN);
  } else if (who.follows) {
    const far = Math.hypot(playerState.x - a.x, playerState.z - a.z);
    if (far > LEFT_BEHIND) Object.assign(a, { x: playerState.x + 1.5, y: playerState.y, z: playerState.z + 1.5 });
    else if (far > KEEPS) {
      does = far > 6 ? 'runs' : 'walks';
      goes(playerState.x, playerState.z, far > 14 ? RUN * 2 : far > 6 ? RUN : WALK);
    }
  } else {
    const far = Math.hypot(a.postX - a.x, a.postZ - a.z);
    if (far > AT_HIS_POST) {
      does = far > 12 ? 'runs' : 'walks';
      goes(a.postX, a.postZ, far > 12 ? RUN : WALK);
    }
  }
  if (does !== 'rests') for (const o of Object.values(allyState)) {
    const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz);
    if (o !== a && o.world === a.world && o.state === 'ok' && d > 0.001 && d < APART) {
      a.x += (dx / d) * (APART - d) * 0.5;
      a.z += (dz / d) * (APART - d) * 0.5;
    }
  }
  if (stopAtSolids(a.world, a, from, GUARD.r) && does === 'walks') does = 'rests';
  a.y = footing(a.world, a, dt);
  return does;
}
