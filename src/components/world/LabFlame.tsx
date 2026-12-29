'use client';
// The game's own fires: on its torches, in its campfires and hearths, and on whatever is set alight. A flame is the
// original's (lib/flames.ts), standing by itself, and there may be a light to it.
import { useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { FlameMaterial, setTurning } from '@/lib/flames';
import { memoLast } from '@/lib/memo';

const STRIP = '/assets/textures/fx/spr010_1024x64.png';

/** where the foot of a flame is, and how tall it is (metres) */
export interface Lick { at: [x: number, y: number, z: number]; tall: number }

/** A fire of so many flames, each half as wide as it is tall, as its drawings are, and showing the first of the 32. (A
 *  little less than all of its width, so that the next one does not show along its edge.) */
export const fireOf = (licks: readonly Lick[]): THREE.BufferGeometry => mergeGeometries(licks.map(({ at, tall }, i) => {
  const flame = new THREE.PlaneGeometry(tall / 2, tall).translate(at[0], at[1] + tall / 2, at[2]).toNonIndexed(), { uv } = flame.attributes;
  for (let k = 0; k < uv.count; k++) uv.setX(k, (0.5 + (uv.getX(k) - 0.5) * 0.935) / 32);
  setTurning(flame, 0, uv.count, i);
  return flame;
}));
const FLAME = fireOf([{ at: [0, 0, 0], tall: 1 }]);

/** what all of them are made of (`carried`: those that go from place to place) */
const fires = memoLast((strip: THREE.Texture) => {
  strip.colorSpace = THREE.SRGBColorSpace;
  strip.needsUpdate = true;
  return { still: new FlameMaterial(strip), carried: new FlameMaterial(strip, 1, true) };
});
export const useFire = (how: 'still' | 'carried' = 'still'): FlameMaterial => fires(useTexture(STRIP))[how];

export default function LabFlame({
  height = 0.55,
  position = [0, 0, 0],
  light = true,
  intensity = 8,
  distance = 10,
}: {
  /** metres from the base of the flame to its tip */
  height?: number;
  position?: [number, number, number];
  light?: boolean;
  intensity?: number;
  distance?: number;
}) {
  const fire = useFire();
  return (
    <group position={position}>
      <mesh geometry={FLAME} material={fire} scale={height} />
      {light && <Glow height={height} intensity={intensity} distance={distance} />}
    </group>
  );
}

/** the light of a flame, which wavers with it */
function Glow({ height, intensity, distance }: { height: number; intensity: number; distance: number }) {
  const lamp = useRef<THREE.PointLight>(null);
  const t = useRef(Math.random() * 10); // desync a row of torches
  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.05);
    if (lamp.current) lamp.current.intensity = intensity * (0.86 + Math.sin(t.current * 9) * 0.1 + Math.sin(t.current * 5.1) * 0.06);
  });
  return <pointLight ref={lamp} position={[0, height * 0.9, 0]} color="#ff9a3c" intensity={intensity} distance={distance} decay={2} />;
}
