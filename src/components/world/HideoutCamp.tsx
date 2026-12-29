'use client';
// G-15b · the fire of an outlaw band's camp at its hideout (data/hideouts.ts), at the band's spot on the level ground
// measured there, turned as its stronghold is to face the way a traveller comes (game/strongholds.ts). Mounted only while
// the player is at that destination, as Cedric's camp is (CedricCamp.tsx). Its tents, its stores and its rack of weapons
// are in game/scenery.ts's list; once it is walled in (3 and up), the camp stands in its stronghold's bailey
// (SiteAssembly.tsx draws the walls); its sentries and crossbowmen are enemies (directors/campGuards.ts). A band scattered
// leaves only the cold ring of its fire.
//
// G-16a · stormed, each tent and pile of stores the player sets alight (game/hideoutCamp.ts's campBurn) burns with the
// original's fire under a column of smoke, and what is left of it lies black on scorched ground. Burnt out, the band at
// nothing and its days of quiet still to run (hideouts.ts's quietFor), the camp stands charred so, about its cold ring.
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { meshesOf } from '@/lib/meshesOf';
import { useGameStore } from '@/game/store/gameStore';
import { PUFF, SMOKE } from '@/game/data/campBuilds';
import { CAMP_FIRE, CAMP_PARTS, HIDEOUT_AT, hideoutSpot } from '@/game/data/hideouts';
import { hideoutOf } from '@/game/hideouts';
import { strongholdRot } from '@/game/strongholds';
import { BURN_SECONDS, campBurn, campParts } from '@/game/hideoutCamp';
import { useRafPoll } from '@/components/hud/useRafPoll';
import Campfire from './Campfire';
import Grounded from './Grounded';
import LabFlame from './LabFlame';
import { useLaid } from './Piece';
import { gameClock } from '@/game/clock';

/** ground that something burnt on */
function ScorchedGround({ radius }: { radius: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.03} receiveShadow>
      <circleGeometry args={[radius, 18]} />
      <meshStandardMaterial color="#17120e" roughness={1} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/** how many bricks a column of smoke is of, and the seconds that one takes to rise as high as that is */
const PUFFS = 18, PUFF_RISE = 3.6;

/** The smoke of a part alight, of round bricks that rise and tumble apart, swelling and then dwindling away some 8 m up: so it
 *  is seen burning from across the camp in daylight, where the flames alone read as faint orange glows. There is less of it as
 *  the burning runs down. All of it is drawn at once, and it throws no shadow. */
function Smoke({ id }: { id: string }) {
  const [{ geometry, material: worn }] = meshesOf(useLaid(PUFF)), batch = useRef<THREE.InstancedMesh>(null);
  // (a material worn by a mesh and a batch in turn is set up again at every change)
  const material = useMemo(() => (worn as THREE.Material).clone(), [worn]);
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(() => { for (let i = 0; i < PUFFS; i++) batch.current!.setColorAt(i, new THREE.Color(SMOKE[i % SMOKE.length])); }, []);
  useFrame(() => {
    const puffs = batch.current;
    if (!puffs) return;
    const k = (campBurn.parts[id] ?? 0) / BURN_SECONDS, t = gameClock.now() / 1000;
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
const ONE = new THREE.Object3D();

/** a part of the camp alight: the game's fire, a dragon's light on it (DragonSiegeController.tsx), dying down with the burning,
 *  and its smoke */
function Blaze({ id, flames }: { id: string; flames: readonly (readonly [number, number, number])[] }) {
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => {
    if (light.current) light.current.intensity = 30 * (campBurn.parts[id] ?? 0) / BURN_SECONDS;
  });
  return (
    <group>
      <Suspense fallback={null}>
        {flames.map(([x, z, h], i) => <LabFlame key={i} height={h} position={[x, 0, z]} light={false} />)}
        <Smoke id={id} />
      </Suspense>
      <pointLight ref={light} position={[0, 2.2, 0]} color="#ff7a2a" intensity={0} distance={26} decay={2} />
    </group>
  );
}

/** where a part's flames stand, in its own frame, and how tall (x, z, height): about a tent's sides and ends — so that
 *  some stand before its canvas from wherever it is seen, a flame inside it being hidden by it — or about a pile */
const TENT_FLAMES = [[0, 1.75, 3], [1.05, -0.4, 2.4], [-1.05, 0.5, 2.6], [0, -1.75, 2.8]] as const;
const STORE_FLAMES = [[0, 0.5, 2.6], [0.6, -0.3, 2.1], [-0.6, -0.2, 2.2], [0, -0.6, 1.8]] as const;

export default function HideoutCamp() {
  const destination = useGameStore((s) => s.destination);
  const hideouts = useGameStore((s) => s.hideouts);
  const dayCount = useGameStore((s) => s.dayCount);
  const site = destination ? HIDEOUT_AT[destination] : undefined;
  // G-16a · the assault's fire is module state: looked at five times a second, drawn again when a part catches or dies down
  const [, look] = useState('');
  useRafPoll(200, () => look(site ? campParts(site, useGameStore.getState()).join() : ''));
  if (!site) return null;
  const { x, z } = hideoutSpot(site);
  return (
    <Grounded x={x} y={site.groundY} z={z} yaw={strongholdRot(site)}>
      <group position={[CAMP_FIRE[0], 0, CAMP_FIRE[1]]}>
        <Campfire lit={(hideoutOf(hideouts, site.destination)?.strength ?? 0) > 0} />
      </group>
      {campParts(site, { hideouts, dayCount }).map((state, i) => {
        const { id, at, of: [first] } = CAMP_PARTS[i], tent = first.what === 'tent';
        return state !== 'standing' && (
          <group key={id} position={[at[0], 0, at[1]]} rotation-y={tent ? first.yaw : 0}>
            {state === 'burning' ? <Blaze id={id} flames={tent ? TENT_FLAMES : STORE_FLAMES} /> : <ScorchedGround radius={tent ? 2 : 1.3} />}
          </group>
        );
      })}
    </Grounded>
  );
}
