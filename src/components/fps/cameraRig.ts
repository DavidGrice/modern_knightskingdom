// CLN-26 · the camera: its field of view (eased toward the settings' value — squeezed while aiming a readied crossbow
// or longbow, widened a little in a dodge) and where it stands each frame (at the eyes, or orbiting behind in third person —
// never while mounted), moved from PlayerController.tsx as they were.
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { useAppStore } from '@/game/store/appStore';
import type { useGameStore } from '@/game/store/gameStore';
import { combatState } from '@/game/combat';
import { seesFromWithin } from '@/game/riding';
import { groundOnTheWay, homeGroundY, isBeneath } from '@/game/ground';
import { destinationFloorAt } from '@/game/playerPhysics/floor';
import { gameClock } from '@/game/clock';
import { crewState } from '@/game/crew';
import { solidsHere } from '@/game/solids';
import { firstMet } from '@/game/solidGeometry';
import { INTERIORS, pocketFor, WALLS_OUT } from '@/game/data/interiors';

// scratch for the chase camera's maths (moved with it from PlayerController.tsx: never kept past the statement that
// reads it — safe while there is one player, PlayerController's own singleton precondition)
const _eyeV = new THREE.Vector3();
const _camLookDirV = new THREE.Vector3();
const _camPosV = new THREE.Vector3();
const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _lookAtV = new THREE.Vector3();
const _wayV = new THREE.Vector3();
const _rightV = new THREE.Vector3();

/** how far round the player the chase camera stands during a ceremony (radians): to the King's right, his sword's side —
 *  from his left, the player stood before the hand he draws it with */
const CEREMONY_ASIDE = -0.55;

/** fov: settings value, squeezed while aiming a ranged weapon (combatState.aiming) — the component's own frame
 *  subscription, called where it stood */
export function useFovEase(camera: THREE.Camera, settings: ReturnType<typeof useAppStore.getState>['settings']): void {
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    // Wave 40 (A6) · a small FOV punch while a dodge burst is active, reusing
    // this exact smoother rather than a new one — the same "reuse the FOV
    // ease" precedent this ternary already set for aiming.
    const dodgingNow = gameClock.now() < combatState.dodgeUntil;
    const target = combatState.aiming ? settings.fov * 0.62 : dodgingNow ? settings.fov * 1.07 : settings.fov;
    if (Math.abs(cam.fov - target) > 0.1) {
      cam.fov += (target - cam.fov) * Math.min(1, dt * 10);
      cam.updateProjectionMatrix();
    }
  });
}

/** The chase camera stays this far off what is behind the player (metres), to every side: the edge of its picture would cut
 *  into a wall. */
const OFF = 0.25;
/** the middle of the way it goes by, and its edges: a bare line would slip past the side of a door */
const CORNERS = [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]] as const;
/** how fast it goes back to where it belongs once nothing is in its way: the whole way in this long (seconds) */
const BACK_IN = 0.5;
/** how much of its way back from the player it has */
let share = 1;

/** Within this of the camera (metres) the player's own figure is not drawn: it would be looked at from inside. */
export const TOO_NEAR = 1;

/** How much of the way from the player's eyes to where the chase camera belongs is free, 0 to 1: up to the first solid
 *  thing, in a room up to its walls, and on the stairs of a mine up to the next step. What they stand in already is not in the way: the engine whose crew they are, or the
 *  ladder they climb. */
function clearWay(st: ReturnType<typeof useGameStore.getState>, { x, y, z }: THREE.Vector3, to: THREE.Vector3): number {
  if (crewState.engineId) return 1;
  const solids = solidsHere(st), long = Math.hypot(to.x - x, to.y - y, to.z - z);
  // (looked for a little farther than it is to go, as it stays off what is there)
  _wayV.set(to.x - x, to.y - y, to.z - z).multiplyScalar(1 + OFF / long);
  _rightV.set(_wayV.z, 0, -_wayV.x).normalize();
  let met = 1;
  for (const [aside, up] of CORNERS) {
    const from = [x + _rightV.x * aside * OFF, y + up * OFF, z + _rightV.z * aside * OFF] as const;
    const at = firstMet(solids, ...from, _wayV.x, _wayV.y, _wayV.z);
    if (at > 0 && at < met) met = at;
    // (down in a mine the stairs behind them are ground, and no body is: brickwork/rock.ts)
    const step = isBeneath() ? groundOnTheWay(st.destination, ...from, from[0] + _wayV.x, from[1] + _wayV.y, from[2] + _wayV.z) : null;
    if (step && step < met) met = step;
  }
  const building = st.interior && st.buildings.find((b) => b.id === st.interior), room = building && INTERIORS[building.type];
  if (room) {
    const middle = pocketFor(building.type, building.id);
    const upTo = (at: number, way: number, wall: number) => (way ? (wall - at * Math.sign(way)) / Math.abs(way) : Infinity);
    met = Math.min(met, upTo(x - middle.x, _wayV.x, room.halfX + WALLS_OUT), upTo(z - middle.z, _wayV.z, room.halfZ + WALLS_OUT));
    if (_wayV.y > 0) met = Math.min(met, upTo(y, _wayV.y, room.height));
  }
  return Math.max(0, (met * (long + OFF) - OFF) / long);
}

/** camera: first person at the eyes, third person orbiting behind. Mounted always forces first person regardless
 *  of the general on-foot preference — MountedHorse.tsx stands the horse under the camera so that a first-person view
 *  looks out over its mane; a third-person chase cam here would just show the rider from behind, defeating that entirely. */
export function placeCamera(st: ReturnType<typeof useGameStore.getState>, camera: THREE.Camera, pos: { current: THREE.Vector3 }, yaw: { current: number }, pitch: { current: number }, dt: number): void {
  if (st.cameraMode === 'third' && !seesFromWithin()) {
    _eyeV.set(pos.current.x, pos.current.y - 0.2, pos.current.z);
    // G-14b · a ceremony is seen from one side: from right behind, the player stood between the camera and the King
    _camEuler.set(pitch.current, yaw.current + (st.ceremony ? CEREMONY_ASIDE : 0), 0, 'YXZ');
    _camLookDirV.set(0, 0, -1).applyEuler(_camEuler);
    _camPosV.copy(_eyeV).addScaledVector(_camLookDirV, -4.6);
    _camPosV.y += 0.9;
    // Wave 12 · the chase camera's own "don't sink into the floor" clamp was
    // a bare 0.35 — a flat-world assumption, and a visible one the moment
    // there is a hill: looking down the slope swings the camera behind and
    // BELOW the player, and 0.35 above sea level is several metres inside the
    // North Downs. Clamped against the ground under the CAMERA rather than
    // under the player, which is where it is actually trying not to be. (The
    // ground of the world he is in: at a destination it was sea level still.)
    const { x, z } = _camPosV;
    const camFloor = (destinationFloorAt(st, x, z) ?? homeGroundY(x, z)) + 0.35;
    if (_camPosV.y < camFloor) _camPosV.y = camFloor;
    const clear = clearWay(st, _eyeV, _camPosV);
    share = Math.min(clear, share + dt / BACK_IN);
    camera.position.lerpVectors(_eyeV, _camPosV, share);
    _lookAtV.copy(_eyeV).addScaledVector(_camLookDirV, 2.5);
    camera.lookAt(_lookAtV);
  } else {
    camera.position.copy(pos.current);
  }
}
