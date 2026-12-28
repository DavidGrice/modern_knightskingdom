'use client';
// The knight before the emblem: a real figure in the light of the style, who breathes, looks about, and looks after the
// pointer. On a stage one can turn them round (Turntable.tsx).
import { useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { Group, PerspectiveCamera } from 'three';
import RiggedFigure, { useIdleFidget } from '@/components/character/RiggedFigure';
import { Armour } from '@/components/character/gear/armor';
import { Armed } from '@/components/character/gear/held';
import { wrapAngle } from '@/lib/math';
import type { RiggedMinifig } from '@/lib/minifigRig';
import type { Skin } from '@/skins/skin';
import type { DoorShape } from '@/skins/view';
import { RAISED, type Knight } from './knight';
import { turntable } from './turntable';

/** how wide the strip of the cover is that they stand in (units): a halberd held out has room in it */
const STRIP = 900;
/** the top of the head and what is on it: so far above the middle of the emblem (units), so high over the ground (metres);
 *  and how far under the edge of the window the feet are (units) */
const BROW = 166, HEIGHT = 1.9, BELOW = 25;
/** how large the figure is where all of it would show in a window of 1600 x 900: units a metre */
const LIFE = 355;
/** on a stage there is room for the highest hat there is, and from near by one sees them down to the hips (metres over the
 *  ground); one comes nearer in so long (seconds) */
const HIGHEST = 2.4, HIPS = 0.75, NEARER = 0.45;
/** where the camera looks (metres over the ground), how far off it is and how much from above (radians) */
const LOOK_AT = 1.02, FAR = 9.2, ABOVE = 0.105;
/** They stand half turned to the right, their shield at the side one sees less of, and look back at whoever sees them: how
 *  far the body is turned, and the head against it (radians). Both go after the pointer, the head the more, so quickly (a
 *  second). */
const BODY = 0.34, HEAD = -0.42, BODY_FOLLOWS = 0.08, HEAD_FOLLOWS = 0.5, QUICK = 4;
/** Turned round on the stage they still look at whoever sees them, as far as a neck goes (radians), and else ahead; how
 *  quickly they turn, and turn their head (a second). */
const NECK = 1.2, TURNS = 14, NODS = 9;
/** how fast they swing what is in their hand: as one who does it every day (combat's own blows are twice as fast as they were
 *  drawn) */
const SWING = 1.6;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Frames the figure: the strip shows what lies between the top of the window and `foot`. */
export function Framing({ shape: { unit, view, foot, over, fold, stage }, near = false }: { shape: DoorShape; near?: boolean }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const { width, height } = useThree((s) => s.size);
  const nearer = useRef(near ? 1 : 0);
  const frame = () => {
    // the height of a figure that is `line` units from the top, and how many units a metre is
    let line = view.cy - BROW, high = HEIGHT, metre: number;
    if (stage) {
      // whole, their feet on the window about them, or under the edge of a low one
      const hips = HIPS * nearer.current ** 2 * (3 - 2 * nearer.current);
      line = over / unit;
      high = HIGHEST;
      metre = (foot + (fold === 'low' ? BELOW : 0) - line) / (HIGHEST - hips);
    } else {
      // in a higher window they are larger, so that the feet are always under its edge; where the menu hides them they need not
      metre = fold === 'tall' ? LIFE : (view.h + BELOW - line) / HEIGHT;
    }
    const middle = line + (high - LOOK_AT) * metre; // (where on the cover the camera's middle has to lie)
    camera.position.set(0, LOOK_AT + FAR * Math.sin(ABOVE), FAR * Math.cos(ABOVE));
    camera.lookAt(0, LOOK_AT, 0);
    camera.fov = (Math.atan(foot / metre / 2 / FAR) * 360) / Math.PI;
    camera.aspect = width / height;
    camera.setViewOffset(width, height, 0, (foot / 2 - middle) * unit, width, height);
    camera.updateProjectionMatrix();
  };
  useLayoutEffect(frame, [camera, width, height, unit, view, foot, over, fold, stage]);
  useFrame((_, dt) => {
    if (nearer.current === (near ? 1 : 0)) return;
    const step = calm() ? 1 : dt / NEARER;
    nearer.current = near ? Math.min(1, nearer.current + step) : Math.max(0, nearer.current - step);
    if (stage) frame();
  });
  return null;
}

/** What they play: standing about, or walking, or swinging what they hold once they have been asked to, until that is over. */
function useClip({ walks, swings = 0 }: Knight) {
  const idle = useIdleFidget();
  const [seen, setSeen] = useState(0); // (the last time that is over)
  if (!swings && seen) setSeen(0);
  if (swings !== seen) return { swinging: true, clip: 'anim_g_swordswish', loop: false, timeScale: SWING, cue: swings, onClipEnd: () => setSeen(swings) };
  return walks ? { swinging: false, clip: 'anim_c_walk' } : { swinging: false, ...idle };
}

export function Figure({ knight, onStage }: { knight: Knight; onStage: () => void }) {
  const { look, weapon, tier, shield, helmet, plate } = knight;
  const holder = useRef<Group>(null);
  const [rig, setRig] = useState<RiggedMinifig | null>(null);
  const { swinging, ...plays } = useClip(knight);
  const pointer = useRef(0), followed = useRef(0); // (-1 at the left edge of the window to 1 at the right)
  const turned = useRef(turntable.turn), glance = useRef(HEAD);
  useLayoutEffect(() => {
    if (calm()) return;
    const look = (e: PointerEvent) => { pointer.current = (e.clientX / window.innerWidth) * 2 - 1; };
    window.addEventListener('pointermove', look);
    return () => window.removeEventListener('pointermove', look);
  }, []);
  useFrame((_, dt) => {
    followed.current += (pointer.current - followed.current) * Math.min(1, dt * QUICK);
    turned.current += (turntable.turn - turned.current) * Math.min(1, dt * TURNS);
    holder.current!.rotation.y = BODY + followed.current * BODY_FOLLOWS + turned.current;
    const back = wrapAngle(HEAD + followed.current * HEAD_FOLLOWS - turned.current);
    glance.current += ((Math.abs(back) < NECK ? back : 0) - glance.current) * Math.min(1, dt * NODS);
    if (rig) rig.animator.glance = glance.current;
  });
  return (
    <group ref={holder}>
      <RiggedFigure config={look} {...plays} lodExempt stance={swinging ? null : RAISED[weapon]} onReady={(ready) => { setRig(ready); onStage(); }} />
      {rig && <Armed rig={rig} arms={{ weapon, shield }} tier={tier} />}
      {rig && <Armour rig={rig} helmet={helmet} plate={plate} />}
    </group>
  );
}

export default function Hero({ knight, light, shape, rests }: {
  knight: Knight;
  light: Skin['light'];
  shape: DoorShape;
  /** nobody sees them just now */
  rests: boolean;
}) {
  const [there, setThere] = useState(false);
  const { unit, view, foot } = shape;
  return (
    <div
      className="hero"
      data-there={there || undefined}
      style={{ left: (view.cx - STRIP / 2) * unit, width: STRIP * unit, height: foot * unit }}
      aria-hidden="true"
    >
      <Canvas flat dpr={[1, 2]} camera={{ manual: true, near: 1, far: 30 }} resize={{ debounce: 0 }} frameloop={rests ? 'never' : 'always'}>
        <Framing shape={shape} near={knight.near} />
        <hemisphereLight args={[light.above, light.below, 2]} />
        <directionalLight color={light.front} intensity={2.6} position={[-1, 5, 8]} />
        <directionalLight color={light.left} intensity={2.2} position={[-7, 3, -4]} />
        <directionalLight color={light.right} intensity={2.2} position={[7, 3, -4]} />
        <Figure knight={knight} onStage={() => setThere(true)} />
      </Canvas>
    </div>
  );
}
