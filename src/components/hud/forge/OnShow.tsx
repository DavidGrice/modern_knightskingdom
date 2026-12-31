'use client';
// The weapon one is deciding on, or the piece of armor, to be seen from all sides: a weapon lies slanting across as much room as
// there is and turns about its own length, armor stands upright, or goes round by hand. Where one sets jewels into it, one sees it from close by.
import { useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, Vector3, type Group, type PerspectiveCamera } from 'three';
import { ARROW_OVER, ARROW_TIP } from '@/components/character/gear/bowString';
import Moulded, { useMould } from '@/components/character/gear/Moulded';
import Wrought from '@/components/character/gear/Wrought';
import { isArms, mouldOf, seatsIn, type Making } from '@/game/crafting/designs';
import { calm } from '@/lib/calm';
import { clamp } from '@/lib/math';
import { roundSeats } from '@/lib/rig/seats';
import View, { STEP } from '../shared/View';

/** the camera's field of view (degrees), and how much of it the weapon fills */
const VIEW = 24, FILLS = 0.88;
/** How steep a long one lies at the least and at the most, and how far a crossbow, which goes round flat, leans to whoever looks,
 *  or a helmet (radians). */
const LIES = [0.35, 1.25] as const, LEANS = 0.62, STANDS = 0.16;
/** how fast it goes round by itself (radians a second), how far for a pixel by hand, and how it stands at first */
const TURNS = 0.55, BY_HAND = 0.012, AT_FIRST = 0.9;
/** how much of the way to where one looks from next is left after a second */
const LEFT = 0.002;
/** the tip of a longbow's arrow */
const TIP = new Vector3(ARROW_TIP, ARROW_OVER, 0);

/** what moves it: how far round it is (radians), and whether somebody has hold of it */
interface Turned { by: number; held: boolean; anew: () => void }

/** Where it has to be so that all of it is seen, however it is turned: its middle, how it lies, and how far off the camera is, in
 *  a view so many times as wide as high. */
export function laid({ min, max }: Box3, flat: boolean, wide: number, leans = LEANS): { middle: Vector3; lies: number; far: number } {
  const middle = new Vector3().addVectors(min, max).divideScalar(2), half = new Vector3().subVectors(max, min).divideScalar(2);
  const round = Math.hypot(half.x, half.z), seen = Math.tan((VIEW * Math.PI) / 360) * FILLS;
  const lies = clamp(Math.atan(1 / wide), ...LIES);
  const [across, up] = flat ? [round, round * Math.sin(leans) + half.y * Math.cos(leans)]
    : [half.y * Math.cos(lies) + round * Math.sin(lies), half.y * Math.sin(lies) + round * Math.cos(lies)];
  return { middle, lies, far: round + Math.max(across / wide, up) / seen };
}

function Lying({ design, close, turned }: { design: Making; close: boolean; turned: Turned }) {
  const { kind, metal, grip, element } = design, mould = mouldOf(design), seats = seatsIn(design), arms = isArms(design), leans = arms ? LEANS : STANDS, flat = kind === 'crossbow' || !arms, turning = useRef<Group>(null), lying = useRef<Group>(null);
  // (a bow lies there by itself, unless there is something to be seen in its arrow)
  const loaded = flat || !!element, arrow = loaded && kind === 'longbow', thing = useMould({ mould, metal, grip });
  const whole = useMemo(() => thing && (arrow ? new Box3().setFromObject(thing).expandByPoint(TIP) : new Box3().setFromObject(thing)), [thing, arrow]);
  const box = useMemo(() => (close && whole ? roundSeats(mould, seats).intersect(whole) : whole), [close, mould, seats, whole]);
  const { invalidate, size } = useThree(), camera = useThree((s) => s.camera) as PerspectiveCamera, wide = size.width / size.height;
  const at = useMemo(() => box && laid(box, flat, wide, leans), [box, flat, wide, leans]);
  turned.anew = invalidate;
  /** (another weapon is there at once, and so it is in a window of another size: only the way to its jewels and back is a way) */
  const seen = useRef<unknown[]>([]);
  useLayoutEffect(() => {
    if (!at || !lying.current) {
      seen.current = [];
      return;
    }
    const now = [mould, wide], same = now.every((one, i) => one === seen.current[i]);
    seen.current = now;
    if (!same || calm()) {
      camera.position.set(0, 0, at.far);
      lying.current.position.copy(at.middle).negate();
    }
    camera.lookAt(0, 0, 0);
    invalidate();
  }, [camera, at, mould, wide, invalidate]);
  useFrame((_, dt) => {
    if (at && lying.current) {
      const left = LEFT ** Math.min(dt, STEP), { position } = lying.current;
      camera.position.z = at.far + (camera.position.z - at.far) * left;
      position.addScaledVector(at.middle, 1).multiplyScalar(left).addScaledVector(at.middle, -1);
      if (Math.abs(camera.position.z - at.far) > 1e-3) invalidate();
    }
    if (!turned.held && !calm()) turned.by += Math.min(dt, STEP) * TURNS;
    if (!calm() && (!turned.held || element)) invalidate(); // (an element is never still)
    if (turning.current) turning.current.rotation.y = turned.by;
  });
  return at && (
    <group rotation={flat ? [leans, 0, 0] : [0, 0, at.lies - Math.PI / 2]}>
      <group ref={turning}><group ref={lying}>{arms ? <Wrought design={design} loaded={loaded} /> : <Moulded mould={mould} metal={metal} />}</group></group>
    </group>
  );
}

/** `close`: only as much of it as has its jewels */
export default function OnShow({ design, close = false }: { design: Making; close?: boolean }) {
  const turned = useRef<Turned>({ by: AT_FIRST, held: false, anew: () => {} }).current;
  const hold = (held: boolean) => (e: PointerEvent<HTMLElement>) => {
    turned.held = held;
    if (held) e.currentTarget.setPointerCapture(e.pointerId);
    turned.anew();
  };
  const move = (e: PointerEvent) => {
    if (!turned.held) return;
    turned.by += e.movementX * BY_HAND;
    turned.anew();
  };
  return (
    <div className="fo-show" onPointerDown={hold(true)} onPointerMove={move} onPointerUp={hold(false)} onPointerCancel={hold(false)}>
      <View camera={{ fov: VIEW, near: 0.1, far: 40 }}><Lying design={design} close={close} turned={turned} /></View>
    </div>
  );
}
