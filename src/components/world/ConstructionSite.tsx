'use client';
// J47/J48 · What a building site looks like while it is being built.
//
// It used to be a translucent gold BOX with a solid grey BOX rising inside
// it: the same two cuboids whatever you were putting up, so a watchtower and
// a flower bed staked out identically and you could not tell what you had
// committed to until the last swing landed.
//
// Now the site shows the piece ITSELF, twice over:
//   · a wireframe of the real model — the full silhouette and facing of the
//     thing you are about to own, drawn faint so it reads as a plan;
//   · the real solid model underneath it, CLIPPED at a plane that rises with
//     the work, so the stone comes up out of the ground course by course
//     rather than a grey block inflating.
//
// The clip is a world-space plane the material honours (`localClippingEnabled`
// is switched on by the scene), which means the model is never scaled or
// distorted — at 40% built you are looking at the bottom 40% of the finished
// piece, exactly as it will stand.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { isFlame } from '@/lib/flames';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import type { PieceHeight } from '@/lib/scale';
import { useNormalizedProp } from './PropModel';

/** what the plan is drawn in, whatever the piece itself is made of */
const PLAN = new THREE.MeshStandardMaterial({
  color: '#e8c141', emissive: '#e8c141', emissiveIntensity: 0.5, wireframe: true, transparent: true, opacity: 0.34, depthWrite: false,
});

/** The real model in outline, faint, as a plan of what is to stand there. (No fire burns there yet.) */
function PlannedModel({ url, height }: { url: string; height: PieceHeight }) {
  const model = useNormalizedProp(url, height);
  const plan = useMemo(() => {
    const g = model.clone(true);
    for (const mesh of meshesOf(g)) {
      mesh.visible = !isFlame(mesh.material);
      mesh.material = PLAN;
      mesh.castShadow = mesh.receiveShadow = false;
    }
    return g;
  }, [model]);
  return <primitive object={plan} />;
}

/**
 * The real model, cut off at `topY` (world space) so it appears to rise.
 * Materials are cloned per site — `useNormalizedProp` shares them between
 * every instance of a model, and a clip plane set on a shared material would
 * slice every finished building of the same type as well.
 */
function RisingModel({ url, height, topY }: { url: string; height: PieceHeight; topY: number }) {
  const model = useNormalizedProp(url, height);
  const gl = useThree((s) => s.gl);
  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, -1, 0), 0));

  // world-space clipping has to be enabled once on the renderer; harmless to
  // re-assert, and doing it here keeps the requirement next to its only user
  useEffect(() => { gl.localClippingEnabled = true; }, [gl]);

  const instance = useMemo(() => {
    const g = model.clone(true);
    for (const mesh of meshesOf(g)) {
      const mats = materialsOf(mesh).map((m) => {
        const c = m.clone();
        c.clippingPlanes = [plane.current];
        c.clipShadows = true;
        return c;
      });
      mesh.material = mats.length === 1 ? mats[0] : mats;
    }
    return g;
  }, [model]);

  // the plane keeps everything BELOW topY: with normal (0,-1,0) a point is
  // kept where -y + constant >= 0, i.e. y <= constant
  plane.current.constant = topY;

  return <primitive object={instance} />;
}

export default function ConstructionSiteModel({
  url, size, progress, worldY, scale = 1,
}: {
  url: string;
  size: [w: number, h: PieceHeight, d: number];
  /** 0..1 */
  progress: number;
  /** the site's own base height in world space, which the clip plane is measured from */
  worldY: number;
  /** Wave 51 (C6) · freeform's per-instance visual size (PlacedBuilding.scale)
   *  — Buildings.tsx's own caller wraps this whole component in a scaled
   *  parent group, which correctly grows the WIREFRAME (unclipped) and the
   *  stakes for free. The RISING solid model's clip plane can't ride along
   *  the same way: Three.js's `clippingPlanes` are genuine world-space
   *  planes, never transformed by an object's own (or its parent's) local
   *  matrix — so `topY` below has to fold `scale` in by hand, or a site
   *  scaled up would finish "rising" at the catalogue's UNSCALED height and
   *  sit with its own top permanently clipped off once actually built. */
  scale?: number;
}) {
  const [w, h, d] = size;
  return (
    <group>
      {/* the plan: the real shape, in outline */}
      <PlannedModel url={url} height={h} />
      {/* the work: the real piece, rising out of the ground */}
      {progress > 0.005 && (
        <RisingModel url={url} height={h} topY={worldY + h * progress * scale} />
      )}
      {/* surveyor's stakes, so an unstarted site still reads as claimed ground */}
      <SurveyorStakes w={w} d={d} />
    </group>
  );
}

/** A surveyor's stake at each corner of a `w` × `d` footprint — an unstarted site still reads as claimed ground. The
 *  model site above and Buildings.tsx's site for a primitive piece both stake out with it. */
export function SurveyorStakes({ w, d }: { w: number; d: number }) {
  const stakes: [number, number][] = [
    [-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2],
  ];
  return (
    <>
      {stakes.map(([px, pz], i) => (
        <mesh key={i} position={[px, 0.3, pz]} castShadow>
          <cylinderGeometry args={[0.035, 0.05, 0.6, 5]} />
          <meshStandardMaterial color="#8a6234" roughness={1} />
        </mesh>
      ))}
    </>
  );
}
