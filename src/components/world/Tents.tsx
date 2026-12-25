'use client';
// Tents, an outlaw band's and a besieger's. The original has none, so they are made here: a ridge of canvas over two poles.
import { useMemo } from 'react';
import * as THREE from 'three';
import { MADE } from '@/game/data/dressing';

const [WIDTH, HEIGHT, LENGTH] = MADE.tent;
/** the poles stand out of the canvas by a hand */
const POLE = HEIGHT + 0.25;

/** a ridge tent, long along its own z and open at its +z end */
export function Tent({ color = '#b9a47c' }: { color?: string }) {
  const canvas = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-WIDTH / 2, 0);
    shape.lineTo(WIDTH / 2, 0);
    shape.lineTo(0, HEIGHT);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: LENGTH, bevelEnabled: false }).translate(0, 0, -LENGTH / 2);
  }, []);
  return (
    <group>
      <mesh geometry={canvas} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* the dark of the open flap */}
      <mesh position={[0, HEIGHT * 0.3, LENGTH / 2 + 0.01]}>
        <planeGeometry args={[WIDTH * 0.35, HEIGHT * 0.6]} />
        <meshStandardMaterial color="#2b2118" roughness={1} />
      </mesh>
      {[-1, 1].map((end) => (
        <mesh key={end} position={[0, POLE / 2, end * (LENGTH / 2 - 0.05)]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, POLE, 6]} />
          <meshStandardMaterial color="#5d3d20" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

/** ground that something burnt on */
export function ScorchedGround({ radius }: { radius: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.03} receiveShadow>
      <circleGeometry args={[radius, 18]} />
      <meshStandardMaterial color="#17120e" roughness={1} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/** what is left of a tent burnt: its poles and ridge, blackened, over scorched ground */
export function CharredTent() {
  return (
    <group>
      <ScorchedGround radius={LENGTH * 0.62} />
      {[-1, 1].map((end) => (
        <mesh key={end} position={[end * 0.12, POLE / 2, end * (LENGTH / 2 - 0.05)]} rotation-z={end * 0.12} castShadow>
          <cylinderGeometry args={[0.05, 0.06, POLE, 6]} />
          <meshStandardMaterial color="#1d1611" roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, HEIGHT * 0.94, 0]} rotation-x={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.04, 0.04, LENGTH * 0.9, 6]} />
        <meshStandardMaterial color="#1d1611" roughness={1} />
      </mesh>
    </group>
  );
}
