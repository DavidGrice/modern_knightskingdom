'use client';
// Worn armor: a helmet and the three tiers of a chestplate, on a figure's head and body bones.
import { useLayoutEffect } from 'react';
import { createPortal } from '@react-three/fiber';
import { Mesh } from 'three';
import type { ChestplateTier } from '@/game/types';
import { materialsOf } from '@/lib/meshesOf';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { pictureOn } from '@/lib/modelPictures';
import { useMould } from './Moulded';

/** What somebody wears of it, each piece where it belongs on them. */
export function Armour({ rig, helmet, plate }: { rig: RiggedMinifig; helmet: boolean; plate: ChestplateTier | null }) {
  return (
    <>
      {helmet && createPortal(<Helmet rig={rig} />, rig.joints.head)}
      {plate && createPortal(<Chestplate tier={plate} />, rig.joints.body)}
    </>
  );
}

/** The helmet of the original's knights, its visor up, over the hood of mail that they have under it: worn in place of
 *  whatever the figure has on its head, and out of it looks the figure's own face. */
function Helmet({ rig: { joints: { head } } }: { rig: RiggedMinifig }) {
  const helmet = useMould({ mould: 'helmet' }), hood = useMould({ mould: 'hood' });
  useLayoutEffect(() => {
    if (!helmet || !hood) return;
    // (what a figure is made of are meshes, and this hangs beside them in a group)
    const own = head.children.filter((part) => part instanceof Mesh);
    const face = own.flatMap(materialsOf).find(pictureOn);
    if (face) hood.material = materialsOf(hood).map((material) => (pictureOn(material) ? face : material));
    for (const part of own) part.visible = false;
    return () => { for (const part of own) part.visible = true; };
  }, [helmet, hood, head]);
  return helmet && hood && (
    <group>
      <primitive object={helmet} />
      <primitive object={hood} />
    </group>
  );
}

/** The original has no chestplate (its knights' are printed on them, and a print cannot be changed without its wearer), so
 *  these are built here: one shape in three tiers (data/armor.ts), told apart by what is raised on it, which is what reads
 *  at the size of a brick figure. */
const PLATE_LOOK: Record<ChestplateTier, { color: string; metalness: number; roughness: number }> = {
  iron: { color: '#9aa0aa', metalness: 0.65, roughness: 0.3 },
  forged: { color: '#7c828c', metalness: 0.82, roughness: 0.18 },
  crested: { color: '#b9c0cc', metalness: 0.88, roughness: 0.13 },
};

const GOLD = '#c8a43c';

function Chestplate({ tier = 'iron' }: { tier?: ChestplateTier }) {
  const look = PLATE_LOOK[tier];
  return (
    // before the chest, between the arms, a little into it so that nothing shows behind
    <group position={[0, 0.25, 0.205]} scale={[1.27, 1.27, 1]}>
      <mesh castShadow>
        <boxGeometry args={[0.42, 0.34, 0.16]} />
        <meshStandardMaterial color={look.color} metalness={look.metalness} roughness={look.roughness} />
      </mesh>

      {/* iron — the single boss it always had */}
      {tier === 'iron' && (
        <mesh position={[0, 0.08, 0.09]} castShadow>
          <boxGeometry args={[0.08, 0.08, 0.02]} />
          <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.3} />
        </mesh>
      )}

      {/* forged — a banded plate: one riveted band across the chest and a dark
          chevron beneath it, so it reads as re-worked rather than re-coloured */}
      {tier === 'forged' && (
        <>
          <mesh position={[0, 0.1, 0.085]} castShadow>
            <boxGeometry args={[0.4, 0.06, 0.025]} />
            <meshStandardMaterial color="#4a4f57" metalness={0.7} roughness={0.35} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.15, 0.1, 0.1]} castShadow>
              <boxGeometry args={[0.035, 0.035, 0.02]} />
              <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.3} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.09, -0.03, 0.085]} rotation={[0, 0, s * 0.7]} castShadow>
              <boxGeometry args={[0.055, 0.19, 0.022]} />
              <meshStandardMaterial color="#4a4f57" metalness={0.7} roughness={0.35} />
            </mesh>
          ))}
        </>
      )}

      {/* castle-crested — gold trim, gold shoulder caps, and the castle itself
          raised on a dark field: a wall of three merlons over a gate */}
      {tier === 'crested' && (
        <>
          <mesh position={[0, -0.15, 0.02]} castShadow>
            <boxGeometry args={[0.44, 0.05, 0.175]} />
            <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.25} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.21, 0.14, 0]} castShadow>
              <boxGeometry args={[0.06, 0.09, 0.19]} />
              <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.25} />
            </mesh>
          ))}
          {/* the crest field */}
          <mesh position={[0, 0.03, 0.085]} castShadow>
            <boxGeometry args={[0.2, 0.22, 0.02]} />
            <meshStandardMaterial color="#3a3f52" metalness={0.3} roughness={0.6} />
          </mesh>
          {/* castle wall + three merlons along its top */}
          <mesh position={[0, 0.0, 0.1]} castShadow>
            <boxGeometry args={[0.15, 0.08, 0.02]} />
            <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.25} />
          </mesh>
          {[-1, 0, 1].map((s) => (
            <mesh key={s} position={[s * 0.055, 0.07, 0.1]} castShadow>
              <boxGeometry args={[0.04, 0.055, 0.02]} />
              <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.25} />
            </mesh>
          ))}
          {/* the gate under the wall */}
          <mesh position={[0, -0.055, 0.1]} castShadow>
            <boxGeometry args={[0.05, 0.06, 0.02]} />
            <meshStandardMaterial color="#3a3f52" metalness={0.3} roughness={0.6} />
          </mesh>
        </>
      )}
    </group>
  );
}
