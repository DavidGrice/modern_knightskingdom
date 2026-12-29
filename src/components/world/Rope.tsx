'use client';
// A rope that hangs between two ends, each of which may move.
import { useMemo, useRef } from 'react';
import { CylinderGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { useWorldFrame } from './useWorldFrame';

export const ROPE = new MeshStandardMaterial({ color: '#b59a63', roughness: 1 });

const PIECES = 14, THICK = 0.016;
/** one piece of it, a metre long, from the end that is given to the other */
const PIECE = new CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
const UP = new Vector3(0, 1, 0);

/** How far the middle of a rope of so many metres hangs under the straight line between its ends, `apart` from each other. */
export const sagOf = (long: number, apart: number): number => (apart >= long ? 0 : 0.43 * Math.sqrt(long * long - apart * apart));

/** `ends` is asked in every frame where the two are (as the group has it that this stands in), and answers whether there is a rope to
 *  be seen. What hangs too low lies on the ground: `floor`. */
export default function Rope({ long, ends, floor }: {
  long: number; ends: (from: Vector3, to: Vector3) => boolean; floor: (x: number, z: number) => number;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const at = useMemo(() => ({ from: new Vector3(), to: new Vector3(), a: new Vector3(), b: new Vector3(), size: new Vector3(), turn: new Quaternion(), all: new Matrix4() }), []);
  useWorldFrame(() => {
    const m = mesh.current!, { from, to, a, b, size, turn, all } = at;
    m.visible = ends(from, to);
    if (!m.visible) return;
    const sag = sagOf(long, from.distanceTo(to));
    const along = (p: Vector3, t: number) => {
      p.lerpVectors(from, to, t);
      p.y = Math.max(p.y - 4 * sag * t * (1 - t), Math.min(floor(p.x, p.z) + THICK, p.y));
    };
    along(b, 0);
    for (let i = 0; i < PIECES; i++) {
      a.copy(b);
      along(b, (i + 1) / PIECES);
      size.subVectors(b, a);
      const far = size.length() || 1e-6;
      m.setMatrixAt(i, all.compose(a, turn.setFromUnitVectors(UP, size.divideScalar(far)), size.set(THICK, far, THICK)));
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[PIECE, ROPE, PIECES]} frustumCulled={false} castShadow visible={false} />;
}
