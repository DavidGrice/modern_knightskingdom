'use client';
// Crystals of the four jewels, as they stand in the rock: six-sided, and lit from within, so that one finds them in the dark.
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Stone } from '@/game/crafting/jewels';
import type { Crystal } from '@/game/deeps/plan';
import { groupBy } from '@/lib/groupBy';
import { mulberry32 } from '@/lib/rng';

/** the colour of each, and how much light it gives of its own */
export const COLOURS: Readonly<Record<Stone, string>> = { ruby: '#e8142c', sapphire: '#1f5cff', emerald: '#13b356', diamond: '#cfeaff' };

/** one crystal, 1 metre high and 1 thick at its middle, its foot at 0: a prism that widens a little, and its point */
const SHAPE = (() => {
  const point = 0.26, side = new THREE.CylinderGeometry(1, 0.82, 1 - point, 6, 1, true).translate(0, (1 - point) / 2, 0);
  const tip = new THREE.ConeGeometry(1, point, 6, 1, true).translate(0, 1 - point / 2, 0), shape = mergeGeometries([side, tip])!.toNonIndexed();
  shape.computeVertexNormals(); // (flat sides, as it is cut)
  // no two sides are as bright, and it is the brighter the nearer to its point
  const at = shape.getAttribute('position'), rnd = mulberry32(7), shades: number[] = [];
  for (let i = 0; i < at.count; i += 3) {
    const side = 0.62 + rnd() * 0.75;
    for (let k = i; k < i + 3; k++) { const shade = side * (0.55 + 0.6 * at.getY(k)); shades.push(shade, shade, shade); }
  }
  return shape.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
})();

/** what shines of itself is as bright from side to side as the rest of it */
class CrystalMaterial extends THREE.MeshStandardMaterial {
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;');
  }
}
const MADE_OF = Object.fromEntries(Object.entries(COLOURS).map(([jewel, colour]) => [jewel, new CrystalMaterial({
  vertexColors: true, color: colour, emissive: colour, emissiveIntensity: jewel === 'diamond' ? 0.3 : 0.55, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.86, side: THREE.DoubleSide,
})])) as unknown as Record<Stone, THREE.Material>;

const _up = new THREE.Vector3(0, 1, 0), _to = new THREE.Vector3(), _turn = new THREE.Quaternion(), _spin = new THREE.Quaternion();

function OfOneKind({ jewel, of }: { jewel: Stone; of: readonly Crystal[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = mesh.current!;
    of.forEach(({ x, y, z, high, r, lean, way }, i) => {
      const down = lean * Math.PI / 2;
      _turn.setFromUnitVectors(_up, _to.set(Math.cos(way) * Math.sin(down), Math.cos(down), Math.sin(way) * Math.sin(down)));
      m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _turn.multiply(_spin.setFromAxisAngle(_up, way * 3)), new THREE.Vector3(r, high, r)));
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [of]);
  // (nearly solid as they are, they come before all that is seen through and says nothing of how near it is, as heaps of jewels do:
  // or they were drawn over what lies before them)
  return <instancedMesh ref={mesh} args={[SHAPE, MADE_OF[jewel], of.length]} renderOrder={-1} castShadow receiveShadow dispose={null} />;
}

export default function Crystals({ of }: { of: readonly Crystal[] }) {
  const kinds = useMemo(() => [...groupBy(of, ({ jewel }) => jewel)], [of]);
  return <>{kinds.map(([jewel, some]) => <OfOneKind key={jewel} jewel={jewel} of={some} />)}</>;
}
