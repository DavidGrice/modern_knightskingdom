'use client';
// The weapon one is deciding on, to be seen from all sides: it lies slanting across as much room as there is and turns about its
// own length, or goes round by hand.
import { useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, Vector3, type Group, type PerspectiveCamera } from 'three';
import { useMould } from '@/components/character/gear/Moulded';
import Wrought from '@/components/character/gear/Wrought';
import { mouldOf, type Design } from '@/game/crafting/designs';
import { calm } from '@/lib/calm';
import { clamp } from '@/lib/math';
import View, { STEP } from '../shared/View';

/** the camera's field of view (degrees), and how much of it the weapon fills */
const VIEW = 24, FILLS = 0.88;
/** How steep a long one lies at the least and at the most, and how far a crossbow, which goes round flat, leans to whoever looks
 *  (radians). */
const LIES = [0.35, 1.25] as const, LEANS = 0.62;
/** how fast it goes round by itself (radians a second), how far for a pixel by hand, and how it stands at first */
const TURNS = 0.55, BY_HAND = 0.012, AT_FIRST = 0.9;

/** what moves it: how far round it is (radians), and whether somebody has hold of it */
interface Turned { by: number; held: boolean; anew: () => void }

/** Where it has to be so that all of it is seen, however it is turned: its middle, how it lies, and how far off the camera is, in
 *  a view so many times as wide as high. */
export function laid({ min, max }: Box3, flat: boolean, wide: number): { middle: Vector3; lies: number; far: number } {
  const middle = new Vector3().addVectors(min, max).divideScalar(2), half = new Vector3().subVectors(max, min).divideScalar(2);
  const round = Math.hypot(half.x, half.z), seen = Math.tan((VIEW * Math.PI) / 360) * FILLS;
  const lies = clamp(Math.atan(1 / wide), ...LIES);
  const [across, up] = flat ? [round, round * Math.sin(LEANS) + half.y * Math.cos(LEANS)]
    : [half.y * Math.cos(lies) + round * Math.sin(lies), half.y * Math.sin(lies) + round * Math.cos(lies)];
  return { middle, lies, far: round + Math.max(across / wide, up) / seen };
}

function Lying({ design, turned }: { design: Design; turned: Turned }) {
  const { kind, metal, grip } = design, flat = kind === 'crossbow', turning = useRef<Group>(null);
  const thing = useMould({ mould: mouldOf(design), metal, grip }), box = useMemo(() => thing && new Box3().setFromObject(thing), [thing]);
  const { invalidate, size } = useThree(), camera = useThree((s) => s.camera) as PerspectiveCamera, wide = size.width / size.height;
  const at = useMemo(() => box && laid(box, flat, wide), [box, flat, wide]);
  turned.anew = invalidate;
  useLayoutEffect(() => {
    if (!at) return;
    camera.position.set(0, 0, at.far);
    camera.lookAt(0, 0, 0);
    invalidate();
  }, [camera, at, invalidate]);
  useFrame((_, dt) => {
    if (!turned.held && !calm()) {
      turned.by += Math.min(dt, STEP) * TURNS;
      invalidate();
    }
    if (turning.current) turning.current.rotation.y = turned.by;
  });
  return at && (
    <group rotation={flat ? [LEANS, 0, 0] : [0, 0, at.lies - Math.PI / 2]}>
      <group ref={turning}><group position={at.middle.clone().negate()}><Wrought design={design} loaded={flat} /></group></group>
    </group>
  );
}

export default function OnShow({ design }: { design: Design }) {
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
      <View camera={{ fov: VIEW, near: 0.1, far: 40 }}><Lying design={design} turned={turned} /></View>
    </div>
  );
}
