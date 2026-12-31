'use client';
// What goes off in the world the player is in (game/flashes.ts): its light, a ball of the original's flames where there is powder in
// it, and the smoke that a charge leaves. All of it is always there and shows nothing until something goes off, so that nothing has
// to be made in that moment.
import { Suspense, useRef } from 'react';
import type * as THREE from 'three';
import { FLASH_LIGHTS } from '@/game/data/lights';
import { flashesIn, flashLight, LASTS, MOST_FLASHES, SEEN, since, type Flash, type FlashKind } from '@/game/flashes';
import { useGameStore } from '@/game/store/gameStore';
import { fireOf, useFire } from './LabFlame';
import Shine from './Shine';
import Smoke from './Smoke';
import { useWorldFrame } from './useWorldFrame';

/** a ball of fire, a metre across */
const BALL = fireOf([
  { at: [0, -0.5, 0], tall: 1.1 }, { at: [0.28, -0.42, 0.1], tall: 0.75 }, { at: [-0.26, -0.4, -0.12], tall: 0.8 },
  { at: [0.05, -0.38, 0.3], tall: 0.7 }, { at: [-0.08, -0.45, -0.3], tall: 0.75 },
]);
/** how large it grows (metres), and how long it is there (seconds) */
const FIRES: Readonly<Partial<Record<FlashKind, { across: number; lasts: number }>>> = {
  muzzle: { across: 1, lasts: SEEN.muzzle }, burst: { across: 2.6, lasts: SEEN.burst }, charge: { across: 5, lasts: 1.1 },
};
const KINDS = Object.keys(LASTS) as FlashKind[], SLOTS = Array.from({ length: MOST_FLASHES }, (_, i) => i);

function Slot({ kind, nth }: { kind: FlashKind; nth: number }) {
  const at = useRef<THREE.Group>(null), ball = useRef<THREE.Mesh>(null), now = useRef<Flash | undefined>(undefined), fire = FIRES[kind], flames = useFire();
  useWorldFrame(() => {
    const one = now.current = flashesIn(useGameStore.getState().destination, kind)[nth];
    if (!at.current || !one) { if (ball.current) ball.current.visible = false; return; }
    at.current.position.set(one.x, one.y, one.z);
    if (!ball.current || !fire) return;
    const k = since(one) / fire.lasts;
    ball.current.visible = k < 1;
    // it is out in an instant, and falls in on itself more slowly
    ball.current.scale.setScalar(fire.across * Math.min(1, 0.35 + 4 * k) * Math.sqrt(Math.max(1e-6, 1 - k)));
  });
  return (
    <group ref={at} name={`flash: ${kind}`}>
      <Shine light={FLASH_LIGHTS[kind]} share={() => (now.current ? flashLight(now.current) : 0)} />
      {fire && <mesh ref={ball} geometry={BALL} material={flames} visible={false} raycast={() => null} />}
      {kind === 'charge' && <Smoke left={() => (now.current ? Math.max(0, 1 - since(now.current) / SEEN.charge) : 0)} />}
    </group>
  );
}

export default function Flashes() {
  return <Suspense fallback={null}>{KINDS.flatMap((kind) => SLOTS.map((nth) => <Slot key={`${kind} ${nth}`} kind={kind} nth={nth} />))}</Suspense>;
}
