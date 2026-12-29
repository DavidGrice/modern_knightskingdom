'use client';
// Pieces that do not stand there yet, or are about to go, as the build view has them: each is the piece itself, in its place
// and seen through (lib/seeThrough.ts), and under it is the ground that it takes. However many there are, those of one kind
// are drawn at once.
import { Suspense, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { BUILDABLE_BY_ID, heightOfBricks, standsAt, type Placing } from '@/game/data/buildables';
import { PASS, seeThrough, TONES, type Tone } from '@/lib/seeThrough';
import { InstancedSubMeshes, useDisposeSubMeshes, type InstancedNode, type SubMesh } from '../world/InstancedProps';
import { useShell } from '../world/Piece';

export interface Ghost extends Placing { tone: Tone }

/** ghosts of one kind and in one tone */
interface Alike { type: string; tone: Tone; of: Ghost[] }

function sorted(ghosts: readonly Ghost[]): Alike[] {
  const kinds = new Map<string, Alike>();
  for (const ghost of ghosts) {
    const { type, tone } = ghost, name = `${type} ${tone}`, its = kinds.get(name);
    if (its) its.of.push(ghost); else kinds.set(name, { type, tone, of: [ghost] });
  }
  return [...kinds.values()];
}

function Batch({ parts, nodes }: { parts: SubMesh[]; nodes: InstancedNode[] }) {
  return <InstancedSubMeshes subMeshes={parts} nodes={nodes} frustumCulled={false} shadows={false} />;
}

/** While a piece is held to be set down, the plan of its site rises in it and takes the place of its ghost: all of that is
 *  there as soon as the site is. The one begins where the other ends, at one height for all the pieces that are set down
 *  together. */
const BELOW = new THREE.Plane(new THREE.Vector3(0, -1, 0)), ABOVE = new THREE.Plane(new THREE.Vector3(0, 1, 0));
const cutTo = (side: THREE.Plane, tone: Tone) => Object.assign(seeThrough(tone).tone.clone(), { clippingPlanes: [side] });
const PLAN = cutTo(BELOW, 'planned');
const REST = Object.fromEntries((Object.keys(TONES) as Tone[]).map((tone) => [tone, cutTo(ABOVE, tone)])) as Record<Tone, THREE.Material>;

function Pieces({ type, tone, of, rises }: Alike & { rises: boolean }) {
  const shell = useShell(type);
  const parts = useMemo((): SubMesh[] => {
    const { front, tone: whole } = seeThrough(tone), tinted = rises ? [REST[tone], PLAN] : [whole];
    return [
      { geometry: shell, material: front, renderOrder: PASS.front },
      ...tinted.map((material) => ({ geometry: shell, material, renderOrder: PASS.tone })),
    ];
  }, [shell, tone, rises]);
  const nodes = useMemo(() => of.map((ghost) => {
    const { turn, ...at } = standsAt(ghost);
    return { ...at, yaw: turn };
  }), [of]);
  return <Batch parts={parts} nodes={nodes} />;
}

/** `rising`: how far the button has been held, 0 to 1, if they are to be set down */
export default function Ghosts({ of, rising }: { of: readonly Ghost[]; rising?: number }) {
  const kinds = useMemo(() => sorted(of), [of]);
  useLayoutEffect(() => {
    if (rising === undefined || !of.length) return;
    const foot = Math.min(...of.map(({ y = 0 }) => y)), top = Math.max(...of.map(({ type, y = 0, scale = 1 }) => y + heightOfBricks(type) * scale));
    BELOW.constant = foot + (top - foot) * rising;
    ABOVE.constant = -BELOW.constant;
  }, [of, rising]);
  return kinds.map((alike) => (
    <Suspense key={`${alike.type} ${alike.tone}`} fallback={null}><Pieces {...alike} rises={rising !== undefined} /></Suspense>
  ));
}

/** how wide the frame round a piece's ground is, and how far it all lies over that (metres) */
const FRAME = 0.08, OVER = 0.07;

/** the ground that a piece takes, w by d, and a frame round it */
function plotOf(w: number, d: number): [ground: THREE.BufferGeometry, frame: THREE.BufferGeometry] {
  const square = (x: number, y: number) => [[-x, -y], [x, -y], [x, y], [-x, y]].map(([a, b]) => new THREE.Vector2(a, b));
  const frame = new THREE.Shape(square(w / 2, d / 2));
  frame.holes.push(new THREE.Path(square(w / 2 - FRAME, d / 2 - FRAME)));
  return [new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.ShapeGeometry(frame).rotateX(-Math.PI / 2)];
}

const flat = { transparent: true, depthWrite: false } as const;

function Plots({ type, tone, of }: Alike) {
  const parts = useMemo((): SubMesh[] => {
    const [w, , d] = BUILDABLE_BY_ID[type].size, [ground, frame] = plotOf(w, d), color = TONES[tone];
    return [
      { geometry: ground, material: new THREE.MeshBasicMaterial({ ...flat, color, opacity: 0.5 }) },
      // (it is to be seen through whatever stands before it)
      { geometry: frame, material: new THREE.MeshBasicMaterial({ ...flat, color, opacity: 0.9, depthTest: false }), renderOrder: PASS.marks },
    ];
  }, [type, tone]);
  useDisposeSubMeshes(parts);
  const nodes = useMemo(() => of.map(({ x, y = 0, z, rot, yaw = rot * Math.PI / 2 }) => ({ x, y: y + OVER, z, yaw, scale: 1 })), [of]);
  return <Batch parts={parts} nodes={nodes} />;
}

/** The ground each of them takes: what the rules go by (evalPlacement). So it is as large as the catalogue has it, however
 *  large the piece is on it, and where the piece has been put down, whatever the shift of its stone (standsAt). */
export function Footprints({ of }: { of: readonly Ghost[] }) {
  return useMemo(() => sorted(of), [of]).map((alike) => <Plots key={`${alike.type} ${alike.tone}`} {...alike} />);
}
