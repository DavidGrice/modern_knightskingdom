'use client';
// A rail along a wall with what has a shaft leant against it: the watch tower's weapons, which are the ones the original's
// figures fight with, and the stable's tools.
import type { ReactNode } from 'react';
import Moulded from '../character/gear/Moulded';
import { Hammer, Pickaxe } from '../character/gear/tools';
import { UNIT } from '@/lib/scale';

const WOOD = '#5d3d20';
/** how high the rail is, and how far before it stands the foot of what leans on it (metres) */
const HIGH = 1.1;
const BEFORE = 0.22;
const LEAN = Math.atan(BEFORE / HIGH);

function Bar({ at, size }: { at: [number, number, number]; size: [number, number, number] }) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={WOOD} roughness={0.9} />
    </mesh>
  );
}

/** Something leant against the rail, its lower end on the ground. That is `foot` metres below where a hand holds it, or above,
 *  if it stands on its `head`. */
function Leant({ x, foot, turn = 0, head = false, children }: { x: number; foot: number; turn?: number; head?: boolean; children: ReactNode }) {
  return (
    <group position={[x, foot * Math.cos(LEAN), BEFORE - foot * Math.sin(LEAN)]} rotation-x={-LEAN}>
      <group rotation={[0, turn, head ? Math.PI : 0]}>{children}</group>
    </group>
  );
}

/** `width` metres of it along x, its back to -z */
function Rail({ width, children }: { width: number; children: ReactNode }) {
  return (
    <group>
      {[-1, 1].map((side) => <Bar key={side} at={[side * (width / 2 - 0.05), HIGH / 2 + 0.05, -0.08]} size={[0.1, HIGH + 0.1, 0.1]} />)}
      <Bar at={[0, HIGH, -0.04]} size={[width - 0.2, 0.08, 0.08]} />
      {children}
    </group>
  );
}

export function WeaponRail({ width }: { width: number }) {
  return (
    <Rail width={width}>
      <Leant x={-0.7} foot={0.595}><Moulded mould="spear" /></Leant>
      <Leant x={-0.45} foot={0.595}><Moulded mould="spear" /></Leant>
      <Leant x={-0.1} foot={0.595} turn={Math.PI / 2}><Moulded mould="axe" /></Leant>
      <Leant x={0.25} foot={1.15} turn={Math.PI / 2} head><Moulded mould="sword" /></Leant>
      <group position={[0.55, 1.75, -0.02]}><Moulded mould="lionshield" /></group>
    </Rail>
  );
}

export function ToolRail({ width }: { width: number }) {
  return (
    <Rail width={width}>
      <Leant x={-0.3} foot={10 * UNIT} turn={Math.PI / 2}><Pickaxe /></Leant>
      <Leant x={0.2} foot={8 * UNIT}><Hammer /></Leant>
    </Rail>
  );
}
