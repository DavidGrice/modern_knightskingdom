// A ladder of wood: two rails and as many rungs as it takes.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const WOOD = new THREE.MeshStandardMaterial({ color: '#5d3d20', roughness: 0.9 });
/** how far apart the rails are, and how thick; how far apart the rungs are, and how thick (metres) */
const WIDE = 0.62, RAIL = 0.09, RISE = 0.34, RUNG = 0.06;

/** a ladder so high, its foot at the origin */
function ladderGeometry(height: number): THREE.BufferGeometry {
  const rail = (side: number) => new THREE.BoxGeometry(RAIL, height, RAIL).translate((side * WIDE) / 2, height / 2, 0);
  const rungs = Array.from({ length: Math.floor((height - RUNG) / RISE) }, (_, i) => (
    new THREE.BoxGeometry(WIDE, RUNG, RUNG).translate(0, (i + 1) * RISE, 0)
  ));
  return mergeGeometries([rail(-1), rail(1), ...rungs]);
}

/** ...so many metres high, its foot at the origin and its rungs to +z */
export default function Ladder({ height }: { height: number }) {
  const geometry = useMemo(() => ladderGeometry(height), [height]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={WOOD} castShadow receiveShadow />;
}
