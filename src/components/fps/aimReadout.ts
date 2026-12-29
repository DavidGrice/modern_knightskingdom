// CLN-26 · what the crosshair is on, and its nameplate: whoever is here for the player to look at, the look resolved
// against them ten times a second, and the target's head projected to the screen every frame. Both write
// game/targeting.ts's aimState, which the HUD reads.
import * as THREE from 'three';
import type { GameState } from '@/game/store/gameStore';
import { foeName, foesIn } from '@/game/combat';
import { inRoom } from '@/game/data/interiors';
import { courtHere, isNpcPresent } from '@/game/data/npcs';
import { livesIn } from '@/game/data/villagers';
import { EYE_HEIGHT } from '@/game/data/world';
import { defenderState, guardAt } from '@/game/defenders';
import { worldEnv } from '@/game/env';
import { useRoad } from '@/game/encounters/folk';
import { groundYIn } from '@/game/ground';
import { headY, standingY, TALL } from '@/game/hitbox';
import { hasLineOfSight } from '@/game/navgrid';
import { playerState } from '@/game/playerState';
import { aimAt, aimState, type Aimable } from '@/game/targeting';
import { villagerAt } from '@/game/villagerMobs';
import { capital } from '@/lib/words';
import { feetAt } from '@/game/walking';

/** scratch for projecting the aim target's head to screen space */
const plateV = new THREE.Vector3();
/** scratch for the aim ray — like plateV, never kept past the statement that reads it */
const look = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();

/** seconds between two looks: the ray is cheap, but the readout is drawn no oftener than this */
const LOOK_EVERY = 0.1;

/** Everybody the player can look at where he is: the foes of this world, who of the court is out, and those of his own
 *  people who live here, each where they stand. */
export function peopleHere(st: Pick<GameState, 'destination' | 'completedQuests' | 'campaign' | 'villagers' | 'bestiary'>): Aimable[] {
  const world = st.destination;
  const people: Aimable[] = [];
  for (const e of foesIn(world)) {
    if (e.mob.state === 'dying') continue;
    people.push({
      key: `enemy:${e.id}`, kind: e.kind, name: foeName(e), standing: 'hostile',
      hp: Math.max(0, e.hp), maxHp: e.maxHp, known: st.bestiary.includes(e.kind),
      x: e.mob.x, z: e.mob.z, feet: standingY(e.mob), height: headY(e), boxes: String(e.id),
    });
  }
  const friend = (key: string, kind: string, name: string, x: number, z: number, feet: number) => {
    people.push({ key: `${kind}:${key}`, kind, name, standing: 'friendly', x, z, feet, height: feet + TALL });
  };
  for (const n of courtHere(st)) {
    if (!isNpcPresent(n, st.completedQuests, worldEnv.time)) continue;
    friend(n.id, 'npc', n.name, n.x, n.z, feetAt(world, n.x, n.z));
  }
  for (const v of st.villagers) {
    const at = livesIn(v) === world ? villagerAt(v) : null;
    if (!at) continue;
    const guard = v.job === 'defender' ? defenderState[v.id] : null;
    friend(v.id, 'villager', v.name, at.x, at.z, guard ? guardAt(guard).y : feetAt(world, at.x, at.z));
  }
  for (const f of useRoad.getState().folk) if (f.region === (world ?? null)) friend(f.id, 'wayfarer', capital(f.name), f.x, f.z, groundYIn(world, f.x, f.z) + (f.lift ?? 0));
  return people;
}

/** Whether a hill or a wall hides from the player what lies `far` along the look `look` from `eye`, the camera's. Asked from the
 *  spot on that line beside the player's own head: the chase camera stands behind them, and in whatever is behind them. */
export function hidden(far: number, eye: THREE.Vector3, look: THREE.Vector3, world: string | null): boolean {
  const { x, y, z } = playerState;
  const beside = (x - eye.x) * look.x + (y + EYE_HEIGHT - eye.y) * look.y + (z - eye.z) * look.z;
  from.copy(eye).addScaledVector(look, THREE.MathUtils.clamp(beside, 0, far));
  to.copy(eye).addScaledVector(look, far);
  return !hasLineOfSight(from.x, from.y, from.z, to.x, to.y, to.z, world);
}

/** what the crosshair is on — one answer feeding the readout, the crosshair's colour and the collection-book scan, so all
 *  three always agree */
export function readAim(st: GameState, camera: THREE.Camera, aimTimer: { current: number }, frozen: boolean, dt: number): void {
  aimTimer.current -= dt;
  if (aimTimer.current > 0) return;
  aimTimer.current = LOOK_EVERY;
  const { position } = camera;
  const who = frozen ? null : aimAt(position, camera.getWorldDirection(look), peopleHere(st));
  // A foe is not given away through a hill or a wall, for no shot reaches him there either. (The walls of a room are nothing to
  // the land outside: whoever is in it with the player is seen, and nobody else.)
  const unseen = !!who && who.standing === 'hostile'
    && (st.interior ? !inRoom(st.interior, st.buildings, who) : hidden(who.distance, position, look, st.destination));
  aimState.target = unseen ? null : who;
}

/** nobody reads the aim any more: whoever was looked at last is so no longer */
export function dropAim(): void {
  aimState.target = null;
  aimState.screen.vis = false;
}

/** Pin the nameplate over the target's head. Projected EVERY frame, not on the 10 Hz aim throttle, so the plate
 *  tracks the figure smoothly while you turn rather than swimming after them. */
export function pinNameplate(camera: THREE.Camera, gl: THREE.WebGLRenderer): void {
  const aimed = aimState.target;
  if (aimed) {
    plateV.set(aimed.x, aimed.height + 0.45, aimed.z).project(camera);
    const el = gl.domElement;
    aimState.screen.x = (plateV.x * 0.5 + 0.5) * el.clientWidth;
    aimState.screen.y = (-plateV.y * 0.5 + 0.5) * el.clientHeight;
    aimState.screen.vis = plateV.z < 1;
  } else {
    aimState.screen.vis = false;
  }
}
