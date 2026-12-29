'use client';
// What figures carry of goods: a basket or a hand cart slung behind the hips, a load in the hand, and their supper.
import { Suspense } from 'react';
import { createPortal } from '@react-three/fiber';
import { MODELS } from '@/game/data/dressing';
import type { CarrierTier, ItemId } from '@/game/types';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { UNIT } from '@/lib/scale';
import PropModel from '@/components/world/PropModel';

/** A carrier, on the hips bone, behind the back: there it is out of the way of the load in the hand, which is when it is
 *  mostly seen. The original has neither basket nor cart, so they are built here, one shape for both so that they read as
 *  one upgrade: a slung box, and at cart size a pair of wheels and a handle. */
export function WornCarrier({ tier }: { tier: CarrierTier }) {
  const cart = tier === 'cart';
  const w = cart ? 0.4 : 0.28;
  const h = cart ? 0.26 : 0.22;
  const d = cart ? 0.24 : 0.18;
  return (
    // behind the hips, just under the belt
    <group position={[0, 0.02, -0.29]} scale={1.27}>
      <mesh castShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={cart ? '#8a6134' : '#b98a4b'} roughness={0.9} />
      </mesh>
      {/* rim/binding, so a plain box reads as woven-or-planked at a glance */}
      <mesh position={[0, h / 2, 0]} castShadow>
        <boxGeometry args={[w * 1.08, 0.035, d * 1.08]} />
        <meshStandardMaterial color={cart ? '#5c5850' : '#8a6134'} metalness={cart ? 0.55 : 0} roughness={cart ? 0.45 : 0.85} />
      </mesh>
      {cart && (
        <>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (w / 2 + 0.03), -h / 2, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.09, 0.09, 0.035, 10]} />
              <meshStandardMaterial color="#4a4640" roughness={0.7} metalness={0.35} />
            </mesh>
          ))}
          {/* the haul-handle, angled forward past the hip */}
          <mesh position={[0, 0.02, d / 2 + 0.09]} rotation={[0.55, 0, 0]} castShadow>
            <boxGeometry args={[w * 0.85, 0.03, 0.2]} />
            <meshStandardMaterial color="#8a6134" roughness={0.9} />
          </mesh>
        </>
      )}
    </group>
  );
}

/** The original has no goods, so each is a small block in its colour; one not listed is a sack. */
const RESOURCE_LOOK: Partial<Record<ItemId, { color: string; roughness: number; metalness?: number }>> = {
  wood: { color: '#7a5230', roughness: 0.85 },
  plank: { color: '#a87b45', roughness: 0.7 },
  stone: { color: '#8b8d92', roughness: 0.9 },
  iron_ore: { color: '#5c5850', roughness: 0.8 },
  iron_bar: { color: '#c9ccd4', roughness: 0.35, metalness: 0.7 },
  wheat: { color: '#d9b23c', roughness: 0.8 },
  fish: { color: '#7fa7c9', roughness: 0.5 },
  gold: { color: '#e8c750', roughness: 0.25, metalness: 0.85 },
};

const DEFAULT_RESOURCE_LOOK: { color: string; roughness: number; metalness?: number } = { color: '#8a6a42', roughness: 0.85 };

/** a load, in a hand's grip: resting on the fingers */
export function ResourceProp({ resource }: { resource: ItemId }) {
  const look = RESOURCE_LOOK[resource] ?? DEFAULT_RESOURCE_LOOK;
  return (
    <mesh position={[0, 0.16, 0.03]} castShadow>
      <boxGeometry args={[0.24, 0.24, 0.24]} />
      <meshStandardMaterial color={look.color} roughness={look.roughness} metalness={look.metalness ?? 0} />
    </mesh>
  );
}

/** Supper: the original's goblet, which its drinking figures lift to the mouth. */
export function Supper({ rig: { grips } }: { rig: RiggedMinifig }) {
  // (the fingers go round its stem)
  return createPortal(<Suspense fallback={null}><PropModel url={MODELS.goblet.model} position={[0, -5 * UNIT, 0]} /></Suspense>, grips.right);
}
