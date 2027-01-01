// CLN-13 · skeletons rising at night near the player at home, and crumbling at dawn.
import type { EnemyData } from '@/game/combat';
import type { GameState } from '@/game/store/gameStore';
import { worldEnv } from '@/game/env';
import { sought } from '@/game/enemyAi/sought';
import { playerState } from '@/game/playerState';
import { audio } from '@/lib/audio';
import { feastNow } from '@/game/feast/now';
import { navBlocked } from '@/game/navgrid';
import { WORLD_HALF } from '@/game/data/world';
import { roadEntry } from '@/game/data/road';
import { insideWalls } from '@/game/fort';
import { LOTS } from '@/game/realm/plan';
import { STUD } from '@/game/wilds/helpers';
import { GRAVES } from '@/game/wilds/moor/plan';
import { pick } from '@/lib/rng';
import type { Counter, Spawn } from './types';

/** On the Barrow Moor the dead get up out of the abbey's graves by night, as long as somebody is about there: no more than so many at once,
 *  each between so many metres from the player, and the next one after so many seconds. */
const MOOR = 'barrow-moor', AT_ONCE = 5, OUT_OF = [9, 46] as const, NEXT = [5, 11] as const;
const between = ([least, most]: readonly [number, number]): number => least + Math.random() * (most - least);
function theDeadOfTheMoor(list: EnemyData[], spawn: Spawn, skelTimer: Counter): void {
  const up = list.filter((e) => e.kind === 'skeleton' && e.world === MOOR && e.mob.state !== 'dying');
  if (worldEnv.night <= 0.62) {
    for (const e of up) Object.assign(e.mob, { state: 'dying', dieT: 0 });
    return;
  }
  if ((skelTimer.current -= 1) > 0 || up.length >= AT_ONCE) return;
  const { x: ox, z: oz } = LOTS[MOOR], open = GRAVES.map(({ x, z }) => ({ x: ox + x * STUD, z: oz + (z + 3) * STUD })).filter(({ x, z }) => {
    const far = Math.hypot(x - playerState.x, z - playerState.z);
    return far > OUT_OF[0] && far < OUT_OF[1];
  });
  if (!open.length) return;
  skelTimer.current = between(NEXT);
  const { x, z } = pick(open);
  spawn('skeleton', x, z);
  audio.playAt('skeleton', x, z, 0.7);
}

export function nightSkeletonDirector(st: GameState, list: EnemyData[], spawn: Spawn, skelTimer: Counter): void {
  if (st.destination === MOOR) theDeadOfTheMoor(list, spawn, skelTimer);
  // skeletons rise at night NEAR THE PLAYER, crumble at dawn — spawn
  // position is anchored to where the player is (see below), which is
  // only meaningful while the player is actually standing at the
  // homestead to have them rise beside them, so this part alone stays
  // gated on `st.destination` (a real "player must be home" case, unlike
  // the raid logic (raidDirector.ts) — see that block's own comment for why
  // IT no longer early-returns here). Wave 18 #5 bugfix: this used to be a
  // single `if (st.destination) return;` that also swallowed the raid
  // cooldown/resolve/trigger logic after it every frame the player was away —
  // now it only wraps what actually needs the player's own position.
  if (!st.destination) {
    const skeletons = list.filter((e) => e.kind === 'skeleton' && e.mob.state !== 'dying');
    if (worldEnv.night > 0.62) {
      skelTimer.current -= 1;
      // (none where everybody sits by the light of a feast, nor out in the open country, where nobody who goes by the homestead's grid
      // could follow the player)
      // (it is round the house that the player is in, not round the room it leads to: that lies in a corner of the map)
      const player = sought(), isOut = Math.max(Math.abs(player.x), Math.abs(player.z)) > WORLD_HALF - 40;
      if (skeletons.length < 3 && skelTimer.current <= 0 && !feastNow() && !isOut) {
        skelTimer.current = 14 + Math.random() * 14;
        // Wave 20 · a ring point can land inside a fully walled-in
        // homestead (insideWalls, game/fort.ts — the same cheap cached
        // flood-fill Sound Walls already reads), which used to rise a
        // skeleton on the wrong side of your own fence. A few re-rolls are
        // enough given the ring sits 26-38m out and a typical wall
        // footprint is small against that; if every try still lands
        // inside, fall back to the same road-entry treatment dusk raiders
        // already get rather than spawning somewhere unchecked.
        // Wave 34 (G6.3) · insideWalls only floods the outer wall
        // boundary, so it stayed blind to a BUILDING placed inside that
        // yard — a ring point could still land inside a house/workshop's
        // own footprint. navBlocked (navgrid.ts) already rebuilds from
        // every placed building's real collision boxes, not just walls,
        // and is already this cheap (one grid lookup), so it's a one-line
        // addition to the same reroll rather than a new pass.
        let sx = 0, sz = 0, placed = false;
        for (let tries = 0; tries < 6; tries++) {
          const a = Math.random() * Math.PI * 2;
          const r = 26 + Math.random() * 12;
          const cx = player.x + Math.cos(a) * r;
          const cz = player.z + Math.sin(a) * r;
          if (!insideWalls(cx, cz) && !navBlocked(cx, cz)) { sx = cx; sz = cz; placed = true; break; }
        }
        if (!placed) {
          const entry = roadEntry();
          sx = entry.x;
          sz = entry.z;
        }
        // approaching is independent of raid — a fallback skeleton walks in
        // via the nav grid like a raider does, without being counted as one
        spawn('skeleton', sx, sz, false, undefined, !placed);
        audio.playAt('skeleton', sx, sz, 0.7);
        st.notify('A skeleton rises in the dark!', false, 'skull');
      }
    } else {
      for (const e of skeletons) {
        e.mob.state = 'dying';
        e.mob.dieT = 0;
      }
    }
  }
}
