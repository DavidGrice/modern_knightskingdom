'use client';
// The fire of the Ember Isle: what stands in the bowl of its mountain, the two streams of it that run down to the sea, their glow by night,
// and the smoke over all that. Whoever steps into it burns. With it comes the dragon.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { damagePlayer } from '@/game/combat';
import { worldEnv } from '@/game/env';
import { playerState } from '@/game/playerState';
import { Lines } from '@/game/realm/lines';
import { roadOf } from '@/game/realm/mesh';
import { LOTS } from '@/game/realm/plan';
import { useGameStore } from '@/game/store/gameStore';
import { BRIM, PEAK, STREAM_HALF, STREAMS } from '@/game/wilds/isle/plan';
import { wildY } from '@/game/wilds/land';
import { geometryOf } from '../realm/Country';
import Smoke from '../world/Smoke';
import { useRippleTexture } from '../world/useRippleTexture';
import { useWorldFrame } from '../world/useWorldFrame';
import Glows, { type Glow } from './Glows';
import IsleDragon from './IsleDragon';

const PLACE = 'ember-isle', { x: X, z: Z } = LOTS[PLACE];
/** how high it stands in its bed (metres) */
const DEEP = 0.35;
const land = (x: number, z: number): number => wildY(PLACE, x, z);
/** the spots of the streams that glow by night, and the bowl */
const GLOWS: readonly Glow[] = [
  { x: PEAK.x, y: BRIM + 2, z: PEAK.z, r: 24, colour: '#ff5a1c' },
  ...STREAMS.flatMap((line) => line.slice(1).map(([x, z]) => ({ x, y: Math.max(0, land(x, z)) + 1, z, r: 8, colour: '#ff4a12' }))),
];
/** how far from the middle of a stream one is in it, how much that hurts, and how often (metres, seconds) */
const IN_IT = STREAM_HALF - 0.4, HURTS = 2.5, EVERY = 0.8;
const streams = new Lines(STREAMS, STREAM_HALF + 1);
/** whether somebody at a spot, with their feet so high, stands in the fire */
export function isInFire(x: number, y: number, z: number): boolean {
  const inBowl = Math.hypot(x - PEAK.x, z - PEAK.z) < PEAK.bowl && y < BRIM + 0.3;
  return inBowl || (streams.far(x, z) < IN_IT && y < land(x, z) + 0.6 && y > -0.4);
}

export default function IsleFire() {
  const ripple = useRippleTexture(), burnt = useRef(0);
  const made = useMemo(() => {
    const material = new THREE.MeshBasicMaterial({ map: ripple, color: '#ff8a30', toneMapped: false }), bowl = new THREE.CircleGeometry(PEAK.bowl + 2, 40).rotateX(-Math.PI / 2), uv = bowl.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 6);
    return { material, bowl, runs: STREAMS.map((line) => geometryOf(roadOf(line, STREAM_HALF, (x, z) => land(x, z) + DEEP))) };
  }, [ripple]);
  useEffect(() => () => { made.material.dispose(); made.bowl.dispose(); made.runs.forEach((run) => run.dispose()); }, [made]);
  useWorldFrame((_, dt) => {
    ripple.offset.y -= dt * 0.05;
    ripple.offset.x += dt * 0.008;
    burnt.current -= dt;
    const { x, y, z } = playerState;
    if (burnt.current > 0 || useGameStore.getState().destination !== PLACE || !isInFire(x - X, y, z - Z)) return;
    burnt.current = EVERY;
    damagePlayer(HURTS);
  });
  return (
    <>
      <mesh name="the bowl of fire" geometry={made.bowl} material={made.material} position={[PEAK.x, BRIM, PEAK.z]} />
      {made.runs.map((run, i) => <mesh key={i} name="a stream of fire" geometry={run} material={made.material} />)}
      <Glows of={GLOWS} now={(nth, out, seconds) => { out.w = (0.12 + 0.6 * worldEnv.night) * (0.85 + 0.15 * Math.sin(seconds * 1.3 + nth * 1.7)); }} />
      <group position={[PEAK.x, BRIM, PEAK.z]} scale={5}><Smoke left={() => 1} /></group>
      <IsleDragon />
    </>
  );
}
