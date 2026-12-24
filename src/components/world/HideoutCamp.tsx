'use client';
// G-15b · an outlaw band's camp at its hideout (data/hideouts.ts): its fire and its tents, its rack of weapons and its
// stores, at the band's spot on the level ground measured there, turned as its stronghold is to face the way a
// traveller comes (game/strongholds.ts). Mounted only while the player is at that destination, as Cedric's
// camp is (CedricCamp.tsx), in absolute coordinates beside DestinationScope's group. A band scattered leaves only the
// cold ring of its fire (burnt out, G-16a: its charred camp about it, below); once it is walled in (3 and up), the
// camp stands in its stronghold's bailey (SiteAssembly.tsx draws the walls). Its sentries and crossbowmen are enemies (directors/campGuards.ts).
//
// No tent was ever made in the extraction, so the tents are drawn from primitives, as the market stall's awning and
// the campfire are (Buildings.tsx): a ridge of canvas over two poles.
//
// G-16a · stormed, each tent and pile of stores the player sets alight (game/hideoutAssault.ts's campBurn) burns with
// the game's own fire and a dragon's blaze (DragonSiegeController.tsx's light and fireball) and is left charred: a tent
// its blackened poles over scorched ground, the stores a heap of ash. Burnt out, the band at nothing and its days of
// quiet still to run (hideouts.ts's quietFor), the camp stands charred so, about its cold ring.
import { Suspense, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGameStore } from '@/game/store/gameStore';
import { CAMP_FIRE, CAMP_PARTS, HIDEOUT_AT, hideoutSpot } from '@/game/data/hideouts';
import { hideoutOf, quietFor } from '@/game/hideouts';
import { strongholdRot } from '@/game/strongholds';
import { BURN_SECONDS, campBurn } from '@/game/hideoutAssault';
import { useRafPoll } from '@/components/hud/useRafPoll';
import { Campfire } from './Buildings';
import LabFlame from './LabFlame';
import PropModel from './PropModel';
import { gameClock } from '@/game/clock';

const SCEN = '/assets/props/scenery';

/** a ridge tent `length` long along its own z, open at its +z end: canvas over two poles (G-16b: a siege camp's too) */
export function Tent({ width = 2.6, height = 1.9, length = 3.2, color = '#b9a47c' }: { width?: number; height?: number; length?: number; color?: string }) {
  const canvas = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
    g.translate(0, 0, -length / 2);
    return g;
  }, [width, height, length]);
  return (
    <group>
      <mesh geometry={canvas} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* the dark of the open flap */}
      <mesh position={[0, height * 0.3, length / 2 + 0.01]}>
        <planeGeometry args={[width * 0.35, height * 0.6]} />
        <meshStandardMaterial color="#2b2118" roughness={1} />
      </mesh>
      {[-1, 1].map((end) => (
        <mesh key={end} position={[0, (height + 0.25) / 2, end * (length / 2 - 0.05)]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, height + 0.25, 6]} />
          <meshStandardMaterial color="#5d3d20" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

/** what is left of a tent burnt: its poles and ridge, blackened, over scorched ground */
function CharredTent({ width = 2.6, height = 1.9, length = 3.2 }: { width?: number; height?: number; length?: number }) {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} receiveShadow>
        <circleGeometry args={[Math.max(width, length) * 0.62, 18]} />
        <meshStandardMaterial color="#17120e" roughness={1} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      {[-1, 1].map((end) => (
        <mesh key={end} position={[end * 0.12, (height + 0.25) / 2, end * (length / 2 - 0.05)]} rotation-z={end * 0.12} castShadow>
          <cylinderGeometry args={[0.05, 0.06, height + 0.25, 6]} />
          <meshStandardMaterial color="#1d1611" roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, height * 0.94, 0]} rotation-x={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.04, 0.04, length * 0.9, 6]} />
        <meshStandardMaterial color="#1d1611" roughness={1} />
      </mesh>
    </group>
  );
}

/** what is left of a pile of stores burnt: a heap of ash with a charred stave or two */
function AshHeap() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} receiveShadow>
        <circleGeometry args={[1.3, 16]} />
        <meshStandardMaterial color="#17120e" roughness={1} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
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

type PartState = 'standing' | 'burning' | 'charred';

/** where a part's flames stand, in its own frame, and how tall (x, z, height): about a tent's sides and ends — so that
 *  some stand before its canvas from wherever it is seen, a flame inside it being hidden by it — or about a pile */
const TENT_FLAMES = [[0, 1.75, 3], [1.05, -0.4, 2.4], [-1.05, 0.5, 2.6], [0, -1.75, 2.8]] as const;
const STORE_FLAMES = [[0, 0.5, 2.6], [0.6, -0.3, 2.1], [-0.6, -0.2, 2.2], [0, -0.6, 1.8]] as const;

/** the camp's parts as the assault under way at `destination` has them: one letter a part (s, b, c) — a change of
 *  state is a new key, the seconds a part has left are not */
function burnKey(destination: string | null): string {
  if (!destination || campBurn.site !== destination) return '';
  return CAMP_PARTS.map((p) => (campBurn.parts[p.id] === undefined ? 's' : campBurn.parts[p.id] > 0 ? 'b' : 'c')).join('');
}

/** where the camp's tents stand, about its fire (the plan's +z faces the gate): each turned to face the fire —
 *  data/hideouts.ts's CAMP_PARTS, with the canvas each is drawn in */
const TENT_COLOR: Record<string, string> = { tent_w: '#b9a47c', tent_n: '#9c8a68', tent_e: '#a8956f' };
const facingFire = ([x, z]: readonly [number, number]) => Math.atan2(CAMP_FIRE[0] - x, CAMP_FIRE[1] - z);

export default function HideoutCamp() {
  const destination = useGameStore((s) => s.destination);
  const hideouts = useGameStore((s) => s.hideouts);
  const dayCount = useGameStore((s) => s.dayCount);
  // G-16a · the assault's fire is module state: looked at five times a second, drawn again when a part catches or dies down
  const [, setBurn] = useState('');
  useRafPoll(200, () => setBurn(burnKey(destination)));
  const site = destination ? HIDEOUT_AT[destination] : undefined;
  if (!site) return null;
  const band = hideoutOf(hideouts, site.destination);
  const strength = band?.strength ?? 0;
  const burntOut = !!band && quietFor(band, dayCount) > 0;
  const at = hideoutSpot(site);
  const key = burnKey(destination);
  const stateOf = (i: number): PartState => (burntOut ? 'charred' : key[i] === 'b' ? 'burning' : key[i] === 'c' ? 'charred' : 'standing');
  const part = (id: string) => CAMP_PARTS.findIndex((p) => p.id === id);
  return (
    <group position={[at.x, site.groundY, at.z]} rotation-y={strongholdRot(site)}>
      <group position={[CAMP_FIRE[0], 0, CAMP_FIRE[1]]}>
        <Campfire lit={strength > 0} />
      </group>
      {(strength > 0 || burntOut) && (
        <>
          {CAMP_PARTS.map(({ id, at: p }, i) => {
            const state = stateOf(i);
            const tent = id in TENT_COLOR;
            return (
              <group key={id} position={[p[0], 0, p[1]]} rotation-y={tent ? facingFire(p) : 0}>
                {tent && state === 'standing' && <Tent color={TENT_COLOR[id]} />}
                {tent && state === 'burning' && <Tent color="#4a3a2a" />}
                {tent && state === 'charred' && <CharredTent />}
                {!tent && state === 'charred' && <AshHeap />}
                {state === 'burning' && <Blaze id={id} flames={tent ? TENT_FLAMES : STORE_FLAMES} />}
              </group>
            );
          })}
          <Suspense fallback={null}>
            {/* the Armory Stand (oc6032b4): its shields and weapons on a dark stand — the Weapons Rack (oc6094-1), a
                white tower with a blue spire, read as a toy castle among the tents. Gone with the band burnt out */}
            {!burntOut && <PropModel url="/assets/props/buildings/oc6032b4.glb" height={2.2} position={[-4.2, 0, 3.2]} yaw={Math.PI / 2} />}
            {/* the stores, drawn where they stand while they burn: the crates, and the barrels */}
            {stateOf(part('crates')) !== 'charred' && (
              <>
                <PropModel url={`${SCEN}/l473800.glb`} height={0.6} position={[4.4, 0, -0.6]} yaw={0.4} />
                <PropModel url={`${SCEN}/l301500.glb`} height={0.7} position={[5.3, 0, 0.5]} yaw={1.2} />
              </>
            )}
            {stateOf(part('barrels')) !== 'charred' && (
              <>
                <PropModel url={`${SCEN}/l248900.glb`} height={0.6} position={[-2.8, 0, -1.6]} />
                <PropModel url={`${SCEN}/l248900.glb`} height={0.6} position={[-2.1, 0, -2.3]} yaw={0.8} />
              </>
            )}
          </Suspense>
        </>
      )}
    </group>
  );
}
