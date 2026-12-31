'use client';
// The raiders' own battering ram: rolled every frame (game/raiderRam.ts says
// where to), and ramming whatever its head comes up against by the same
// ramCheck that the player's pushed cart uses.
//
// Rendered through RiggedProp rather than PropModel so its WHEELS TURN: the
// rig lab charted `wheel_0`/`wheel_1` on oc4806, and RiggedProp rotates any
// wheel role by distance travelled (not by a spin rate picked by eye), which
// is what makes it read as rolling instead of skating. It is the original's
// axe cart, whose axes are at its own +x.
//
// It can be broken before it arrives — combat/structures.ts's hitRaiderProp
// takes melee swings and bolts (game/raiderProps.ts's damageRaiderProp), and
// a wrecked ram tips over onto its axes and lies there a while instead of
// vanishing on the frame its HP hit zero.
import { Suspense, useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { ramCheck } from '@/game/siege';
import { raidersRam, raiderRamState, rollRaiderRam } from '@/game/raiderRam';
import { settleWreck } from '@/game/raiderProps';
import RiggedProp from '../world/RiggedProp';
import { homeGroundY } from '@/game/ground';
import { wrapAngle } from '@/lib/math';
import { UNIT } from '@/lib/scale';
import { useWorldFrame } from '../world/useWorldFrame';

/** the id it rams by (siege.ts's ramCheck, which remembers where each ram's head was) */
const RAM_ID = 'raider_ram';
/** the turn that has the axes look the way of a yaw of 0 (north), and how fast it comes round at a corner (radians/s) */
const AXES_AHEAD = Math.PI / 2;
const COMES_ROUND = 1.2;
/** its axle, from the middle of the ground it covers, and how far it tips about that until its axes touch the ground */
const AXLE = [-27.6 * UNIT, 16.2 * UNIT, 0] as const;
const ON_ITS_AXES = 0.37;

export default function RaiderRam() {
  const group = useRef<THREE.Group>(null);
  const tipped = useRef<THREE.Group>(null);
  const yaw = useRef(0);
  const rolling = useRef(false);

  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    // tipped on its axle, settling — then gone
    const fall = raiderRamState.active && raiderRamState.wrecked ? settleWreck(raiderRamState, dt) : 0;
    g.visible = raiderRamState.active;
    if (!g.visible) {
      rolling.current = false;
      return;
    }
    if (!raiderRamState.wrecked) {
      rollRaiderRam(useGameStore.getState(), dt);
      // (it comes round to what it is run into while it stands before that, too)
      const turn = wrapAngle(raiderRamState.yaw - yaw.current), most = rolling.current ? COMES_ROUND * dt : Infinity;
      yaw.current += Math.min(most, Math.max(-most, turn));
      rolling.current = true;
      ramCheck(RAM_ID, raidersRam());
    }
    const { x, z } = raiderRamState;
    g.position.set(x, homeGroundY(x, z), z);
    g.rotation.y = yaw.current + AXES_AHEAD;
    tipped.current!.rotation.z = -ON_ITS_AXES * (fall ?? 1);
  });

  return (
    <group ref={group} visible={false}>
      <group ref={tipped} position={AXLE}>
        <group position={[-AXLE[0], -AXLE[1], 0]}>
          <Suspense fallback={null}>
            <RiggedProp assetId="oc4806" rolled={() => raiderRamState.travel} />
          </Suspense>
        </group>
      </group>
    </group>
  );
}
