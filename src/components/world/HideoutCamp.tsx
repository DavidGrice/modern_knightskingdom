'use client';
// G-15b · the fire of an outlaw band's camp at its hideout (data/hideouts.ts), at the band's spot on the level ground
// measured there, turned as its stronghold is to face the way a traveller comes (game/strongholds.ts). Mounted only while
// the player is at that destination, as Cedric's camp is (CedricCamp.tsx). Its tents, its stores and its rack of weapons
// are in game/scenery.ts's list; once it is walled in (3 and up), the camp stands in its stronghold's bailey
// (SiteAssembly.tsx draws the walls); its sentries and crossbowmen are enemies (directors/campGuards.ts). A band scattered
// leaves only the cold ring of its fire.
//
// G-16a · stormed, each tent and pile of stores the player sets alight (game/hideoutCamp.ts's campBurn) burns with the
// game's own fire and a dragon's blaze (DragonSiegeController.tsx's light and fireball) and is left charred: a tent its
// blackened poles over scorched ground, the stores a heap of ash. Burnt out, the band at nothing and its days of quiet
// still to run (hideouts.ts's quietFor), the camp stands charred so, about its cold ring.
import { Suspense, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGameStore } from '@/game/store/gameStore';
import { CAMP_FIRE, CAMP_PARTS, HIDEOUT_AT, hideoutSpot } from '@/game/data/hideouts';
import { hideoutOf } from '@/game/hideouts';
import { strongholdRot } from '@/game/strongholds';
import { BURN_SECONDS, campBurn, campParts } from '@/game/hideoutCamp';
import { useRafPoll } from '@/components/hud/useRafPoll';
import Grounded from './Grounded';
import { Campfire } from './Handmade';
import LabFlame from './LabFlame';
import { CharredTent, ScorchedGround } from './Tents';
import { gameClock } from '@/game/clock';

/** what is left of a pile of stores burnt: a heap of ash with a charred stave or two */
function AshHeap() {
  return (
    <group>
      <ScorchedGround radius={1.3} />
      <mesh position-y={0.14} castShadow>
        <coneGeometry args={[0.75, 0.3, 9]} />
        <meshStandardMaterial color="#3a3530" roughness={1} flatShading />
      </mesh>
      {[0.4, 2.1].map((a) => (
        <mesh key={a} position={[Math.cos(a) * 0.45, 0.12, Math.sin(a) * 0.45]} rotation={[0.2, a, Math.PI / 2 - 0.3]} castShadow>
          <boxGeometry args={[0.08, 0.6, 0.14]} />
          <meshStandardMaterial color="#1d1611" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

/** how many puffs a column of smoke is made of, and the seconds one takes to rise its height */
const PUFFS = 8;
const PUFF_RISE = 3.2;

/** the smoke of a part alight: dark puffs rising some 8 m and swelling as they thin, so that it is seen burning from
 *  across the camp in daylight — where the flames alone, from 10 m and more, read as faint orange glows (wave 78.1's
 *  evidence pass and its reviews) — thinning out as the burning runs down */
function Smoke({ id }: { id: string }) {
  const column = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = column.current;
    if (!g) return;
    const k = (campBurn.parts[id] ?? 0) / BURN_SECONDS;
    g.visible = k > 0;
    if (!g.visible) return;
    const t = gameClock.now() / 1000;
    g.children.forEach((c, i) => {
      const life = (t / PUFF_RISE + i / PUFFS) % 1;
      c.position.set(Math.sin(i * 2.1 + t * 0.6) * 0.5 * life, 1.6 + life * 7.5, Math.cos(i * 1.7 + t * 0.45) * 0.5 * life);
      c.scale.setScalar(0.5 + life * 1.8);
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - life) * Math.min(1, k * 4);
    });
  });
  return (
    <group ref={column} visible={false}>
      {Array.from({ length: PUFFS }, (_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[1, 10, 8]} />
          <meshBasicMaterial color="#2f2b28" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** a part of the camp alight: the game's fire, and a dragon's blaze on it — its light and its fireball
 *  (DragonSiegeController.tsx), swelling as the burning runs down and gone with it — and its smoke */
function Blaze({ id, flames }: { id: string; flames: readonly (readonly [number, number, number])[] }) {
  const ball = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const k = (campBurn.parts[id] ?? 0) / BURN_SECONDS;
    if (ball.current) {
      ball.current.visible = k > 0;
      ball.current.scale.setScalar(0.6 + (1 - k) * 0.7);
    }
    if (light.current) light.current.intensity = k * 30;
  });
  return (
    <group>
      <Suspense fallback={null}>
        {flames.map(([x, z, h], i) => <LabFlame key={i} height={h} position={[x, 0, z]} light={i === 0} intensity={10} distance={14} />)}
      </Suspense>
      <pointLight ref={light} position={[0, 2.2, 0]} color="#ff7a2a" intensity={0} distance={26} decay={2} />
      {/* the fireball's glow, added to what is behind it as the flames are, so that it reads as heat, not an orb */}
      <mesh ref={ball} position-y={1} visible={false}>
        <sphereGeometry args={[1, 12, 12]} />
        <meshBasicMaterial color="#ff8c2e" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <Smoke id={id} />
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
            {state === 'burning' ? <Blaze id={id} flames={tent ? TENT_FLAMES : STORE_FLAMES} /> : tent ? <CharredTent /> : <AshHeap />}
          </group>
        );
      })}
    </Grounded>
  );
}
