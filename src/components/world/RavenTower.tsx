'use client';
// The ravens' tower, and three of them who live up there. By day one or another flies a round over the homestead; when one has been
// sent for help (game/ravenTower.ts) it is gone until the next morning.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PERCHES } from '@/game/data/landmarkBuilds';
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import { castAndCatchShadows } from '@/lib/shadows';
import { meshesOf } from '@/lib/meshesOf';
import Piece from './Piece';
import { useProp } from './PropModel';
import { useWorldFrame } from './useWorldFrame';

/** The original has one bird, a parrot (the falcon is drawn of it as well): in black, and half as large, it is a raven. */
const BIRD = '/assets/props/creatures/l254600.glb', LARGE = 0.5, BLACK = new THREE.MeshStandardMaterial({ color: '#1b1c22', roughness: 0.45 });
/** Each flies for so long at a time and then sits until all have had their turn (seconds), so far from the tower and so far over
 *  its loft (metres), and that fast (radians a second). */
const FLIES = 26, FAR = 7, HIGH = 2.4, FAST = 0.75;
/** the first and the last part of a flight, in which it leaves its perch and comes back (seconds) */
const LEAVES = 3;

const smooth = (t: number): number => t * t * (3 - 2 * t);

export default function RavenTower() {
  const model = useProp(BIRD), ravens = useRef<THREE.Group>(null), clock = useRef(0);
  const birds = useMemo(() => PERCHES.map(() => {
    const bird = model.clone(true);
    for (const mesh of meshesOf(bird)) {
      mesh.material = BLACK;
      castAndCatchShadows(mesh);
    }
    return bird;
  }), [model]);
  useWorldFrame((_, dt) => {
    clock.current += dt;
    const { raven } = useGameStore.getState().landmarks, away = raven?.day === worldEnv.dayCount, sits = worldEnv.night > 0.5 || worldEnv.rain > 0.3;
    PERCHES.forEach((perch, i) => {
      const bird = ravens.current?.children[i];
      if (!bird) return;
      bird.visible = !(away && i === 0);
      const t = (clock.current - i * FLIES + 3 * FLIES) % (PERCHES.length * FLIES);
      // (its beak is on the model's +x side; on its perch it looks out, and about it now and then)
      const out = Math.atan2(-perch.z, perch.x), part = sits || t > FLIES ? 0 : smooth(Math.min(1, t / LEAVES, (FLIES - t) / LEAVES)), round = out + t * FAST;
      bird.position.set(
        perch.x + (Math.cos(round) * FAR - perch.x) * part, perch.y + (HIGH + 0.4 * Math.sin(1.7 * t)) * part, perch.z + (-Math.sin(round) * FAR - perch.z) * part,
      );
      bird.rotation.set(0, part ? round + Math.PI / 2 : out + 0.5 * Math.sin(0.4 * clock.current + 2 * i), 0.25 * part);
    });
  });
  return (
    <>
      <Piece type="raven_tower" />
      <group ref={ravens} name="ravens">{birds.map((bird, i) => <primitive key={i} object={bird} scale={LARGE} />)}</group>
    </>
  );
}
