'use client';
// The game's own fires: on its torches, in its campfires and hearths, and on whatever is set alight. A flame is the
// original's (lib/flames.ts), standing by itself, and there may be a light to it.
import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { FlameMaterial, setTurning } from '@/lib/flames';
import { memoLast } from '@/lib/memoLast';

const STRIP = '/assets/textures/fx/spr010_1024x64.png';

/** A flame one metre tall and half as wide, as its drawings are: its foot at 0, and showing the first of the 32. (A
 *  little less than all of its width, so that the next one does not show along its edge.) */
const FLAME = new THREE.PlaneGeometry(0.5, 1).translate(0, 0.5, 0).toNonIndexed();
{
  const { uv } = FLAME.attributes;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (0.5 + (uv.getX(i) - 0.5) * 0.935) / 32);
  setTurning(FLAME, 0, uv.count);
}

/** what all of them are made of */
const fire = memoLast((strip: THREE.Texture) => {
  strip.colorSpace = THREE.SRGBColorSpace;
  strip.needsUpdate = true;
  return new FlameMaterial(strip);
});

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
  const strip = useTexture(STRIP);
  return (
    <group position={position}>
      <mesh geometry={FLAME} material={fire(strip)} scale={height} />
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
