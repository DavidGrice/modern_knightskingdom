'use client';
// First person: the player's own two arms, those of their figure, with whatever they have in hand in the ring of its
// fingers. Where they are in the view, and how they move, is in handsInView.ts.
import { useMemo, useRef } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { bowDrawn, combatState } from '@/game/combat';
import { gameClock, MAX_STEP_S } from '@/game/clock';
import { playerState } from '@/game/playerState';
import { ridingState, seesFromWithin } from '@/game/riding';
import { meshesOf } from '@/lib/meshesOf';
import { useRig } from '../character/useRig';
import { InLeftHand, InRightHand } from '../character/gear/held';
import { useCover } from '../world/silhouettes';
import type { MeshProps } from '../character/gear/Moulded';
import { HandsInView } from './handsInView';
import { usePlayerHolds } from './usePlayerHolds';

/** Nothing goes into a wall that the player stands at: what is in their hands is drawn over all there is in the world. The
 *  nearest tenth of the depth buffer is kept for it (as Quake kept its nearest third), and in that lies only what is within
 *  0.11 m of the eyes. */
const IN_HAND: MeshProps = {
  castShadow: false,
  onBeforeRender: (gl) => gl.getContext().depthRange(0, 0.1),
  onAfterRender: (gl) => gl.getContext().depthRange(0, 1),
};

/** the view the hands are laid out for: so many degrees high, and at least so wide for its height */
const FOV = 55, ASPECT = 1.6;
const tan = (degrees: number) => Math.tan(THREE.MathUtils.degToRad(degrees / 2));
/** How much they are spread in another one, to look the same in it. (They are as large when the player takes aim, and with a
 *  wide field of view in the options, as ever; in a narrow window they come closer together.) */
const spread = ({ fov, aspect }: THREE.PerspectiveCamera): number => (tan(fov) / tan(FOV)) * Math.min(1, aspect / ASPECT);

/** a figure looks to +z, a camera to -z */
const TURNED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

export default function Viewmodel() {
  const rig = useRig(useGameStore((s) => s.character));
  const holds = usePlayerHolds();
  const eyes = useRef<THREE.Group>(null);
  useCover(eyes);
  const hands = useMemo(() => {
    if (!rig) return null;
    for (const mesh of [...meshesOf(rig.joints.rightarm), ...meshesOf(rig.joints.leftarm)]) Object.assign(mesh, IN_HAND);
    return new HandsInView(rig);
  }, [rig]);

  useFrame(({ camera }, dt) => {
    if (!hands || !eyes.current) return;
    const { cameraMode, photoMode, paused } = useGameStore.getState();
    // (from the saddle one always sees with one's own eyes: cameraRig.ts)
    eyes.current.visible = !photoMode && (cameraMode === 'fps' || seesFromWithin());
    eyes.current.position.copy(camera.position);
    eyes.current.quaternion.copy(camera.quaternion).multiply(TURNED);
    const wide = spread(camera as THREE.PerspectiveCamera);
    eyes.current.scale.set(wide, wide, 1);
    hands.update(paused ? 0 : Math.min(dt, MAX_STEP_S), holds, {
      speed: playerState.grounded ? playerState.speed : 0,
      struck: (gameClock.now() - combatState.attackAt) / 1000,
      works: playerState.acting,
      blocks: combatState.blocking,
      aims: combatState.aiming,
      rides: ridingState.active,
      drawn: bowDrawn(),
    });
  });

  if (!rig) return null;
  return (
    <group ref={eyes}>
      <primitive object={rig.joints.rightarm} />
      <primitive object={rig.joints.leftarm} />
      {createPortal(<InRightHand {...holds} mesh={IN_HAND} />, rig.grips.right)}
      {createPortal(<InLeftHand {...holds} shield={holds.shield ? 'lion' : null} drawn={bowDrawn} mesh={IN_HAND} />, rig.grips.left)}
    </group>
  );
}
