'use client';
// The shots in the air and the shafts that have stuck, each drawn where combat/projectiles.ts has flown it: a crossbow's
// bolt and a longbow's arrow, wood and steel, and a caster's spell, a small light of its own.
import { useRef } from 'react';
import * as THREE from 'three';
import { useBoltStore, stepBolt, type Bolt } from '@/game/combat';
import { LIGHTS } from '@/game/data/lights';
import Shine from '../world/Shine';
import { useWorldFrame } from '../world/useWorldFrame';

/** a shaft is modelled standing on end, its tip up */
const UP = new THREE.Vector3(0, 1, 0);
/** how far its tip is ahead of its middle, which is the spot that is flown, and how much of it goes into whatever it
 *  sticks in (metres) */
const TIP: Record<Bolt['kind'], number> = { arrow: 0.355, bolt: 0.27, spell: 0 };
const DEEP = 0.12;

const way = new THREE.Vector3();

function BoltMesh({ bolt }: { bolt: Bolt }) {
  const group = useRef<THREE.Group>(null);
  const remove = useBoltStore((s) => s.remove);
  const { kind } = bolt;
  const arrow = kind === 'arrow';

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
      ) : (
        <>
          <mesh>
            <cylinderGeometry args={[arrow ? 0.014 : 0.02, arrow ? 0.014 : 0.02, arrow ? 0.6 : 0.42, 5]} />
            <meshStandardMaterial color="#6b4a2a" roughness={0.8} />
          </mesh>
          <mesh position-y={arrow ? 0.32 : 0.22}>
            <coneGeometry args={[arrow ? 0.022 : 0.035, arrow ? 0.07 : 0.1, 5]} />
            <meshStandardMaterial color="#9a9aa0" metalness={0.5} roughness={0.4} />
          </mesh>
          {arrow && [0, 1, 2].map((i) => (
            <mesh key={i} position-y={-0.24} rotation-y={(i / 3) * Math.PI * 2}>
              <boxGeometry args={[0.002, 0.09, 0.05]} />
              <meshStandardMaterial color="#e8d9b0" roughness={0.9} />
            </mesh>
          ))}
        </>
      )}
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
