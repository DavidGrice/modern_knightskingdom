// How a siege engine looks at work: its model's moving parts (lib/engineParts.ts) put as the engine's rules have them now
// (game/engines.ts), and what it throws, lying in the air as it was let go.
import * as THREE from 'three';
import { groupOf, type InFile } from '@/lib/engineParts';
import { engineOf } from '@/game/data/engines';
import { turnToLook } from '@/game/data/fronts';
import { loaded, swungBy, type EngineAtWork, type Shot } from '@/game/engines';

const axis = (axle: InFile): THREE.Vector3 => new THREE.Vector3().fromArray(axle).normalize();

/** the moving parts of one engine that is drawn: of each of its throwers, in their order */
export type Moves = readonly { turns?: THREE.Object3D; arm?: THREE.Object3D; axle?: THREE.Vector3; load: THREE.Object3D }[];

/** ...of a copy of the model of `type` (PropModel.tsx's useNormalizedProp) */
export const movesOf = (type: string, model: THREE.Object3D): Moves => (
  engineOf(type)!.throwers.map(({ parts: { turns, arm, load } }) => ({
    turns: turns && groupOf(model, turns), arm: arm && groupOf(model, arm), axle: arm && axis(arm.axle!), load: groupOf(model, load)!,
  }))
);

/** Puts them as `e` has them now, or as they are at rest if nobody works it. How far it is turned as a whole from how it
 *  stands is what comes back, for whoever has placed it. */
export function poseEngine(type: string, moves: Moves, e: EngineAtWork | undefined): number {
  engineOf(type)!.throwers.forEach(({ rest }, i) => {
    const { turns, arm, axle, load } = moves[i];
    if (turns) turns.rotation.y = e ? rest - e.ways[i] : 0; // (in the file, which is upside down, it is the other way about)
    if (arm) arm.quaternion.setFromAxisAngle(axle!, e ? swungBy(e, i) : 0);
    load.visible = !e || loaded(e, i);
  });
  return e ? e.yaw - e.stands : 0;
}

/** what an engine of `type` throws, by itself: a copy of the load that lies on its `nth` thrower, as large as it is on an
 *  engine `scale` times its size. `model` is the engine's own */
export function loadOf({ type, nth, scale }: Pick<Shot['load'], 'type' | 'nth' | 'scale'>, model: THREE.Object3D): THREE.Object3D {
  const { throwers, unit } = engineOf(type)!, thing = groupOf(model, throwers[nth].parts.load)!.clone(true);
  thing.position.set(0, 0, 0);
  thing.visible = true;
  thing.scale.setScalar(unit * scale);
  return thing;
}

const UPSIDE_DOWN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
const UP = new THREE.Vector3(0, 1, 0);
const _turn = new THREE.Quaternion(), _ahead = new THREE.Vector3(), _way = new THREE.Vector3();

/** Lays it as it is after `flown` seconds in the air: a stone goes on turning over as the arm turned it, and a bolt has its
 *  nose where it is going. */
export function layInFlight(thing: THREE.Object3D, { load: { type, nth, scale, look, swing }, vel }: Pick<Shot, 'load' | 'vel'>, flown: number): void {
  const { rest, arm, parts } = engineOf(type)!.throwers[nth];
  // as it lay on the engine: that stands upright, and looked along `look`
  const lay = thing.quaternion.setFromAxisAngle(UP, turnToLook(type, look) - rest).multiply(UPSIDE_DOWN);
  if (arm) {
    const pace = Math.hypot(vel.x, vel.z) / (arm.length * scale); // (over the ground: that stays the same as it flies)
    lay.multiply(_turn.setFromAxisAngle(axis(parts.arm!.axle!), swing + pace * flown));
  } else {
    _ahead.set(-Math.sin(look), 0, -Math.cos(look));
    lay.premultiply(_turn.setFromUnitVectors(_ahead, _way.set(vel.x, vel.y, vel.z).normalize()));
  }
}
