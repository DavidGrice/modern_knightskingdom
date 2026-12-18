'use client';
// G-15b · an outlaw band's camp at its hideout (data/hideouts.ts): its fire and its tents, its rack of weapons and its
// stores, at the band's spot on the level ground measured there, turned as its stronghold is to face the way a
// traveller comes (game/strongholds.ts). Mounted only while the player is at that destination, as Cedric's
// camp is (CedricCamp.tsx), in absolute coordinates beside DestinationScope's group. A band scattered — or burnt out
// (G-16a) — leaves only the cold ring of its fire; once it is walled in (3 and up), the camp stands in its stronghold's
// bailey (SiteAssembly.tsx draws the walls). Its sentries and crossbowmen are enemies (directors/campGuards.ts).
//
// No tent was ever made in the extraction, so the tents are drawn from primitives, as the market stall's awning and
// the campfire are (Buildings.tsx): a ridge of canvas over two poles.
import { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { HIDEOUT_AT, hideoutSpot } from '@/game/data/hideouts';
import { hideoutOf } from '@/game/hideouts';
import { strongholdRot } from '@/game/strongholds';
import { Campfire } from './Buildings';
import PropModel from './PropModel';

const SCEN = '/assets/props/scenery';

/** a ridge tent `length` long along its own z, open at its +z end: canvas over two poles */
function Tent({ width = 2.6, height = 1.9, length = 3.2, color = '#b9a47c' }: { width?: number; height?: number; length?: number; color?: string }) {
  const canvas = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
    g.translate(0, 0, -length / 2);
    return g;
  }, [width, height, length]);
  return (
    <group>
      <mesh geometry={canvas} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* the dark of the open flap */}
      <mesh position={[0, height * 0.3, length / 2 + 0.01]}>
        <planeGeometry args={[width * 0.35, height * 0.6]} />
        <meshStandardMaterial color="#2b2118" roughness={1} />
      </mesh>
      {[-1, 1].map((end) => (
        <mesh key={end} position={[0, (height + 0.25) / 2, end * (length / 2 - 0.05)]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, height + 0.25, 6]} />
          <meshStandardMaterial color="#5d3d20" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

/** where the camp's tents stand, about its fire (the plan's +z faces the gate): each turned to face the fire */
const FIRE: [number, number] = [0, 2];
const TENTS: { at: [number, number]; color: string }[] = [
  { at: [-6.5, -3.5], color: '#b9a47c' },
  { at: [0, -6.5], color: '#9c8a68' },
  { at: [6.5, -3.5], color: '#a8956f' },
];
const facingFire = ([x, z]: [number, number]) => Math.atan2(FIRE[0] - x, FIRE[1] - z);

export default function HideoutCamp() {
  const destination = useGameStore((s) => s.destination);
  const hideouts = useGameStore((s) => s.hideouts);
  const site = destination ? HIDEOUT_AT[destination] : undefined;
  if (!site) return null;
  const strength = hideoutOf(hideouts, site.destination)?.strength ?? 0;
  const at = hideoutSpot(site);
  return (
    <group position={[at.x, site.groundY, at.z]} rotation-y={strongholdRot(site)}>
      <group position={[FIRE[0], 0, FIRE[1]]}>
        <Campfire lit={strength > 0} />
      </group>
      {strength > 0 && (
        <>
          {TENTS.map(({ at: p, color }) => (
            <group key={`${p[0]},${p[1]}`} position={[p[0], 0, p[1]]} rotation-y={facingFire(p)}>
              <Tent color={color} />
            </group>
          ))}
          <Suspense fallback={null}>
            {/* the Armory Stand (oc6032b4): its shields and weapons on a dark stand — the Weapons Rack (oc6094-1), a
                white tower with a blue spire, read as a toy castle among the tents */}
            <PropModel url="/assets/props/buildings/oc6032b4.glb" height={2.2} position={[-4.2, 0, 3.2]} yaw={Math.PI / 2} />
            <PropModel url={`${SCEN}/l473800.glb`} height={0.6} position={[4.4, 0, -0.6]} yaw={0.4} />
            <PropModel url={`${SCEN}/l301500.glb`} height={0.7} position={[5.3, 0, 0.5]} yaw={1.2} />
            <PropModel url={`${SCEN}/l248900.glb`} height={0.6} position={[-2.8, 0, -1.6]} />
            <PropModel url={`${SCEN}/l248900.glb`} height={0.6} position={[-2.1, 0, -2.3]} yaw={0.8} />
          </Suspense>
        </>
      )}
    </group>
  );
}
