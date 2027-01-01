'use client';
// A pond, and the swans on it: they swim round it one behind the other, and stop now and then to look about.
import { useRef } from 'react';
import type * as THREE from 'three';
import { SWAN, SWIM } from '@/game/data/townBuilds';
import { hashId } from '@/lib/rng';
import Piece, { Laid } from './Piece';
import { useWorldFrame } from './useWorldFrame';

/** how many of them there are, and how long one takes for the way round (seconds) */
const SWANS = [0, 1, 2], ROUND = 70;

/** how far a swan has come on its way round after `t` seconds, in radians: it is at its ease, and rests twice on the way */
export const swumBy = (t: number, nth: number): number => {
  const way = (t / ROUND) * 2 * Math.PI + (nth * 2 * Math.PI) / SWANS.length;
  return way + 0.48 * Math.sin(2 * way + nth);
};

export default function SwanPond({ id }: { id: string }) {
  const swans = useRef<(THREE.Group | null)[]>([]), t = useRef(hashId(id) % ROUND);
  useWorldFrame((_, dt) => {
    t.current += dt;
    swans.current.forEach((swan, nth) => {
      if (!swan) return;
      const at = swumBy(t.current, nth), x = SWIM.x * Math.cos(at), z = SWIM.z * Math.sin(at);
      swan.position.set(x, SWIM.y, z);
      // (it looks the way it swims: along the round)
      swan.rotation.y = Math.atan2(-SWIM.x * Math.sin(at), SWIM.z * Math.cos(at));
    });
  });
  return (
    <>
      <Piece type="swan_pond" />
      {SWANS.map((nth) => <group key={nth} name="swan" ref={(at) => { swans.current[nth] = at; }}><Laid build={SWAN} /></group>)}
    </>
  );
}
