'use client';
// What a jewelled weapon has done to a foe, to be seen on him while it lasts (game/combat/bite.ts): the fire of a ruby about
// his body, and the frost of a sapphire grown up round his feet.
import { Suspense, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnemyData } from '@/game/combat';
import { LIGHTS } from '@/game/data/lights';
import type { RiggedMinifig } from '@/lib/minifigRig';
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

const middle = new THREE.Vector3();

function Fire({ rig }: { rig: RiggedMinifig }) {
  const flames = useRef<THREE.Mesh>(null), fire = useFire('carried');
  // about his body wherever that is, in the saddle or on his back, and upright, as fire is
  useFrame(() => {
    const { parent, position } = flames.current!;
    position.copy(parent!.worldToLocal(rig.joints.body.getWorldPosition(middle)));
  });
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

/** To be put where he stands. Of one whose figure is too far off to be drawn there is none of it to be seen either. */
export default function Smitten({ data, rig }: { data: EnemyData; rig: RiggedMinifig | null }) {
  const [burns, setBurns] = useState(false), [freezes, setFreezes] = useState(false);
  useFrame(() => {
    const seen = data.mob.state !== 'dying' && !!rig?.group.visible;
    if (burns !== (seen && !!data.afire)) setBurns(!burns);
    if (freezes !== (seen && !!data.chilled)) setFreezes(!freezes);
  });
  return (
    <>
      {burns && rig && <Suspense fallback={null}><Fire rig={rig} /></Suspense>}
      {freezes && <Frost data={data} />}
    </>
  );
}
