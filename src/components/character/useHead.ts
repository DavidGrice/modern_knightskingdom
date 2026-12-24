'use client';
// The head of a figure by itself: what the portraits show of somebody.
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { RiggedMinifig } from '@/lib/minifigRig';

/** so many times as far off as it is large, a head fills most of a picture taken with a field of view of 30 degrees */
const BACK = 2.6;

/** The head of a figure taken off it, with what it wears, to be drawn at the origin: there its middle is, and it looks at
 *  whoever looks at the picture. The camera goes back until all of it is seen, however high the hat. */
export function useHead(rig: RiggedMinifig | null): THREE.Group | null {
  const camera = useThree((s) => s.camera);
  const shot = useMemo(() => {
    if (!rig) return null;
    const { head } = rig.joints;
    head.removeFromParent();
    head.position.set(0, 0, 0);
    head.quaternion.identity();
    const box = new THREE.Box3().setFromObject(head), size = box.getSize(new THREE.Vector3());
    head.position.sub(box.getCenter(new THREE.Vector3()));
    return { head: new THREE.Group().add(head), far: Math.max(size.x, size.y) * BACK };
  }, [rig]);
  useLayoutEffect(() => {
    if (!shot) return;
    camera.position.set(0, 0, shot.far);
    camera.lookAt(0, 0, 0);
  }, [camera, shot]);
  return shot && shot.head;
}
