'use client';
// A small view of its own on something of the game, in the light of the style it is seen in: a face, a weapon. What is shown over
// the world is no part of the world's scene, so each of these is a canvas of its own, and one that draws only when whatever is in
// it asks for the next picture (`invalidate`).
import type { ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { useSkin } from '@/skins/Dressed';

/** the longest step that anything in it takes from one picture to the next (seconds): the one before may have been drawn long
 *  ago */
export const STEP = 1 / 30;

/** An event manager that listens to nothing: nobody points at a thing in such a view, and the usual one, put off by a view that
 *  goes again at once, looked for a parent that was there no longer. */
const NO_EVENTS = () => ({ enabled: false, priority: 0, connected: false, handlers: {}, connect: () => {}, disconnect: () => {} } as never);

/** `camera`: its field of view, how near and how far it sees (degrees; metres). Where it stands is for what is in it to say. */
export default function View({ camera, children }: { camera: { fov: number; near: number; far: number }; children: ReactNode }) {
  const { light } = useSkin();
  return (
    <Canvas flat dpr={[1, 2]} frameloop="demand" resize={{ debounce: 0 }} camera={camera} events={NO_EVENTS} aria-hidden="true">
      <hemisphereLight args={[light.above, light.below, 2]} />
      <directionalLight color={light.front} intensity={2.6} position={[-1, 5, 8]} />
      <directionalLight color={light.left} intensity={2.2} position={[-7, 3, -4]} />
      <directionalLight color={light.right} intensity={2.2} position={[7, 3, -4]} />
      {children}
    </Canvas>
  );
}
