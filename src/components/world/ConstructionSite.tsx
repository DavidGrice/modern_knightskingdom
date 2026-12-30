'use client';
// J47/J48 · What a building site looks like while it is being built.
//
// It shows the piece itself, twice over: all of it as a plan, that one sees through, so that one knows from the first day
// what is going to stand there; and in it as much of the piece as has been built, up out of the ground, course by course. That
// is cut off at a plane that rises with the work, and never squeezed or stretched: at 40% it is the bottom 40% of the
// finished piece, exactly as it will stand.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { BUILDABLE_BY_ID, heightOfBricks } from '@/game/data/buildables';
import { PEG } from '@/game/data/landBuilds';
import { isFlame } from '@/lib/flames';
import { isGlass } from '@/lib/glass';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { PASS, seeThrough } from '@/lib/seeThrough';
import { InstancedLaid } from './InstancedProps';
import { usePiece, useShell } from './Piece';

const PLAN = seeThrough('planned', true);

/** all of the piece, as it is to stand there */
function Plan({ type }: { type: string }) {
  const shell = useShell(type);
  return (
    <>
      <mesh geometry={shell} material={PLAN.front} renderOrder={PASS.front} />
      <mesh geometry={shell} material={PLAN.tone} renderOrder={PASS.tone} />
    </>
  );
}

/** As much of the piece as is built, which is all of it below `top` (in the world). Its materials are this site's own: a plane
 *  that cut off a shared one would cut off every finished piece of its kind. And the plan, which is drawn last, is hidden behind
 *  what is built by how near that is: glass has to say so here, or it would show the plan's yellow. Its
 *  torches are lit once it stands. */
function Work({ type, top }: { type: string; top: number }) {
  const piece = usePiece(type);
  const [instance, plane] = useMemo(() => {
    const copy = piece.clone(true), cut = new THREE.Plane(new THREE.Vector3(0, -1, 0));
    for (const mesh of meshesOf(copy)) {
      const own = materialsOf(mesh).map((material) => Object.assign(material.clone(), {
        clippingPlanes: [cut], clipShadows: true, visible: !isFlame(material), ...(isGlass(material) && { depthWrite: true }),
      }));
      mesh.material = Array.isArray(mesh.material) ? own : own[0];
    }
    return [copy, cut] as const;
  }, [piece]);
  useEffect(() => () => { for (const mesh of meshesOf(instance)) materialsOf(mesh).forEach((material) => material.dispose()); }, [instance]);
  plane.constant = top;
  return <primitive object={instance} />;
}

/** a peg at each corner of the ground it takes */
function Pegs({ w, d }: { w: number; d: number }) {
  const nodes = useMemo(() => [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ x: (x * w) / 2, z: (z * d) / 2, yaw: 0, scale: 1 }))), [w, d]);
  return <InstancedLaid build={PEG} nodes={nodes} frustumCulled />;
}

export default function ConstructionSite({ type, progress, ground, scale = 1 }: {
  type: string;
  /** 0..1 */
  progress: number;
  /** how high in the world the site is, and how many times as large as the catalogue has it the piece is there: what it
   *  stands in is raised and scaled by as much already, and the plane that cuts the piece off is not */
  ground: number;
  scale?: number;
}) {
  const [w, , d] = BUILDABLE_BY_ID[type].size;
  return (
    <group>
      <Plan type={type} />
      {progress > 0.005 && <Work type={type} top={ground + heightOfBricks(type) * progress * scale} />}
      <Pegs w={w} d={d} />
    </group>
  );
}
