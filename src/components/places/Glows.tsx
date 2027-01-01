'use client';
// Small round lights that hang in the air and are light and nothing else: the ones that go about on the Barrow Moor, the lanterns of
// the harbor, sparks over a fire. All of one kind are one thing for the graphics card.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { DIMMED_BY_HAZE } from '@/lib/flames';
import { useWorldFrame } from '../world/useWorldFrame';

const GLOW = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog), fog: true, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`attribute vec2 corner; attribute vec4 lamp; attribute vec3 tint; varying vec2 at; varying vec3 shine;
#include <fog_pars_vertex>
void main() {
	at = corner; shine = tint * lamp.w;
	vec4 mvPosition = modelViewMatrix * vec4( position + lamp.xyz, 1.0 );
	mvPosition.xy += corner * length( normal );
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`,
  fragmentShader: /* glsl */`varying vec2 at; varying vec3 shine;
#include <fog_pars_fragment>
void main() {
	float far = dot( at, at ), halo = max( 0.0, 1.0 - far ), core = max( 0.0, 1.0 - far * 24.0 );
	gl_FragColor = vec4( shine * ( halo * halo * halo * 0.55 + core * 1.6 ), 1.0 );
	#include <colorspace_fragment>
	${DIMMED_BY_HAZE}
}`,
});
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

export interface Glow { x: number; y: number; z: number; /** how far its halo reaches (metres) */ r: number; colour: string }

/** `of`: keep its identity as long as nothing in it changes. `now`: asked in every frame for each of them, how far it is from its place and
 *  how bright (0 to 1), written into what it is given. */
export default function Glows({ of, now }: { of: readonly Glow[]; now?: (nth: number, out: THREE.Vector4, seconds: number) => void }) {
  const t = useRef(0), glows = useMemo(() => {
    const g = new THREE.BufferGeometry(), hue = new THREE.Color(), every = <T,>(each: (glow: Glow, corner: readonly [number, number]) => T[]) => of.flatMap((glow) => CORNERS.flatMap((corner) => each(glow, corner)));
    g.setAttribute('position', new THREE.Float32BufferAttribute(every(({ x, y, z }) => [x, y, z]), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(every(({ r }) => [r, 0, 0]), 3)); // (how large it is, in the first of them)
    g.setAttribute('corner', new THREE.Float32BufferAttribute(every((_, corner) => [...corner]), 2));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(every(({ colour }) => hue.set(colour).toArray()), 3));
    g.setAttribute('lamp', new THREE.Float32BufferAttribute(every(() => [0, 0, 0, 1]), 4));
    g.setIndex(of.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)));
    g.computeBoundingSphere();
    return g;
  }, [of]);
  useEffect(() => () => glows.dispose(), [glows]);
  const lamp = useMemo(() => new THREE.Vector4(), []);
  useWorldFrame((_, dt) => {
    if (!now) return;
    t.current += dt;
    const all = glows.getAttribute('lamp') as THREE.BufferAttribute;
    of.forEach((_glow, i) => {
      now(i, lamp.set(0, 0, 0, 1), t.current);
      for (let k = 0; k < 4; k++) all.setXYZW(i * 4 + k, lamp.x, lamp.y, lamp.z, lamp.w);
    });
    all.needsUpdate = true;
  });
  return <mesh name="glows" geometry={glows} material={GLOW} frustumCulled={!now} />;
}
