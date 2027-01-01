'use client';
// A trader's ship as it lies at a quay: it rises and sinks a little on the water, and three gulls fly round its mast by day.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MAST } from '@/game/data/harborBuilds';
import { worldEnv } from '@/game/env';
import { castAndCatchShadows } from '@/lib/shadows';
import { meshesOf } from '@/lib/meshesOf';
import Piece from './Piece';
import { useProp } from './PropModel';
import { useWorldFrame } from './useWorldFrame';

/** the original's one bird again (RavenTower.tsx), in white: a gull */
const BIRD = '/assets/props/creatures/l254600.glb', LARGE = 0.45, WHITE = new THREE.MeshStandardMaterial({ color: '#eef0f2', roughness: 0.5 });
/** each: how far from the mast, how high over its top (metres), how fast (radians a second), and where it begins */
const GULLS = [{ far: 5.5, high: 1.2, fast: 0.5, from: 0 }, { far: 7.5, high: 2.6, fast: 0.38, from: 2.4 }, { far: 4, high: 3.4, fast: 0.62, from: 4.1 }];

export default function TradeShip() {
  const model = useProp(BIRD), ship = useRef<THREE.Group>(null), gulls = useRef<THREE.Group>(null), clock = useRef(0);
  const birds = useMemo(() => GULLS.map(() => {
    const bird = model.clone(true);
    for (const mesh of meshesOf(bird)) { mesh.material = WHITE; castAndCatchShadows(mesh); }
    return bird;
  }), [model]);
  useWorldFrame((_, dt) => {
    const t = (clock.current += dt), roost = worldEnv.night > 0.5 || worldEnv.rain > 0.3;
    if (ship.current) { ship.current.position.y = 0.04 * Math.sin(0.8 * t); ship.current.rotation.x = 0.012 * Math.sin(0.6 * t); }
    if (!gulls.current) return;
    gulls.current.visible = !roost;
    GULLS.forEach(({ far, high, fast, from }, i) => {
      const round = from + fast * t, bird = gulls.current!.children[i];
      // (its beak is on the model's +x side)
      bird.position.set(Math.cos(round) * far, MAST + high + 0.5 * Math.sin(0.9 * t + from), -Math.sin(round) * far);
      bird.rotation.set(0, round + Math.PI / 2, 0.25);
    });
  });
  return (
    <>
      <group ref={ship} name="ship"><Piece type="trade_ship" /></group>
      <group ref={gulls} name="gulls">{birds.map((bird, i) => <primitive key={i} object={bird} scale={LARGE} />)}</group>
    </>
  );
}
