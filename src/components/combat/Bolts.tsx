'use client';
// The shots in the air and the shafts that have stuck, each drawn where combat/projectiles.ts has flown it: a crossbow's
// bolt and a longbow's arrow, wood and steel, and a caster's spell, a small light of its own.
import { useRef } from 'react';
import * as THREE from 'three';
import { useBoltStore, stepBolt, type Bolt } from '@/game/combat';
import { UNIT } from '@/lib/scale';
import Moulded from '../character/gear/Moulded';
import { LIGHTS } from '@/game/data/lights';
import Shine from '../world/Shine';
import { useWorldFrame } from '../world/useWorldFrame';

/** a shaft is drawn standing on end, its tip up */
export const UP = new THREE.Vector3(0, 1, 0);
/** how far its tip is ahead of its middle, which is the spot that is flown, and how much of it goes into whatever it
 *  sticks in (metres) */
const TIP: Record<Bolt['kind'], number> = { arrow: 12 * UNIT, bolt: 8 * UNIT, spell: 0 };
/** how the original's are laid for that: an arrow lies along x, 4 of its units over the hand with the bow, a bolt along z,
 *  8.3 over that with the crossbow */
const LIES = {
  arrow: { position: [4 * UNIT, 0, 0], rotation: [0, 0, Math.PI / 2] }, bolt: { position: [0, 0, 8.3 * UNIT], rotation: [-Math.PI / 2, 0, 0] },
} as const;
const DEEP = 0.12;

/** a bolt or an arrow, as the crossbow and the bow have it, its middle here and its tip up */
export const Shaft = ({ kind }: { kind: 'bolt' | 'arrow' }) => <group {...LIES[kind]}><Moulded mould={kind} /></group>;

const way = new THREE.Vector3();

function BoltMesh({ bolt }: { bolt: Bolt }) {
  const group = useRef<THREE.Group>(null);
  const remove = useBoltStore((s) => s.remove);
  const { kind } = bolt;

  useWorldFrame((_, dt) => {
    if (stepBolt(bolt, dt)) {
      remove(bolt.id);
      return;
    }
    const g = group.current;
    if (!g) return;
    if (bolt.stuck) {
      // with the piece of him it is in, wherever that has gone since
      const { joint, at, way: pointing } = bolt.stuck;
      joint.updateWorldMatrix(true, false);
      g.position.copy(at).applyMatrix4(joint.matrixWorld);
      way.copy(pointing).transformDirection(joint.matrixWorld);
    } else {
      g.position.copy(bolt.pos);
      way.copy(bolt.vel).normalize();
    }
    if (bolt.stuckAt !== undefined) g.position.addScaledVector(way, DEEP - TIP[kind]);
    g.quaternion.setFromUnitVectors(UP, way);
  });

  return (
    <group ref={group}>
      {kind === 'spell' ? (
        <>
          <Shine light={LIGHTS.spell} />
          <mesh>
            <sphereGeometry args={[0.09, 10, 10]} />
            <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={2.4} />
          </mesh>
        </>
      ) : <Shaft kind={kind} />}
    </group>
  );
}

export default function Bolts() {
  const bolts = useBoltStore((s) => s.bolts);
  return (
    <>
      {bolts.map((b) => <BoltMesh key={b.id} bolt={b} />)}
    </>
  );
}
