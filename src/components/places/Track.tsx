'use client';
// A way trodden over the land, as broad as two carts: a strip that lies on the ground, too thin to be felt.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '@/lib/rng';

/** what it is trodden of: earth, darker in the two ruts and where the grass begins */
const EARTH = new THREE.Color('#b99c63'), RUT = new THREE.Color('#9c8050'), VERGE = new THREE.Color('#8f9a45');
/** how long the pieces are that it bends in (metres), and how many it has across */
const STEP = 1.5, ACROSS = 12;

/** `middle`: where it goes, so many metres from its beginning; `heightAt`: how high the land is at a spot; `broad`: how far it
 *  reaches to each side of its middle (metres) */
export default function Track({ middle, long, heightAt, broad = 2.9 }: {
  middle: (along: number) => [x: number, z: number]; long: number; heightAt: (x: number, z: number) => number; broad?: number;
}) {
  const road = useMemo(() => {
    const along = Math.floor(long / STEP), rnd = mulberry32(3);
    const g = new THREE.PlaneGeometry(1, 1, ACROSS, along), at = g.getAttribute('position'), hue = new THREE.Color(), colours: number[] = [];
    for (let row = 0, i = 0; row <= along; row++) {
      const [mx, mz] = middle(row * STEP), [nx, nz] = middle(row * STEP + 0.1), far = Math.hypot(nx - mx, nz - mz), edges = [0, 1].map(() => 0.88 + rnd() * 0.3);
      for (let k = 0; k <= ACROSS; k++, i++) {
        const u = k / ACROSS * 2 - 1, aside = u * broad * edges[u < 0 ? 0 : 1], x = mx + (nz - mz) / far * aside, z = mz - (nx - mx) / far * aside;
        at.setXYZ(i, x, heightAt(x, z) + 0.04, z);
        const rut = Math.max(0, 1 - Math.abs(Math.abs(u) - 0.42) / 0.17), verge = THREE.MathUtils.smoothstep(Math.abs(u), 0.75, 1);
        hue.copy(EARTH).lerp(RUT, rut * 0.8 + rnd() * 0.2).lerp(VERGE, verge * 0.8).toArray(colours, i * 3);
      }
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }, [middle, long, heightAt, broad]);
  useEffect(() => () => road.dispose(), [road]);
  return <mesh geometry={road} receiveShadow><meshLambertMaterial vertexColors polygonOffset polygonOffsetFactor={-2} side={THREE.DoubleSide} /></mesh>;
}
