'use client';
// Crossbow bolt + longbow arrow flight and rendering (oriented darts).
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useBoltStore, stepBolt, useEnemyStore, MOUNT_SEAT_Y, type Bolt } from '@/game/combat';
import { useGameStore } from '@/game/store/gameStore';
import { standingY } from '@/game/hitbox';

// module-level scratch: a stuck bolt recomputes its transform every frame,
// and this file can have many in flight at once
const UP = new THREE.Vector3(0, 1, 0);
const tmpDir = new THREE.Vector3();

function BoltMesh({ bolt }: { bolt: Bolt }) {
  const group = useRef<THREE.Group>(null);
  const remove = useBoltStore((s) => s.remove);
  const arrow = bolt.kind === 'arrow';
  const spell = bolt.kind === 'spell';

  useFrame((_, rawDt) => {
    if (useGameStore.getState().paused) return;
    const dt = Math.min(rawDt, 0.05);
    if (stepBolt(bolt, dt)) {
      remove(bolt.id);
      return;
    }
    const g = group.current;
    if (!g) return;
    if (bolt.stuck) {
      // Lodged: rebuild the world transform from the mob's live position and
      // facing each frame, so the shaft travels with the body instead of
      // hanging in the air where the hit happened. Local -> world is the
      // inverse of the hit test's world -> local (yaw 0 faces -Z).
      const owner = useEnemyStore.getState().enemies.find((e) => e.id === bolt.stuck!.mobId);
      if (!owner) return;
      const { local, dir } = bolt.stuck;
      const c = Math.cos(owner.mob.yaw);
      const sn = Math.sin(owner.mob.yaw);
      // G-15b · `local` is from the feet his boxes were hit at (projectiles.ts's stepBolt: where his figure stands, in
      // the saddle for a rider) — so the shaft rides him there, not 13-16 m under a destination's ground
      const feet = standingY(owner.mob) + (owner.kind === 'mountedRaider' ? MOUNT_SEAT_Y : 0);
      g.position.set(
        owner.mob.x + local.x * c - local.z * sn,
        feet + local.y,
        owner.mob.z + local.x * sn + local.z * c,
      );
      // the shaft keeps its flight direction, turned with the body
      tmpDir.set(dir.x * c - dir.z * sn, dir.y, dir.x * sn + dir.z * c).normalize();
      g.quaternion.setFromUnitVectors(UP, tmpDir);
      return;
    }
    g.position.set(bolt.pos.x, bolt.pos.y, bolt.pos.z);
    const dir = new THREE.Vector3(bolt.vel.x, bolt.vel.y, bolt.vel.z).normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  });

  return (
    <group ref={group} position={[bolt.pos.x, bolt.pos.y, bolt.pos.z]}>
      {spell ? (
        // Wave 37 (A3 remainder) · the caster's own spell bolt — a small
        // emissive orb + point light instead of a wood-and-steel shaft, the
        // "re-skin the Bolt system" approach combat.ts's fireSpellBolt
        // itself explains: same store, same physics, a different look.
        <>
          <pointLight color="#a855f7" intensity={2} distance={4.5} decay={2} />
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
