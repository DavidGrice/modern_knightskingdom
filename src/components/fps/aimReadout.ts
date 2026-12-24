// CLN-26 · what the crosshair is on, and its nameplate: whoever is here for the player to look at, the look resolved
// against them ten times a second, and the target's head projected to the screen every frame. Both write
// game/targeting.ts's aimState, which the HUD reads.
import * as THREE from 'three';
import type { GameState } from '@/game/store/gameStore';
import { foesIn, KIND_LABEL, MOUNT_SEAT_Y } from '@/game/combat';
import { courtHere, isNpcPresent } from '@/game/data/npcs';
import { livesIn } from '@/game/data/villagers';
import { defenderState } from '@/game/defenders';
import { worldEnv } from '@/game/env';
import { groundYIn } from '@/game/ground';
import { standingY } from '@/game/hitbox';
import { aimAt, aimState, type Aimable } from '@/game/targeting';
import { villagerAt } from '@/game/villagerMobs';

/** scratch for projecting the aim target's head to screen space */
const plateV = new THREE.Vector3();
/** scratch for the aim ray's direction — like plateV, never kept past the statement that reads it */
const look = new THREE.Vector3();

/** seconds between two looks: the ray is cheap, but the readout is drawn no oftener than this */
const LOOK_EVERY = 0.1;

/** Everybody the player can look at where he is: the foes of this world, who of the court is out, and those of his own
 *  people who live here, each where they stand. */
export function peopleHere(st: Pick<GameState, 'destination' | 'completedQuests' | 'campaign' | 'villagers' | 'bestiary'>): Aimable[] {
  const world = st.destination;
  const people: Aimable[] = [];
  for (const e of foesIn(world)) {
    if (e.mob.state === 'dying') continue;
    const { x, z, yaw } = e.mob;
    const feet = standingY(e.mob);
    people.push({
      key: `enemy:${e.id}`, kind: e.kind, name: KIND_LABEL[e.kind], standing: 'hostile',
      hp: Math.max(0, e.hp), maxHp: e.maxHp, known: st.bestiary.includes(e.kind),
      // a rider's boxes are measured from his saddle
      x, z, feet, boxes: { id: String(e.id), yaw, y: feet + (e.kind === 'mountedRaider' ? MOUNT_SEAT_Y : 0) },
    });
  }
  for (const n of courtHere(st)) {
    if (!isNpcPresent(n, st.completedQuests, worldEnv.time)) continue;
    people.push({ key: `npc:${n.id}`, kind: 'npc', name: n.name, standing: 'friendly', x: n.x, z: n.z, feet: groundYIn(world, n.x, n.z) });
  }
  for (const v of st.villagers) {
    const at = livesIn(v) === world ? villagerAt(v) : null;
    if (!at) continue;
    const guard = v.job === 'defender' ? defenderState[v.id] : null;
    people.push({
      key: `villager:${v.id}`, kind: 'villager', name: v.name, standing: 'friendly',
      x: at.x, z: at.z, feet: guard?.elevated ? guard.postY : groundYIn(world, at.x, at.z),
    });
  }
  return people;
}

/** what the crosshair is on — one answer feeding the readout, the crosshair's colour and the collection-book scan, so all
 *  three always agree */
export function readAim(st: GameState, camera: THREE.Camera, aimTimer: { current: number }, frozen: boolean, dt: number): void {
  aimTimer.current -= dt;
  if (aimTimer.current > 0) return;
  aimTimer.current = LOOK_EVERY;
  aimState.target = frozen ? null : aimAt(camera.position, camera.getWorldDirection(look), peopleHere(st));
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
