'use client';
// Many lights, of which only the nearest shine: every lamp there is costs something on every dot of the picture, however far
// off it is. A few of them go from one spot to the next with whoever looks. Before one leaves a spot it has faded there, so
// that nobody sees it go.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/** a spot that light comes from: how bright it is, how far it reaches (metres), and whether it wavers as a fire does */
export interface Light { x: number; y: number; z: number; colour: string; bright: number; reach: number; fire?: boolean }

const _eye = new THREE.Vector3();

/** `of`: keep its identity while nothing in it changes. `most` of them shine at once. */
export default function NearLights({ of, most = 6 }: { of: readonly Light[]; most?: number }) {
  const lamps = useRef<(THREE.PointLight | null)[]>([]), clock = useRef(0);
  const spots = useMemo(() => of.map((light, i) => ({ light, i, far: 0 })), [of]);
  useFrame(({ camera }, dt) => {
    const [first] = lamps.current;
    if (!first) return;
    clock.current += Math.min(dt, 0.05);
    first.parent!.worldToLocal(camera.getWorldPosition(_eye));
    for (const spot of spots) spot.far = Math.hypot(spot.light.x - _eye.x, spot.light.y - _eye.y, spot.light.z - _eye.z);
    const near = [...spots].sort((a, b) => a.far - b.far), next = near[most]?.far ?? Infinity;
    lamps.current.forEach((lamp, k) => {
      if (!lamp) return;
      const spot = near[k];
      if (!spot) { lamp.intensity = 0; return; }
      const { light: { x, y, z, colour, bright, reach, fire }, i, far } = spot, t = clock.current + i * 1.7;
      lamp.position.set(x, y, z);
      lamp.color.set(colour);
      lamp.distance = reach;
      const wavers = fire ? 0.86 + Math.sin(t * 9) * 0.1 + Math.sin(t * 5.1) * 0.06 : 1;
      lamp.intensity = bright * wavers * (next === Infinity ? 1 : 1 - THREE.MathUtils.smoothstep(far, next * 0.7, next));
    });
  });
  return <>{Array.from({ length: most }, (_, i) => <pointLight key={i} ref={(lamp) => { lamps.current[i] = lamp; }} intensity={0} decay={2} />)}</>;
}
