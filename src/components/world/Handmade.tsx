'use client';
// Pieces of the catalogue that the game makes itself, of boxes and rods, for the original has no model of them. (Before one
// stands there is only the room to be seen that it takes: Piece.tsx.)
import { Suspense, type ReactElement } from 'react';
import { STALL_GOODS } from '@/game/data/dressing';
import { GROW_TIME, useGameStore } from '@/game/store/gameStore';
import Crackle from './Crackle';
import Dressing from './Dressing';
import LabFlame from './LabFlame';

/** a campfire: a ring of stones and crossed logs, burning (`lit`) — G-15b · an outlaw band's too (HideoutCamp.tsx) */
export function Campfire({ lit = true }: { lit?: boolean }) {
  return (
    <group>
      {/* stone ring */}
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55]} castShadow>
            <dodecahedronGeometry args={[0.16, 0]} />
            <meshStandardMaterial color="#8b8b90" roughness={1} flatShading />
          </mesh>
        );
      })}
      {/* crossed logs */}
      <mesh position={[0, 0.16, 0]} rotation={[0, 0.6, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.8, 6]} />
        <meshStandardMaterial color="#5d3d20" roughness={1} />
      </mesh>
      <mesh position={[0, 0.16, 0]} rotation={[0, -0.9, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.8, 6]} />
        <meshStandardMaterial color="#5d3d20" roughness={1} />
      </mesh>
      {lit && (
        <>
          {/* the original's own fire, of 32 pictures */}
          <Suspense fallback={null}>
            <LabFlame height={0.7} position={[0, 0.24, 0]} intensity={9} distance={9} />
          </Suspense>
          <Crackle near={3} />
        </>
      )}
    </group>
  );
}

export function Forge() {
  return (
    <group>
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.6, 1.2, 2.2]} />
        <meshStandardMaterial color="#75757c" roughness={0.95} />
      </mesh>
      <mesh position={[-0.8, 1.6, -0.5]} castShadow>
        <boxGeometry args={[0.7, 1.4, 0.7]} />
        <meshStandardMaterial color="#5d5d64" roughness={0.95} />
      </mesh>
      {/* hearth: the coal bed still glows, but the fire in it is the real
          flame element (J50) rather than a lit box */}
      <mesh position={[0.5, 0.75, 0.85]}>
        <boxGeometry args={[1.0, 0.5, 0.35]} />
        <meshBasicMaterial color="#ff6a1e" />
      </mesh>
      <Suspense fallback={null}>
        <LabFlame height={0.45} position={[0.5, 0.95, 0.85]} intensity={7} distance={7} />
      </Suspense>
      <Crackle near={4} />
      {/* anvil */}
      <mesh position={[1.6, 0.35, -0.3]} castShadow>
        <boxGeometry args={[0.7, 0.3, 0.35]} />
        <meshStandardMaterial color="#3a3a40" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[1.6, 0.12, -0.3]} castShadow>
        <boxGeometry args={[0.4, 0.24, 0.4]} />
        <meshStandardMaterial color="#5d3d20" roughness={1} />
      </mesh>
    </group>
  );
}

export function FarmPlot({ id }: { id: string }) {
  const growth = useGameStore((s) => s.plots[id]);
  // undefined = untilled soil · >0 growing · 0 ready
  const planted = growth !== undefined;
  const progress = planted ? 1 - Math.min(1, Math.max(0, growth / GROW_TIME)) : 0;
  const stalks: ReactElement[] = [];
  if (planted) {
    const h = 0.12 + progress * 0.55;
    const ripe = growth === 0;
    for (let ix = 0; ix < 3; ix++) {
      for (let iz = 0; iz < 3; iz++) {
        stalks.push(
          <mesh key={`${ix}-${iz}`} position={[(ix - 1) * 0.55, 0.22 + h / 2, (iz - 1) * 0.55]} castShadow>
            <cylinderGeometry args={[0.035, 0.05, h, 5]} />
            <meshStandardMaterial color={ripe ? '#d8b23c' : '#5d9a3f'} roughness={0.9} />
          </mesh>,
        );
      }
    }
  }
  return (
    <group>
      <mesh position-y={0.11} receiveShadow castShadow>
        <boxGeometry args={[1.9, 0.22, 1.9]} />
        <meshStandardMaterial color="#5d4426" roughness={1} />
      </mesh>
      {stalks}
    </group>
  );
}

export function Bed() {
  return (
    <group>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.4, 0.44, 3.1]} />
        <meshStandardMaterial color="#6b4526" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.5, 0.15]} castShadow>
        <boxGeometry args={[1.25, 0.22, 2.6]} />
        <meshStandardMaterial color="#b03a2e" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.56, -1.05]} castShadow>
        <boxGeometry args={[1.0, 0.18, 0.55]} />
        <meshStandardMaterial color="#e8e2d2" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.62, -1.5]} castShadow>
        <boxGeometry args={[1.4, 0.9, 0.12]} />
        <meshStandardMaterial color="#57371f" roughness={0.9} />
      </mesh>
    </group>
  );
}

/** Its frame and its awning are made here; its wares are the original's. */
export function MarketStall() {
  return (
    <group>
      {/* counter */}
      <mesh position={[0, 0.45, 0.6]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 0.9, 0.5]} />
        <meshStandardMaterial color="#6b4a2a" roughness={0.9} />
      </mesh>
      {/* corner posts */}
      {[[-1.1, -0.7], [1.1, -0.7], [-1.1, 0.7], [1.1, 0.7]].map(([px, pz], i) => (
        <mesh key={i} position={[px, 1.1, pz]} castShadow>
          <cylinderGeometry args={[0.06, 0.07, 2.2, 6]} />
          <meshStandardMaterial color="#5d3d20" roughness={1} />
        </mesh>
      ))}
      {/* peaked canvas awning */}
      <mesh position={[0, 2.15, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[1.7, 0.7, 4]} />
        <meshStandardMaterial color="#a4392f" roughness={0.85} />
      </mesh>
      <Dressing of={STALL_GOODS} />
    </group>
  );
}
