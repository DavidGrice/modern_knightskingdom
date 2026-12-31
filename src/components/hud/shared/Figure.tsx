'use client';
// The player themselves, from head to foot, in what they wear and with what they have in hand, turned as one likes. Whatever
// they wear or hold, all of them is in the picture. For whoever wants less motion they stand still, and are drawn anew only
// when something about them changes.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Group, PerspectiveCamera } from 'three';
import { Armour } from '@/components/character/gear/armor';
import { Armed } from '@/components/character/gear/held';
import RiggedFigure, { useIdleFidget } from '@/components/character/RiggedFigure';
import { RAISED, type Knight } from '@/components/door/knight';
import { calm } from '@/lib/calm';
import type { RiggedMinifig } from '@/lib/minifigRig';
import View, { STEP } from './View';

/** the camera's field of view, and how much from above it looks (degrees; radians) */
const VIEW = 20, ABOVE = 0.09;
/** what is to be seen at the least: from under their feet to over the highest hat, and so far to each side of them, which is as
 *  far as they reach however they are turned (metres) */
const LOW = -0.06, HIGH = 2.42, REACH = 1.02;
/** They stand half turned, their weapon to the front (radians), and go after whoever turns them so quickly (a second). */
const STANDS = 0.34, TURNS = 14, THERE = 0.002;
/** pictures come in some time after the figure they are on: so long it goes on being drawn after a change (milliseconds) */
const SETTLES = 3000;

/** How far off the camera has to be for all of them to be in a view so many times as wide as high (metres). */
export function farOff(wide: number): number {
  return Math.max((HIGH - LOW) / 2, REACH / wide) / Math.tan((VIEW * Math.PI) / 360) + REACH;
}

export interface Stand { turn: number }

function Standing({ knight, stand }: { knight: Knight; stand: RefObject<Stand> }) {
  const { look, weapon, design, shield, shieldMetal, helmet, plate } = knight;
  const { invalidate, size } = useThree(), camera = useThree((s) => s.camera) as PerspectiveCamera, wide = size.width / size.height;
  const holder = useRef<Group>(null), turned = useRef(stand.current.turn), settled = useRef(0);
  const [rig, setRig] = useState<RiggedMinifig | null>(null), idle = useIdleFidget();
  useLayoutEffect(() => {
    const far = farOff(wide), middle = (HIGH + LOW) / 2;
    camera.position.set(0, middle + far * Math.sin(ABOVE), far * Math.cos(ABOVE));
    camera.lookAt(0, middle, 0);
    invalidate();
  }, [camera, wide, invalidate]);
  useEffect(() => {
    settled.current = performance.now() + SETTLES;
    invalidate();
  }, [rig, weapon, design, shield, shieldMetal, helmet, plate, invalidate]);
  useEffect(() => { invalidate(); }); // (they have been turned: that draws what holds this anew)
  useFrame((_, dt) => {
    const to = stand.current.turn, left = to - turned.current;
    turned.current = calm() || Math.abs(left) < THERE ? to : turned.current + left * Math.min(1, Math.min(dt, STEP) * TURNS);
    holder.current!.rotation.y = STANDS + turned.current;
    if (!calm() || performance.now() < settled.current) invalidate();
  });
  return (
    <group ref={holder}>
      <RiggedFigure config={look} {...idle} lodExempt stance={RAISED[weapon]} onReady={setRig} />
      {rig && <Armed rig={rig} arms={{ weapon, shield }} design={design} shieldMetal={shieldMetal} />}
      {rig && <Armour rig={rig} helmet={helmet} plate={plate} />}
    </group>
  );
}

export default function Figure(props: { knight: Knight; stand: RefObject<Stand> }) {
  return <View camera={{ fov: VIEW, near: 0.5, far: 40 }}><Standing {...props} /></View>;
}
