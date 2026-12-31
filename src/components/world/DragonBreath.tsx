'use client';
// The jet of fire out of a dragon's mouth (game/dragonBreath.ts): the original's flames, one after the other on their way down,
// and two lights, one at the mouth and one in the thick of the fire.
import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { LIGHTS } from '@/game/data/lights';
import { aimedAt, breathGlow, BREATH_SECONDS, thickOf, TONGUES, tongueAt, type Breath } from '@/game/dragonBreath';
import { calm } from '@/lib/calm';
import { fireOf, useFire } from './LabFlame';
import Shine from './Shine';
import { useWorldFrame } from './useWorldFrame';

/** a tongue of it: three flames side by side, each at a drawing of its own */
const TONGUE = fireOf([{ at: [0, 0, 0], tall: 1 }, { at: [0.2, -0.15, 0.12], tall: 0.8 }, { at: [-0.18, -0.25, -0.12], tall: 0.7 }]);
/** how tall a tongue is as it leaves the mouth, and by how much it has grown where it strikes (metres) */
const LEAVES = 0.6, GROWS = 2.2;

const UP = new THREE.Vector3(0, 1, 0);
const from = new THREE.Vector3(), to = new THREE.Vector3(), way = new THREE.Vector3(), one = new THREE.Object3D();

/** `breath`: the one that is blown now, or null; this counts its time, and takes it away when it is over. `mouth` is where it comes
 *  from, and has been moved to where it is in this frame. */
export default function DragonBreath({ breath, mouth }: { breath: RefObject<Breath | null>; mouth: THREE.Object3D }) {
  const jet = useRef<THREE.InstancedMesh>(null), atMouth = useRef<THREE.Group>(null), inTheThick = useRef<THREE.Group>(null), fire = useFire('carried');
  const glow = () => (breath.current ? breathGlow(breath.current) * (calm() ? 0.5 : 1) : 0);
  useWorldFrame((_, dt) => {
    const batch = jet.current, now = breath.current;
    if (!batch || !atMouth.current || !inTheThick.current) return;
    if (now && (now.t += dt) >= BREATH_SECONDS) breath.current = null;
    batch.count = 0;
    batch.visible = !!breath.current;
    if (!breath.current) return;
    mouth.updateWorldMatrix(true, false);
    from.setFromMatrixPosition(mouth.matrixWorld);
    aimedAt(breath.current, breath.current.t, to);
    // its flames lick the way they go
    one.quaternion.setFromUnitVectors(UP, way.subVectors(to, from).normalize());
    for (let i = 0; i < TONGUES; i++) {
      const along = tongueAt(breath.current, i, from, one.position);
      if (along === null) continue;
      one.scale.setScalar((LEAVES + GROWS * along) * Math.min(1, (1 - along) / 0.15));
      one.updateMatrix();
      batch.setMatrixAt(batch.count++, one.matrix);
    }
    batch.instanceMatrix.needsUpdate = true;
    atMouth.current.position.copy(from).addScaledVector(way, 1.2);
    inTheThick.current.position.lerpVectors(from, to, thickOf(breath.current));
  });
  return (
    <>
      <instancedMesh ref={jet} name="dragon's breath" args={[TONGUE, fire, TONGUES]} visible={false} frustumCulled={false} raycast={() => null} />
      <group ref={atMouth}><Shine light={LIGHTS.dragonMouth} share={glow} /></group>
      <group ref={inTheThick}><Shine light={LIGHTS.dragonBreath} share={glow} /></group>
    </>
  );
}
