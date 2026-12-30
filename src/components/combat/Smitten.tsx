'use client';
// What the player's weapon has done to a foe, to be seen on him while it lasts (game/combat/bite.ts): fire about his body, frost
// grown up round his feet, the reek of venom, and lightning that has leaped on to him from somebody else.
import { Suspense, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnemyData } from '@/game/combat';
import { gameClock } from '@/game/clock';
import { BLADE_LIGHTS, LEAP_LIGHT, LIGHTS } from '@/game/data/lights';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { roundIt } from '@/lib/rig/blades';
import { LEAPING, SICKENING } from '@/lib/rig/quenched';
import { UNIT } from '@/lib/scale';
import { fireOf, useFire } from '../world/LabFlame';
import Shine from '../world/Shine';

/** the flames about him, from the middle of his body */
const FLAMES = fireOf([
  { at: [-0.3, -0.35, 0.3], tall: 0.75 }, { at: [0.26, -0.15, 0.32], tall: 0.95 }, { at: [0.02, 0.1, 0.24], tall: 0.7 },
  { at: [-0.42, 0, -0.1], tall: 0.8 }, { at: [0.44, -0.1, -0.12], tall: 0.7 }, { at: [0, -0.1, -0.34], tall: 0.95 },
]);

/** The ice about his feet: splinters all round, one in three of them tall and close by his legs, the others low and further
 *  out, and all leaning away from him. */
const SPLINTERS = 21;
const ICE = mergeGeometries(Array.from({ length: SPLINTERS }, (_, i) => {
  const near = i % 3 === 0, odd = Math.abs(Math.sin(i * 2.3)); // (no two alike)
  const tall = near ? 0.34 + 0.14 * odd : 0.14 + 0.12 * odd, off = near ? 0.3 : 0.36 + 0.12 * odd;
  return new THREE.ConeGeometry(near ? 0.09 : 0.075, tall, 5).translate(0, tall / 2, 0).rotateZ(near ? -0.25 : -0.55)
    .translate(off, -0.02, 0).rotateY(((i + 0.5 * odd) / SPLINTERS) * Math.PI * 2).toNonIndexed();
}));
ICE.computeVertexNormals(); // (its faces are flat, as ice breaks)
const FROZEN = new THREE.MeshStandardMaterial({ color: '#bfe6ff', emissive: '#4aa3e0', emissiveIntensity: 0.4, roughness: 0.15, transparent: true, opacity: 0.85 });
/** the ice comes up in so many seconds, and in its last so many it goes */
const GROWS = 0.1, THAWS = 0.5;
/** (round a horse it is so many times as wide) */
const HORSE = 2.6;

/** the air round him, from the middle of his body, and the piece that lightning leaps along (in the original's units) */
const ROUND_HIM = roundIt({ from: -15, to: 17, wide: 7, thick: 5 }), WAY = 40, ALONG = roundIt({ from: 0, to: WAY, wide: 0.6, thick: 0.6 });
/** it is there for so long (ms), and goes so high over the feet of whom it comes from (metres) */
const LEAPS_FOR = 280, CHEST = 1.1;

const middle = new THREE.Vector3(), other = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** puts `it` in the middle of his body, wherever that is: in the saddle, or on his back */
const toBody = (it: THREE.Object3D, { joints: { body } }: RiggedMinifig) => it.position.copy(it.parent!.worldToLocal(body.getWorldPosition(middle)));

function Fire({ rig }: { rig: RiggedMinifig }) {
  const flames = useRef<THREE.Mesh>(null), fire = useFire('carried');
  useFrame(() => { toBody(flames.current!, rig); }); // (upright, as fire is)
  return <mesh ref={flames} geometry={FLAMES} material={fire}><Shine light={LIGHTS.burning} position={[0, 0.3, 0]} /></mesh>;
}

function Frost({ data }: { data: EnemyData }) {
  const ice = useRef<THREE.Mesh>(null), grown = useRef(0);
  useFrame((_, dt) => {
    // (another blow does not have it come up again)
    grown.current = Math.min(1, grown.current + dt / GROWS);
    ice.current!.scale.setScalar((data.mountAsset ? HORSE : 1) * Math.max(0.01, Math.min(grown.current, (data.chilled?.left ?? 0) / THAWS)));
  });
  return <mesh ref={ice} geometry={ICE} material={FROZEN} />;
}

const ailing = () => 0.5;
function Venom({ rig }: { rig: RiggedMinifig }) {
  const reek = useRef<THREE.Group>(null);
  useFrame(() => { toBody(reek.current!, rig); });
  return <group ref={reek}><mesh geometry={ROUND_HIM.air} material={SICKENING.air} /><mesh geometry={ROUND_HIM.motes} material={SICKENING.motes} /><Shine light={BLADE_LIGHTS.venom} share={ailing} /></group>;
}

function Lightning({ data, rig }: { data: EnemyData; rig: RiggedMinifig }) {
  const on = useRef<THREE.Group>(null), way = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const { from } = data.leapt!;
    toBody(on.current!, rig);
    on.current!.updateWorldMatrix(true, false);
    on.current!.worldToLocal(other.set(from.x, from.y + CHEST, from.z));
    way.current!.scale.y = other.length() / (WAY * UNIT);
    way.current!.quaternion.setFromUnitVectors(UP, other.normalize());
  });
  return (
    <group ref={on}>
      <mesh geometry={ROUND_HIM.air} material={LEAPING} />
      <mesh ref={way} geometry={ALONG.air} material={LEAPING} />
      <Shine light={LEAP_LIGHT} />
    </group>
  );
}

/** To be put where he stands. Of one whose figure is too far off to be drawn there is none of it to be seen either. */
export default function Smitten({ data, rig }: { data: EnemyData; rig: RiggedMinifig | null }) {
  const [burns, setBurns] = useState(false), [freezes, setFreezes] = useState(false), [ails, setAils] = useState(false), [struck, setStruck] = useState(false);
  useFrame(() => {
    const near = !!rig?.group.visible, seen = near && data.mob.state !== 'dying', leapt = data.leapt ? gameClock.now() - data.leapt.at < LEAPS_FOR : false;
    if (burns !== (seen && !!data.afire)) setBurns(!burns);
    if (freezes !== (seen && !!data.chilled)) setFreezes(!freezes);
    if (ails !== (seen && !!data.envenomed)) setAils(!ails);
    if (struck !== (near && leapt)) setStruck(!struck); // (on one whom it has felled, too)
  });
  return (
    <>
      {burns && rig && <Suspense fallback={null}><Fire rig={rig} /></Suspense>}
      {freezes && <Frost data={data} />}
      {ails && rig && <Venom rig={rig} />}
      {struck && rig && <Lightning data={data} rig={rig} />}
    </>
  );
}
