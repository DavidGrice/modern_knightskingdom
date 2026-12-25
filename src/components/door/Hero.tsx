'use client';
// The knight before the emblem: a real figure in the light of the style, who breathes, looks about, and looks after the
// pointer.
import { useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { Group, PerspectiveCamera } from 'three';
import RiggedFigure, { useIdleFidget } from '@/components/character/RiggedFigure';
import { Armour } from '@/components/character/gear/armor';
import { Armed } from '@/components/character/gear/held';
import type { RiggedMinifig } from '@/lib/minifigRig';
import type { Skin } from '@/skins/skin';
import type { DoorShape } from '@/skins/view';
import { RAISED, type Knight } from './knight';

/** how wide the strip of the cover is that they stand in (units): a halberd held out has room in it */
const STRIP = 900;
/** the top of the head and what is on it: so far above the middle of the emblem (units), so high over the ground (metres);
 *  and how far under the edge of the window the feet are (units) */
const BROW = 166, HEIGHT = 1.9, BELOW = 25;
/** how large the figure is where all of it would show in a window of 1600 x 900: units a metre */
const LIFE = 355;
/** where the camera looks (metres over the ground), how far off it is and how much from above (radians) */
const LOOK_AT = 1.02, FAR = 9.2, ABOVE = 0.105;
/** They stand half turned to the right, their shield at the side one sees less of, and look back at whoever sees them: how
 *  far the body is turned, and the head against it (radians). Both go after the pointer, the head the more, so quickly (a
 *  second). */
const BODY = 0.34, HEAD = -0.42, BODY_FOLLOWS = 0.08, HEAD_FOLLOWS = 0.5, QUICK = 4;

/** Frames the figure: the strip shows what lies between the top of the window and `foot`. */
export function Framing({ shape: { unit, view, foot, fold } }: { shape: DoorShape }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const { width, height } = useThree((s) => s.size);
  useLayoutEffect(() => {
    // in a higher window they are larger, so that the feet are always under its edge; where the menu hides them they need not
    const metre = fold === 'tall' ? LIFE : (view.h + BELOW - view.cy + BROW) / HEIGHT;
    const middle = view.cy - BROW + (HEIGHT - LOOK_AT) * metre; // (where on the cover the camera's middle has to lie)
    camera.position.set(0, LOOK_AT + FAR * Math.sin(ABOVE), FAR * Math.cos(ABOVE));
    camera.lookAt(0, LOOK_AT, 0);
    camera.fov = (Math.atan(foot / metre / 2 / FAR) * 360) / Math.PI;
    camera.aspect = width / height;
    camera.setViewOffset(width, height, 0, (foot / 2 - middle) * unit, width, height);
    camera.updateProjectionMatrix();
  }, [camera, width, height, unit, view, foot, fold]);
  return null;
}

function Figure({ knight: { look, weapon, tier, shield, helmet, plate }, onStage }: { knight: Knight; onStage: () => void }) {
  const holder = useRef<Group>(null);
  const [rig, setRig] = useState<RiggedMinifig | null>(null);
  const idle = useIdleFidget();
  const pointer = useRef(0), followed = useRef(0); // (-1 at the left edge of the window to 1 at the right)
  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const look = (e: PointerEvent) => { pointer.current = (e.clientX / window.innerWidth) * 2 - 1; };
    window.addEventListener('pointermove', look);
    return () => window.removeEventListener('pointermove', look);
  }, []);
  useFrame((_, dt) => {
    followed.current += (pointer.current - followed.current) * Math.min(1, dt * QUICK);
    holder.current!.rotation.y = BODY + followed.current * BODY_FOLLOWS;
    if (rig) rig.animator.glance = HEAD + followed.current * HEAD_FOLLOWS;
  });
  return (
    <group ref={holder}>
      <RiggedFigure config={look} {...idle} lodExempt stance={RAISED[weapon]} onReady={(ready) => { setRig(ready); onStage(); }} />
      {rig && <Armed rig={rig} arms={{ weapon, shield }} tier={tier} />}
      {rig && <Armour rig={rig} helmet={helmet} plate={plate} />}
    </group>
  );
}

export default function Hero({ knight, light, shape }: { knight: Knight; light: Skin['light']; shape: DoorShape }) {
  const [there, setThere] = useState(false);
  const { unit, view, foot } = shape;
  return (
    <div
      className="hero"
      data-there={there || undefined}
      style={{ left: (view.cx - STRIP / 2) * unit, width: STRIP * unit, height: foot * unit }}
      aria-hidden="true"
    >
      <Canvas flat dpr={[1, 2]} camera={{ manual: true, near: 1, far: 30 }} resize={{ debounce: 0 }}>
        <Framing shape={shape} />
        <hemisphereLight args={[light.above, light.below, 2]} />
        <directionalLight color={light.front} intensity={2.6} position={[-1, 5, 8]} />
        <directionalLight color={light.left} intensity={2.2} position={[-7, 3, -4]} />
        <directionalLight color={light.right} intensity={2.2} position={[7, 3, -4]} />
        <Figure knight={knight} onStage={() => setThere(true)} />
      </Canvas>
    </div>
  );
}
