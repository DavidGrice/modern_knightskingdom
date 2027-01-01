// CLN-26 · how the player moves, frame by frame, moved from PlayerController.tsx as it was: the relocations first
// (knocked out and carried back to camp; a teleport asked for), then one of three ways to move — photo mode's free
// flight (no collision, no gravity, along the view), with an engine the player crews (the look aims it, the
// attack button fires it), or a step on foot or on horseback (steering, the dodge-roll, speed and stamina, the arena's
// chip damage, collisions, a cart being pushed or towed, the floor, the jump and the fall, footsteps).
import * as THREE from 'three';
import type { useGameStore } from '@/game/store/gameStore';
import { touchStride } from '@/game/touchInput';
import { EYE_HEIGHT } from '@/game/data/world';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { halvesOf, turnToLook } from '@/game/data/fronts';
import { audio } from '@/lib/audio';
import { TAIL } from '@/lib/horses';
import { UNDER_THE_SEAT } from '@/lib/rig/stances';
import { playerState, type Stood } from '@/game/playerState';
import { combatState, damagePlayer, isOnTheWay, tryDodge, DODGE_SPEED } from '@/game/combat';
import { arenaState, ARENA_ENV_BY_ID } from '@/game/arena';
import { eyeHeight, ridingState, dismountHorse } from '@/game/riding';
import { fireEngine, ramCheck } from '@/game/siege';
import { buildingsIn } from '@/game/byWorld';
import { bring, crewSpot, engineAt, spotAhead } from '@/game/engines';
import { goByFloorOf, groundYIn } from '@/game/ground';
import { undersideOver } from '@/game/solidGeometry';
import { solidsHere } from '@/game/solids';
import { isBuilt } from '@/game/types';
import { cartState, cartLivePos } from '@/game/carts';
import { statsAccum } from '@/game/statsAccum';
import { onRoad, ROAD_SPEED_MULT } from '@/game/data/road';
import { crewState, leaveEngine } from '@/game/crew';
import { CROWN, frameOf } from './body';
import { destinationFloorAt, floorUnder } from './floor';
import { collide } from './collide';
import { fall, floorCarry, newFloorTrack, type FloorTrack } from './vertical';
import { roadFar, ROAD_HALF } from '../realm/country';
import { inRealm } from '../realm/plan';
import { trailFar } from '../realm/trails';
import { gameClock } from '../clock';
import { STEEPEST, STEP } from '../valley';

// scratch for the movement maths (moved with it from PlayerController.tsx, where these first replaced per-frame
// allocations — the GC-pressure fix requested 2026-07-31): never kept past the statement that reads it — safe while there
// is one player, PlayerController's own singleton precondition
const _camDirV = new THREE.Vector3();
const _rightV = new THREE.Vector3();
const _moveV = new THREE.Vector3();
const _dirV = new THREE.Vector3();
const _upV = new THREE.Vector3(0, 1, 0);

/** knocked out -> carried back to camp (set by the combat system); a relocation asked for (keep enter/exit, etc.).
 *  Whether either put the player anywhere. */
export function relocate(pos: { current: THREE.Vector3 }, yaw: { current: number }): boolean {
  const moved = isOnTheWay();
  // knocked out -> carried back to camp (set by the combat system)
  if (combatState.teleportTo) {
    pos.current.set(combatState.teleportTo[0], EYE_HEIGHT, combatState.teleportTo[1]);
    combatState.teleportTo = null;
    if (ridingState.active) dismountHorse(pos.current.x, pos.current.z, yaw.current);
  }

  // relocate the player on request (keep enter/exit, etc.)
  if (playerState.pendingTeleport) {
    const tp = playerState.pendingTeleport;
    pos.current.set(tp.x, EYE_HEIGHT, tp.z);
    if (tp.yaw !== undefined) yaw.current = tp.yaw;
    playerState.pendingTeleport = null;
  }
  return moved;
}

/** G-14b · the player before King Leo for a ceremony, on the ground there once its bake is mounted. A relocation puts him
 *  at a level ground's eye height and leaves the next step to find the floor; the ceremony holds him still, so there was
 *  no step, and he was knighted under the hill, the King 15 m over his head (ROADMAP.md, "the knighting was held under
 *  the hill"). F-20 · and the ground under him with it (playerState.groundY): the walk that publishes it is held still
 *  too, and the home ground it last published, 15 m below, had him on a battlement all through the ceremony. */
export function standBeforeKing(
  st: ReturnType<typeof useGameStore.getState>, pos: { current: THREE.Vector3 }, grounded: { current: boolean }, vel: { current: THREE.Vector3 },
): void {
  const floor = destinationFloorAt(st, pos.current.x, pos.current.z);
  if (floor === undefined) return;
  pos.current.y = floor + EYE_HEIGHT;
  playerState.groundY = floor;
  grounded.current = true;
  vel.current.set(0, 0, 0);
}

/** the player is not walking now, on foot or horseback (a panel or the build view is open, the photo camera flies, an
 *  engine is crewed): his horse's hoofbeats stop with him */
export function standStill(): void {
  audio.setLoop('canter', 0);
}

/** the player back where they stood, still */
function standAgain(from: Stood, pos: { current: THREE.Vector3 }, grounded: { current: boolean }, vel: { current: THREE.Vector3 }): void {
  pos.current.set(from.x, from.y, from.z);
  grounded.current = from.grounded;
  vel.current.set(0, 0, 0);
}

/** Wave 69 (G-02) · Photo Mode put back: its flight moves the player's own position, with no collision, and leaving
 *  him where the camera stopped walked him through any wall — over a keep's, into a shut building, out of a raid
 *  (ROADMAP.md, "Photo Mode's free-fly leaves the player where the camera stopped"). On its first frame, where he stands
 *  and whether he is on the ground (playerState.photoFrom); on the first frame after it, put back there, still. A
 *  relocation while it is on (`moved`: knocked out and carried to camp) is where he is now, and is kept. */
export function photoReturn(photo: boolean, moved: boolean, pos: { current: THREE.Vector3 }, grounded: { current: boolean }, vel: { current: THREE.Vector3 }): void {
  if (moved) playerState.photoFrom = null;
  const from = playerState.photoFrom;
  if (photo) {
    if (!from) playerState.photoFrom = { x: pos.current.x, y: pos.current.y, z: pos.current.z, grounded: grounded.current };
  } else if (from) {
    standAgain(from, pos, grounded, vel);
    playerState.photoFrom = null;
  }
}

/** The player down from the engine they have left (or that has fallen under them), on the first frame after: back where
 *  they stood when they took it up, for its crew may be up on a castle's wall, or in a seat among its bows. Not if they
 *  have been put elsewhere (`moved`: knocked out, or called to a ceremony). */
export function stepDown(moved: boolean, pos: { current: THREE.Vector3 }, grounded: { current: boolean }, vel: { current: THREE.Vector3 }): void {
  const { engineId, from } = crewState;
  if (!from || (engineId && !moved)) return;
  if (!moved) standAgain(from, pos, grounded, vel);
  crewState.from = null;
}

/** Wave 69 · walk's FloorTrack (vertical.ts) begun afresh when walk did not run the frame before — Photo Mode's
 *  flight, crewing an engine — where it still held the floor from before, which the first step from wherever the player
 *  is now could read as a slope carried on (the eye easing down from a short flight). Notes in `walked` whether walk
 *  runs this frame. */
export function keepFloorTrack(walking: boolean, walked: { current: boolean }, floorTrack: { current: FloorTrack }): void {
  if (walking && !walked.current) floorTrack.current = newFloorTrack();
  walked.current = walking;
}

/** photo mode: free flight along the view — no collision, no gravity */
export function flyPhoto(camera: THREE.Camera, pos: { current: THREE.Vector3 }, kb: Record<string, string>, keys: { current: Record<string, boolean> }, isDown: (code: string) => boolean, dt: number): void {
  // Wave 40 (A6) · a dodge queued while free-flying (photo mode has no
  // combat) would otherwise sit stale and fire as a surprise roll the
  // moment the player exits it — discarded here instead, since only
  // the on-foot branch below ever consumes the flag.
  combatState.dodgeQueued = false;
  // free-fly: no collision, no gravity, moves along the view
  // direction (including vertically) rather than the ground plane
  const flySpeed = isDown(kb.sprint) ? 16 : 8;
  camera.getWorldDirection(_camDirV);
  _rightV.crossVectors(_camDirV, _upV).normalize();
  _moveV.set(0, 0, 0);
  if (isDown(kb.moveForward)) _moveV.add(_camDirV);
  if (isDown(kb.moveBack)) _moveV.sub(_camDirV);
  if (isDown(kb.moveRight)) _moveV.add(_rightV);
  if (isDown(kb.moveLeft)) _moveV.sub(_rightV);
  if (isDown(kb.jump)) _moveV.y += 1;
  if (keys.current['ControlLeft']) _moveV.y -= 1;
  if (_moveV.lengthSq() > 0) pos.current.addScaledVector(_moveV.normalize(), flySpeed * dt);
}

/** how fast the player turns the engine they crew (radians a second), and how often they loose it at the most (seconds) */
const CREW_TURNS = 4, CREW_LOOSES = 1.2;
/** the eyes of somebody who sits, over the seat */
const SEATED_EYES = EYE_HEIGHT - UNDER_THE_SEAT;

/** Crewing an engine: the player is where its crew is as it turns, on the ground beside it, on its wall or in its seat; it
 *  is brought round to what they look at, and the attack button looses it once it points there. E steps down. */
export function crewEngine(st: ReturnType<typeof useGameStore.getState>, pos: { current: THREE.Vector3 }, yaw: { current: number }, grounded: { current: boolean }, vel: { current: THREE.Vector3 }, crewCooldown: { current: number }, dt: number): void {
  const b = buildingsIn(st.buildings, st.destination).find(({ id }) => id === crewState.engineId);
  if (!b || !isBuilt(b)) { // (gone, or in ruins)
    leaveEngine();
    return;
  }
  const engine = engineAt(b), aim = spotAhead(engine, yaw.current, crewSpot(engine)!), there = bring(engine, aim, CREW_TURNS, dt);
  const { x, y, z, seated } = crewSpot(engine)!;
  pos.current.set(x, y + (seated ? SEATED_EYES : EYE_HEIGHT), z);
  playerState.groundY = groundYIn(b.world, x, z);
  grounded.current = true;
  vel.current.y = 0;
  combatState.sprinting = false;
  combatState.galloping = false;
  crewCooldown.current -= dt;
  // (while it is reloading it looses nothing, and the click waits: siege.ts)
  if (combatState.lmbDown && there && crewCooldown.current <= 0 && fireEngine(b, true, aim)) crewCooldown.current = CREW_LOOSES;
}

/** how far the near end of a cart is from whoever has it along (metres): at arm's length before them, or behind them on
 *  its shafts, and behind their horse */
const PUSHED = 0.6, DRAWN = 0.8, DRAWN_BY_A_HORSE = TAIL + 0.4;
/** ...and how far to their left the near side is of one that is pushed at its corner */
const AT_CORNER = 0.4;
/** ramCheck's reach is told from so far behind the tip of a ram's head (metres) */
const HEAD = 1.2;

/** The cart the player pushes goes ahead of them (at their left hand, one they could not look over:
 *  Buildable.pushable.atCorner), and the one they draw behind them, each with its front the way they look, and on the
 *  floor where it is by then (`p`: their eyes, `eyeOff` over their feet): up onto Challenge III's raised platform, say.
 *  Only a ram (Buildable.pushable.rams) batters what it is run into. Walk's, each frame, once the player has moved; it
 *  is put down where it is let go (settleCart). */
export function carryCarts(st: ReturnType<typeof useGameStore.getState>, p: { x: number; y: number; z: number }, yaw: number, riding: boolean, eyeOff: number): void {
  const ahead = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, feet = p.y - eyeOff;
  const carry = (id: string, way: 1 | -1, off: number) => {
    const b = st.buildings.find((other) => other.id === id);
    if (!b) return;
    const push = way === 1 ? BUILDABLE_BY_ID[b.type]?.pushable : undefined, { along, across } = halvesOf(b.type);
    const scale = b.scale ?? 1, half = along * scale, away = way * (off + half), left = push?.atCorner ? across * scale + AT_CORNER : 0;
    const x = p.x + ahead.x * away + ahead.z * left, z = p.z + ahead.z * away - ahead.x * left;
    const floor = floorUnder(st, x, z, feet, riding).y;
    // (what rises higher over that way than anybody could walk is a wall: nor does the cart get up on that)
    cartLivePos[id] = { x, y: floor <= feet + STEP + Math.hypot(away, left) * STEEPEST ? floor : feet, z, turn: turnToLook(b.type, yaw) };
    if (push?.rams) ramCheck(id, x + ahead.x * (half - HEAD), z + ahead.z * (half - HEAD));
  };
  if (cartState.pushingId) carry(cartState.pushingId, 1, PUSHED);
  if (cartState.hitchedId) carry(cartState.hitchedId, -1, riding ? DRAWN_BY_A_HORSE : DRAWN);
}

/** the side of a wall that they brush against is not over their head (metres) */
const BRUSH = 0.02;

/** the steepest slope that is walked at full pace (rise over run): none of the homestead's hills is steeper */
const EASY = 0.5;
/** ...and how much each metre more to the metre holds them up */
const TOIL = 1.2;
/** What is left of their pace, on foot or in the saddle, up or down a slope so steep: a mountain is climbed, not run up. */
export const paceOn = (slope: number): number => 1 / (1 + TOIL * Math.max(0, Math.abs(slope) - EASY));
/** how fast they come to it, so that no edge between two slopes is a jolt (of the difference, a second) */
const FALLS_IN = 8;

/** the least that a stick makes them walk, once it is off its middle (of their pace) */
const SLOWEST = 0.3;

/** a step on foot or on horseback: where the controls point, a dodge-roll, how fast (sprint and gallop spending
 *  stamina; the road; the arena's own multipliers and chip damage), the stride clamped by every collision, a cart being
 *  pushed or towed, then the floor under it, the jump and the fall, and the footsteps or hoofbeats */
export function walk(st: ReturnType<typeof useGameStore.getState>, kb: Record<string, string>, isDown: (code: string) => boolean, pos: { current: THREE.Vector3 }, yaw: { current: number }, vel: { current: THREE.Vector3 }, grounded: { current: boolean }, wasOnOpenGround: { current: boolean }, floorTrack: { current: FloorTrack }, arenaDamageTimer: { current: number }, stepTimer: { current: number }, dt: number): void {
  _dirV.set(
    (isDown(kb.moveRight) ? 1 : 0) - (isDown(kb.moveLeft) ? 1 : 0),
    0,
    (isDown(kb.moveBack) ? 1 : 0) - (isDown(kb.moveForward) ? 1 : 0),
  );
  // (a stick under a thumb goes any way, and as fast as it is pushed)
  const stride = touchStride();
  if (stride) _dirV.set(stride.x, 0, stride.y);
  const isMoving = _dirV.lengthSq() > 0, share = stride ? Math.min(1, Math.max(SLOWEST, _dirV.length())) : 1;
  if (isMoving) {
    _dirV.normalize().applyAxisAngle(_upV, yaw.current);
  }
  // Wave 40 (A6) · dodge-roll: consume a queued press from
  // CombatController's input dispatch (keydown/touch/gamepad edge).
  // Mounted/crewing has no roll — crewing is already a different branch
  // of PlayerController's photo/crew/on-foot if/else (crewEngine runs
  // instead of walk), so only riding needs an explicit check here. No
  // direction held = a back-step, so the button always does SOMETHING.
  if (combatState.dodgeQueued) {
    combatState.dodgeQueued = false;
    if (!ridingState.active && !crewState.engineId) {
      const backX = Math.sin(yaw.current), backZ = Math.cos(yaw.current);
      tryDodge(isMoving ? _dirV.x : backX, isMoving ? _dirV.z : backZ);
    }
  }
  // active burst: overrides steering AND speed below, but still feeds
  // the SAME collision-clamped nx/nz code every ordinary step already
  // resolves through — a bigger step, not a teleport through a wall.
  const dodging = gameClock.now() < combatState.dodgeUntil;
  if (dodging) _dirV.set(combatState.dodgeDir.x, 0, combatState.dodgeDir.z);
  // movement (mounted: faster, with a stamina-limited gallop; on foot:
  // sprinting spends stamina too, the same way a sword swing does,
  // rather than being a free speed boost)
  // requested 2026-08-03: the active arena environment's own
  // playerSpeedMult/playerStaminaDrainMult/ambientDamagePerSec
  // (game/arena.ts) — null outside the arena, so every multiplier below
  // defaults to 1 (no behavior change anywhere else in the game)
  const arenaEnv = st.destination === 'arena' && arenaState.env ? ARENA_ENV_BY_ID[arenaState.env] : null;
  const riding = ridingState.active;
  const sprintKey = isDown(kb.sprint);
  const galloping = riding && sprintKey && combatState.stamina > 5;
  combatState.galloping = galloping;
  if (galloping) combatState.stamina = Math.max(0, combatState.stamina - 11 * dt * (arenaEnv?.playerStaminaDrainMult ?? 1));
  const running = !riding && sprintKey && isMoving && combatState.stamina > 5;
  combatState.sprinting = running;
  if (running) combatState.stamina = Math.max(0, combatState.stamina - 8 * dt * (arenaEnv?.playerStaminaDrainMult ?? 1));
  const sprint = riding ? galloping : running;
  // Requested 2026-07-30, "part of our advanced building mechanics":
  // on the homestead's own road (road.ts) and on those that go on from it
  // through the open country (realm/), and only out in the open, not inside
  // a building's interior pocket.
  const onRoadNow = !st.interior && inRealm(st.destination) && ((!st.destination && onRoad(pos.current.x, pos.current.z)) || Math.min(roadFar(pos.current.x, pos.current.z), trailFar(pos.current.x, pos.current.z)) < ROAD_HALF);
  const track = floorTrack.current;
  track.pace += (paceOn(track.slope) - track.pace) * Math.min(1, dt * FALLS_IN);
  // Wave 40 (A6) · a dodge burst is a flat speed override — no road/arena
  // multiplier stacking on top of it, same as it ignores sprint/gallop.
  const speed = dodging ? DODGE_SPEED
    : (riding ? (galloping ? 11 : 6) * st.gifts.rideTimes : sprint ? 7 : 4) * (onRoadNow ? ROAD_SPEED_MULT : 1) * (arenaEnv?.playerSpeedMult ?? 1) * track.pace * (sprint ? 1 : share);
  if (arenaEnv && arenaEnv.ambientDamagePerSec > 0) {
    arenaDamageTimer.current -= dt;
    if (arenaDamageTimer.current <= 0) {
      arenaDamageTimer.current = 1;
      damagePlayer(arenaEnv.ambientDamagePerSec);
    }
  } else {
    arenaDamageTimer.current = 1;
  }
  const p = pos.current;
  let nx = p.x + _dirV.x * speed * dt;
  let nz = p.z + _dirV.z * speed * dt;

  const eyeOff = eyeHeight(), feet = p.y - eyeOff;
  goByFloorOf(p.x, feet, p.z);
  ({ nx, nz } = collide(st, riding, { x: p.x, y: feet, z: p.z }, nx, nz));
  // (the way they have really made: none against a wall, and none for being pushed out of one)
  if (isMoving) statsAccum.distanceMeters += Math.min(speed * dt, Math.hypot(nx - p.x, nz - p.z));
  p.x = nx;
  p.z = nz;

  carryCarts(st, p, yaw.current, riding, eyeOff);

  // gravity / jump, standing on whatever is underfoot
  const { y: floorY, ground } = floorUnder(st, p.x, p.z, feet, riding);
  // F-20 · the bare ground under them, whatever piece or wall-walk they stand on
  playerState.groundY = ground;
  const groundEye = floorY + eyeOff;
  // Wave 65.2 · the floor's own rise since last frame when it is one surface carried on (a slope), else null —
  // the eye rides it (vertical.ts's fall)
  const floorRise = floorCarry(track, p.x, p.z, floorY);
  // Wave 12 · is the thing holding us up the GROUND, or something standing
  // on it? Only the ledge test below cares. Two frames of it, because the
  // answer alone is not enough: see where it is read. Wave 65.2 · a
  // destination's ground is a landscape with all that stands in it, so there it has to carry on as a slope too.
  const onOpenGround = floorY <= ground + 1e-6 && (!st.destination || floorRise !== null);
  const slopeUnderfoot = onOpenGround && wasOnOpenGround.current;
  wasOnOpenGround.current = onOpenGround;
  if (grounded.current && isDown(kb.jump) && !riding) {
    vel.current.y = 5;
    grounded.current = false;
  }
  fall(p, vel, grounded, dt, groundEye, slopeUnderfoot, floorRise ?? 0);
  // a jump ends at whatever is over their head
  const { r, step } = frameOf(riding), highest = undersideOver(solidsHere(st), p.x, p.z, r - BRUSH, feet + step) - CROWN;
  if (p.y > highest) {
    p.y = Math.max(highest, groundEye);
    vel.current.y = Math.min(vel.current.y, 0);
  }

  // footsteps / hoofbeats
  if (riding) {
    audio.setLoop('canter', _dirV.lengthSq() > 0 ? (galloping ? 0.5 : 0.22) : 0);
  } else {
    audio.setLoop('canter', 0);
    if (_dirV.lengthSq() > 0 && grounded.current) {
      stepTimer.current -= dt;
      if (stepTimer.current <= 0) {
        audio.play('step', 0.25);
        stepTimer.current = sprint ? 0.32 : 0.46;
      }
    }
  }
}
