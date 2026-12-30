'use client';
// Something that shines: put one where the light comes from, in the group of what it belongs to, and it goes wherever that goes.
// Which of them light the world just now, and which throw shadows, is not its business (Lights.tsx).
import { useEffect, useRef } from 'react';
import { useStore } from '@react-three/fiber';
import type * as THREE from 'three';
import { shine, type Light } from '@/lib/shining';

/** the world that this is in. (What is put into the hand or on the back of somebody takes that for the scene.) */
function useWorldScene(): THREE.Scene {
  let store = useStore();
  for (let outer = store.getState().previousRoot; outer; outer = store.getState().previousRoot) store = outer;
  return store.getState().scene;
}

/** `light`: a row of LIGHTS (game/data/lights.ts), or one like it that stays the same as long as nothing in it changes.
 *  `share`: how much of it there is, asked in every frame: 1 for all of it, 0 for nothing yet or no more. */
export default function Shine({ light, position, share }: { light: Light; position?: readonly [x: number, y: number, z: number]; share?: () => number }) {
  const at = useRef<THREE.Object3D>(null), asked = useRef(share), scene = useWorldScene();
  asked.current = share;
  useEffect(() => shine(scene, { light, at: at.current!, share: () => asked.current?.() ?? 1 }), [scene, light]);
  return <object3D ref={at} name="shine" position={position as [number, number, number] | undefined} />;
}
