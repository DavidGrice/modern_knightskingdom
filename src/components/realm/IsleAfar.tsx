'use client';
// The red light of the Ember Isle, low over the water in the north-east, that one sees by night from all over the realm. The isle itself is too
// far off to be drawn then: so it is drawn much nearer, as large as it looks from here, before the sky and behind every hill.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { worldEnv } from '@/game/env';
import { LOTS } from '@/game/realm/plan';
import { BRIM, PEAK } from '@/game/wilds/isle/plan';

const { x: X, z: Z } = LOTS['ember-isle'], AT = new THREE.Vector3(X + PEAK.x, BRIM + 6, Z + PEAK.z);
/** how near it is drawn at the most, from where on there is nothing of it because one sees the isle itself (metres), and how large it is */
const NEARER = 640, ITSELF = 420, R = 95;
const GLOW = new THREE.ShaderMaterial({
  uniforms: { share: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  vertexShader: 'varying vec2 at; void main() { at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: 'uniform float share; varying vec2 at; void main() { float k = max( 0.0, 1.0 - dot( at, at ) ); gl_FragColor = vec4( vec3( 1.0, 0.23, 0.05 ) * k * k * share, 1.0 ); }',
});

export default function IsleAfar() {
  const glow = useRef<THREE.Mesh>(null), way = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const mesh = glow.current;
    if (!mesh) return;
    const far = way.subVectors(AT, camera.position).length();
    GLOW.uniforms.share.value = 0.6 * worldEnv.night * (1 - 0.7 * worldEnv.rain) * Math.max(0, Math.min(1, (far - ITSELF) / 200));
    mesh.visible = GLOW.uniforms.share.value > 0.01;
    if (!mesh.visible) return;
    const near = Math.min(far, NEARER);
    mesh.position.copy(camera.position).addScaledVector(way, near / far);
    // (a little larger from far away than it would be, or nobody would see it)
    mesh.scale.setScalar(R * (near / far) ** 0.7);
    mesh.quaternion.copy(camera.quaternion);
  });
  return <mesh ref={glow} material={GLOW} visible={false} frustumCulled={false} renderOrder={-1}><planeGeometry args={[2, 2]} /></mesh>;
}
