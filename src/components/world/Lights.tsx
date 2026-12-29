'use client';
// Has all that shines light the world (lib/shining.ts), and the air round it glow. Mounted once in a scene.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ofFlame } from '@/game/data/lights';
import { skyOver } from '@/game/data/skies';
import { worldEnv } from '@/game/env';
import { lampsFor } from '@/game/firelight';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { putOutLamps } from '@/lib/lamps';
import { Shining } from '@/lib/shining';
import { Halos } from './halos';

/** how dark it is where the player is, 0 to 1 (in the mouth of a mine it is dark already) */
function darkness(): number {
  const { destination, interior } = useGameStore.getState();
  return skyOver(destination) === null || (interior && !destination) ? 0.8 : Math.max(worldEnv.night, THREE.MathUtils.smoothstep(worldEnv.under, 0, 0.4));
}

export default function Lights() {
  const { scene, gl } = useThree(), since = useRef(0);
  const shining = useMemo(() => new Shining(scene, ofFlame), [scene]), halos = useMemo(() => new Halos(), []);
  // (a flame that is paused does not waver)
  useFrame((_, dt) => { since.current += Math.min(dt, 0.1); });

  useEffect(() => {
    // Only what is drawn of this scene is lit by it: every material knows the lamps, those of a portrait too.
    scene.onBeforeRender = (_renderer, _scene, camera) => {
      const dark = darkness();
      shining.lay(camera, since.current, lampsFor(useAppStore.getState().settings), dark);
      halos.lay(shining, scene.fog as THREE.Fog | null, dark, worldEnv.mist);
      since.current = 0;
    };
    scene.onAfterRender = putOutLamps;
    const { shadowMap } = gl, draw = shadowMap.render;
    shadowMap.render = (lights, drawn, camera) => {
      draw.call(shadowMap, lights, drawn, camera);
      if (drawn === scene && shadowMap.enabled) shining.drawShadows((...of) => draw.apply(shadowMap, of), camera);
    };
    return () => {
      shadowMap.render = draw;
      scene.onBeforeRender = scene.onAfterRender = () => {};
      shining.dispose();
      halos.dispose();
    };
  }, [scene, gl, shining, halos]);

  return <primitive object={halos.mesh} />;
}
