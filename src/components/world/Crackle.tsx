'use client';
// A fire's crackle, heard from near it and from the side it burns on. The fires share one loop of the audio manager's,
// as loud as the nearest of them calls for, so that it follows the Ambience slider and stops with a pause. (Each used to
// be a sound source of its own, which did neither.)
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { clamp01 } from '@/lib/math';
import { playerState } from '@/game/playerState';
import { useWorldFrame } from './useWorldFrame';

interface Fire {
  at: THREE.Object3D;
  /** metres within which it is at its loudest */
  near: number;
}
const fires = new Set<Fire>();

/** metres from a fire at which it is no longer heard, and over how many it fades to that */
const SILENT = 28, FADE = 10;

const _at = new THREE.Vector3();

/** how loud a fire is from `d` metres off: in full up to its near distance, half at twice that, and gone by SILENT */
export const crackleAt = (d: number, near: number): number => Math.min(1, near / Math.max(d, 0.001)) * clamp01((SILENT - d) / FADE);

/** the one loop: mounted once in the world (GameWorld.tsx) */
export function FireSound() {
  const wait = useRef(0);
  useWorldFrame((_, dt) => {
    wait.current -= dt;
    if (wait.current > 0) return;
    wait.current = 0.1;
    let loudest = 0, pan = 0;
    for (const { at, near } of fires) {
      at.getWorldPosition(_at);
      const loud = crackleAt(Math.hypot(_at.x - playerState.x, _at.z - playerState.z), near);
      if (loud > loudest) { loudest = loud; pan = audio.panOf(_at.x, _at.z); }
    }
    audio.setLoop('flame', loudest, pan);
  });
  useEffect(() => () => audio.setLoop('flame', 0), []);
  return null;
}

/** where a fire burns: put it in the group of what burns */
export default function Crackle({ near }: { near: number }) {
  const ref = useRef<THREE.Group>(null);
  useEffect(() => {
    const fire = { at: ref.current!, near };
    fires.add(fire);
    return () => { fires.delete(fire); };
  }, [near]);
  return <group ref={ref} />;
}
