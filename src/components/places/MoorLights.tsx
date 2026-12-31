'use client';
// The lights that go about on the Barrow Moor by night (game/wilds/moor/lights.ts).
import * as THREE from 'three';
import { LIGHTS } from '@/game/data/lights';
import { worldEnv } from '@/game/env';
import { playerState } from '@/game/playerState';
import { LOTS } from '@/game/realm/plan';
import { useGameStore } from '@/game/store/gameStore';
import { LEADS, lights, stepLights } from '@/game/wilds/moor/lights';
import { wildY } from '@/game/wilds/land';
import Shine from '../world/Shine';
import { useWorldFrame } from '../world/useWorldFrame';
import { useRef } from 'react';
import Glows, { type Glow } from './Glows';

const PLACE = 'barrow-moor', { x: X, z: Z } = LOTS[PLACE];
/** (told from the middle of the moor: where each is now is added to that) */
const ALL: readonly Glow[] = LEADS.map(() => ({ x: 0, y: 0, z: 0, r: 2.1, colour: '#8fd6ff' }));
/** how high it hovers, over the ground or the water, and how it goes up and down */
const highAt = (nth: number, seconds: number): number => Math.max(0.3, wildY(PLACE, lights[nth].x, lights[nth].z)) + 1.25 + 0.16 * Math.sin(seconds * 1.3 + nth * 2);

export default function MoorLights() {
  const at = useRef<(THREE.Group | null)[]>([]), t = useRef(0);
  useWorldFrame((_, dt) => {
    const { places, dayCount, notify, destination } = useGameStore.getState();
    t.current += dt;
    if (destination !== PLACE) return;
    stepLights(dt, { x: playerState.x - X, z: playerState.z - Z }, worldEnv.night, places, dayCount, () => notify('The light goes out over the black water. It was never going anywhere.', false, 'moon'));
    lights.forEach(({ x, z }, i) => at.current[i]?.position.set(x, highAt(i, t.current), z));
  });
  return (
    <>
      <Glows of={ALL} now={(i, out, seconds) => { out.set(lights[i].x, highAt(i, seconds), lights[i].z, lights[i].glow * (0.8 + 0.2 * Math.sin(seconds * 5 + i))); }} />
      {LEADS.map(({ id }, i) => <group key={id} ref={(group) => { at.current[i] = group; }}><Shine light={LIGHTS.wisp} share={() => lights[i].glow} /></group>)}
    </>
  );
}
