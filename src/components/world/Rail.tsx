'use client';
// A rail along a wall with what has a shaft leant against it: the watch tower's weapons, which are the ones the original's
// figures fight with, and the stable's tools.
import type { ReactNode } from 'react';
import Moulded from '../character/gear/Moulded';
import { Hammer, HAMMER_TOP, Pickaxe } from '../character/gear/tools';
import { layOut } from '@/game/data/builds';
import { railOf } from '@/game/data/hallBuilds';
import { UNIT } from '@/lib/scale';
import { Laid } from './Piece';

/** how high the rail is that something leans on, how far before its middle a shaft touches it, and how far before that stands
 *  the foot of what leans on it (metres) */
const [, HIGH, DEEP] = layOut(railOf(4)).size, FACE = DEEP / 2 + 0.03, BEFORE = 0.08;
const LEAN = Math.atan(BEFORE / HIGH);

/** Something leant against the rail, its lower end on the ground. That is `foot` metres below where a hand holds it, or above,
 *  if it stands on its `head`. */
function Leant({ x, foot, turn = 0, head = false, children }: { x: number; foot: number; turn?: number; head?: boolean; children: ReactNode }) {
  return (
    <group position={[x, foot * Math.cos(LEAN), FACE + BEFORE - foot * Math.sin(LEAN)]} rotation-x={-LEAN}>
      <group rotation={[0, turn, head ? Math.PI : 0]}>{children}</group>
    </group>
  );
}

/** so many studs of it along x, its back to -z */
function Rail({ long, children }: { long: 4 | 5; children: ReactNode }) {
  return (
    <group>
      <Laid build={railOf(long)} />
      {children}
    </group>
  );
}

export function WeaponRail() {
  return (
    <Rail long={5}>
      <Leant x={-0.7} foot={0.595}><Moulded mould="spear" /></Leant>
      <Leant x={-0.45} foot={0.595}><Moulded mould="spear" /></Leant>
      <Leant x={-0.1} foot={0.595} turn={Math.PI / 2}><Moulded mould="axe" /></Leant>
      <Leant x={0.25} foot={1.15} turn={Math.PI / 2} head><Moulded mould="sword" /></Leant>
      {/* (its lower end is 0.35 m under where it is held, and stands on the rail) */}
      <group position={[0.55, HIGH + 0.35, 0]}><Moulded mould="lionshield" /></group>
    </Rail>
  );
}

export function ToolRail() {
  return (
    <Rail long={4}>
      <Leant x={-0.15} foot={10 * UNIT} turn={Math.PI / 2}><Pickaxe /></Leant>
      <Leant x={0.33} foot={HAMMER_TOP} turn={Math.PI / 2} head><Hammer /></Leant>
    </Rail>
  );
}
