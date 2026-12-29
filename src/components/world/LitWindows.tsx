'use client';
// A warm light behind the windows of a house, while it is dark out and somebody is in: a pane of plain color close behind
// each of its own, which shows between their bars. No lamp goes with it (docs/rules/drawing.md: lamps cost something on every
// pixel), so nothing round the house is any lighter for it.
import { useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { memoEach } from '@/lib/memo';
import { layOut } from '@/game/data/builds';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import type { ModelFile } from '@/game/data/modelSizes';
import { worldEnv } from '@/game/env';
import { villagerMobs } from '@/game/villagerMobs';
import { useWorldFrame } from './useWorldFrame';

/** the window of the huts and the storehouse */
const WINDOW: ModelFile = 'windows_doors/02_l3004500';
/** Its pane, in units of its file: how far that is from the middle of the frame's thickness, half of how wide it is, and how
 *  high up it begins, is as wide as that, and ends in a round arch. */
const PANE = { off: 2.41, half: 5.6, sill: 4, arch: 17.7 };
/** how far behind it the light is, seen from either side */
const BEHIND = 0.3;

const GLOW = new THREE.MeshBasicMaterial({ color: '#ffb347' });
/** how dark it has to be */
const DUSK = 0.3;

function pane(unit: number): THREE.BufferGeometry {
  const { off, half, sill, arch } = PANE, shape = new THREE.Shape();
  shape.moveTo(-half, sill).lineTo(half, sill).lineTo(half, arch).absarc(0, arch, half, 0, Math.PI, false).lineTo(-half, sill);
  const flat = new THREE.ShapeGeometry(shape, 8);
  const [out, back] = [1, -1].map((side) => flat.clone().rotateY(side * Math.PI / 2).translate(off - side * BEHIND, 0, 0));
  return mergeGeometries([out, back]).scale(unit, unit, unit);
}

/** The light of all the windows of a piece of the catalogue, as they are in it; null if it has none. */
export const glowOf = memoEach((type: string): THREE.BufferGeometry | null => {
  const { made } = BUILDABLE_BY_ID[type], windows = made ? layOut(made).bricks.filter(({ what }) => what === WINDOW) : [];
  return windows.length ? mergeGeometries(windows.map(({ x, y, z, yaw }) => pane(made!.unit).rotateY(yaw).translate(x, y, z))) : null;
});

/** ...lit while it is dark and `isIn` says so. Set it down as the house is. */
export default function LitWindows({ type, isIn }: { type: string; isIn?: () => boolean }) {
  const light = useRef<THREE.Mesh>(null);
  useWorldFrame(() => {
    if (light.current) light.current.visible = worldEnv.night > DUSK && (!isIn || isIn());
  });
  const glow = glowOf(type);
  return glow && <mesh ref={light} name="lit windows" geometry={glow} material={GLOW} visible={false} raycast={() => null} />;
}

/** whether one of the villagers is in that house */
export const somebodyIn = (house: string): boolean => Object.values(villagerMobs).some(({ indoors }) => indoors === house);
