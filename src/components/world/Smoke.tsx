'use client';
// The smoke of something great that burns, or has just gone up: of round bricks, as all else is of bricks.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gameClock } from '@/game/clock';
import { PUFF, SMOKE } from '@/game/data/campBuilds';
import { meshesOf } from '@/lib/meshesOf';
import { useLaid } from './Piece';

/** how many bricks a column of smoke is of, and the seconds that one takes to rise as high as that is */
const PUFFS = 18, PUFF_RISE = 3.6;
const ONE = new THREE.Object3D();

/** Bricks that rise and tumble apart, swelling and then dwindling away some 8 m up: so a tent is seen burning from across the camp in
 *  daylight, where the flames alone read as faint orange glows. `left`: how much there still is of what it comes from, 1 to 0;
 *  there is less smoke as that runs down. All of it is drawn at once, and it throws no shadow. */
export default function Smoke({ left }: { left: () => number }) {
  const [{ geometry, material: worn }] = meshesOf(useLaid(PUFF)), batch = useRef<THREE.InstancedMesh>(null);
  // (a material worn by a mesh and a batch in turn is set up again at every change)
  const material = useMemo(() => (worn as THREE.Material).clone(), [worn]);
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(() => { for (let i = 0; i < PUFFS; i++) batch.current!.setColorAt(i, new THREE.Color(SMOKE[i % SMOKE.length])); }, []);
  useFrame(() => {
    const puffs = batch.current;
    if (!puffs) return;
    const k = left(), t = gameClock.now() / 1000;
    puffs.visible = k > 0;
    for (let i = 0; puffs.visible && i < PUFFS; i++) {
      const life = (t / PUFF_RISE + i / PUFFS) % 1, out = 0.3 + 1.3 * life, way = i * 2.4 + t * 0.3;
      ONE.position.set(Math.sin(way) * out, 1.2 + life * 7, Math.cos(way) * out);
      ONE.rotation.set(i + t * 0.7, i * 2 + t, 0);
      ONE.scale.setScalar((0.7 + 0.25 * (i % 4)) * Math.sin(Math.PI * life ** 0.6) * Math.min(1, k * 4));
      ONE.updateMatrix();
      puffs.setMatrixAt(i, ONE.matrix);
    }
    puffs.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={batch} args={[geometry, material, PUFFS]} visible={false} frustumCulled={false} />;
}
