'use client';
// The storm over Cedric's castle (game/storm.ts), as one sees it from anywhere in the realm: one great cloud, dark below and a little
// lighter above, that turns slowly over the valley and glows where lightning is in it; and the bolts that come down from it.
//
// It is one shape of some 3,000 triangles, and no smoke or fog of many cards: each dot of the screen is worked out once, of six looks into
// one small picture. It hides the sky and is hidden by the land.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { airHere } from '@/game/air';
import { skyLight, worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import { glowOf, lastBolt, stepStorm, STORM } from '@/game/storm';
import { storm } from '@/game/stormNow';
import { mulberry32 } from '@/lib/rng';
import { useWorldFrame } from '../world/useWorldFrame';

/** The cloud from its middle below, out over its rim and up to its middle above: how far out, as a share of STORM.across, and how high,
 *  as a share of the way from its base to its top. It is a heap, widest low down: with a rim that hung over it was a mushroom. */
const OUTLINE: readonly (readonly [out: number, up: number])[] = [
  [0, 0.1], [0.35, 0.05], [0.72, 0], [0.96, 0.04], [1.1, 0.14], [1.12, 0.27], [1.02, 0.42], [0.86, 0.56], [0.68, 0.72], [0.48, 0.86], [0.25, 0.96], [0, 1],
];
const ROUND = 72, RINGS = 22;
/** how far its side bulges out or falls back, all the way round (`a`, radians) and from below to above (`up`, 0 to 1): so no two sides of
 *  it look the same */
const bulge = (a: number, up: number): number => (
  1 + 0.13 * Math.sin(2 * a + 1.3 + 2 * up) + 0.08 * Math.sin(5 * a + 0.7 - 5 * up) + 0.055 * Math.sin(9 * a + 9 * up) + 0.03 * Math.sin(16 * a - 14 * up)
);
/** Its rings are drawn from the highest to the lowest: nothing of it writes how deep it lies, so from below one saw what is above
 *  through its floor. */
export function cloud(): THREE.LatheGeometry {
  const { across, base, top } = STORM, corners = 6;
  const side = new THREE.SplineCurve(OUTLINE.map(([out, up]) => new THREE.Vector2(out * across, base + up * (top - base)))).getPoints(RINGS);
  const shape = new THREE.LatheGeometry(side.map(({ x, y }) => new THREE.Vector2(Math.max(0.01, x), Math.min(top, Math.max(base, y)))), ROUND);
  const spots = shape.getAttribute('position');
  for (let i = 0; i < spots.count; i++) {
    const [x, y, z] = [spots.getX(i), spots.getY(i), spots.getZ(i)], more = bulge(Math.atan2(x, z), (y - base) / (top - base));
    spots.setXYZ(i, x * more, y, z * more);
  }
  shape.computeVertexNormals();
  // (its first line and its last are one, and the light must not break there)
  const faces = shape.getAttribute('normal'), last = ROUND * (RINGS + 1), both = new THREE.Vector3(), other = new THREE.Vector3();
  for (let ring = 0; ring <= RINGS; ring++) {
    both.fromBufferAttribute(faces, ring).add(other.fromBufferAttribute(faces, last + ring)).normalize();
    for (const i of [ring, last + ring]) faces.setXYZ(i, both.x, both.y, both.z);
  }
  const was = shape.getIndex()!.array, by: number[] = [];
  for (let ring = RINGS - 1; ring >= 0; ring--) {
    for (let i = 0; i < ROUND; i++) for (let k = 0; k < corners; k++) by.push(was[(i * RINGS + ring) * corners + k]);
  }
  shape.setIndex(by);
  return shape;
}

/** A picture of billows, light and dark, that repeats without a seam: rounder ones and smaller ones on them. */
const DOTS = 128;
export function billows(): THREE.DataTexture {
  const dice = mulberry32(5), dots = new Uint8Array(DOTS * DOTS), smooth = (t: number) => t * t * (3 - 2 * t);
  const sums = new Float32Array(DOTS * DOTS);
  for (const [cells, much] of [[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]]) {
    const heights = Array.from({ length: cells * cells }, dice), at = (i: number, j: number) => heights[(j % cells) * cells + (i % cells)];
    for (let y = 0; y < DOTS; y++) {
      for (let x = 0; x < DOTS; x++) {
        const u = (x / DOTS) * cells, v = (y / DOTS) * cells, i = Math.floor(u), j = Math.floor(v), a = smooth(u - i), b = smooth(v - j);
        sums[y * DOTS + x] += much * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
      }
    }
  }
  // (as much of the light as of the dark)
  sums.forEach((v, i) => { dots[i] = 255 * Math.max(0, Math.min(1, 0.5 + (v - 0.5) * 2)); });
  const picture = new THREE.DataTexture(dots, DOTS, DOTS, THREE.RedFormat);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.needsUpdate = true;
  return picture;
}

/** how fast it turns (radians a second) */
const TURNS = 0.006;
const VERTEX = /* glsl */`
varying vec3 at;
varying vec3 out_;
varying float up;
uniform float base, top;
void main() {
	at = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
	out_ = normalize( mat3( modelMatrix ) * normal );
	up = clamp( ( position.y - base ) / ( top - base ), 0.0, 1.0 );
	gl_Position = projectionMatrix * viewMatrix * vec4( at, 1.0 );
}`;
const FRAGMENT = /* glsl */`
uniform sampler2D billows;
uniform vec3 light, struck, bolt;
uniform vec2 middle;
uniform float share, glow, night, near, far, within, turned;
varying vec3 at;
varying vec3 out_;
varying float up;
void main() {
	vec3 way = at - cameraPosition;
	float off = length( way );
	way /= off;
	// where one looks along its side it thins out, and its billows eat into that: so it has no edge
	float faces = abs( dot( way, normalize( out_ ) ) );
	vec2 spot = at.xz - middle;
	mat2 turn = mat2( cos( turned ), - sin( turned ), sin( turned ), cos( turned ) );
	vec3 in_ = vec3( turn * spot, at.y * 1.5 ), side = vec3( turn * normalize( out_ ).xz, normalize( out_ ).y );
	// (the picture is laid on it from three sides, or it was drawn out into stripes on the others)
	vec3 much = side * side;
	float great = much.z * texture2D( billows, in_.xy * 0.0021 ).r + much.x * texture2D( billows, in_.yz * 0.0021 ).r + much.y * texture2D( billows, in_.xz * 0.0021 ).r;
	vec3 moved = in_ * 0.0067 + vec3( turned * 0.95493, 0.3, 0.0 );
	float small = much.z * texture2D( billows, moved.xy ).r + much.x * texture2D( billows, moved.yz ).r + much.y * texture2D( billows, moved.xz ).r;
	float thick = great * 0.62 + small * 0.38;
	float there = smoothstep( 0.12, 0.95, faces * 1.5 + ( thick - 0.5 ) * 1.1 * ( 1.0 - faces ) );
	// what is far off is lost in the haze, as the land is. But whoever stands under it sees it overhead through any fog; and from afar
	// it is darker than the haze, and comes through it a little farther than a mountain does
	float lost = smoothstep( near, far, off * 0.75 );
	lost = mix( lost, 1.0 - smoothstep( 0.12, 0.5, way.y ), within );
	vec3 colour = mix( vec3( 0.018, 0.019, 0.026 ), vec3( 0.26, 0.27, 0.31 ), thick * thick * ( 0.2 + 1.3 * up ) ) * light;
	// the fires of his camp under it, by night
	colour += vec3( 0.05, 0.009, 0.004 ) * night * ( 1.0 - up ) * thick * max( 0.0, 1.0 - length( at.xz - middle ) / 330.0 );
	// (the bolt is in the midst of it, and shines through to wherever one looks at it from)
	vec3 from = at - struck;
	from -= way * dot( from, way ) * 0.75;
	colour += bolt * glow * ( 0.25 + thick ) * exp( - dot( from, from ) / 24000.0 );
	gl_FragColor = vec4( colour, there * ( 1.0 - lost ) * share );
	#include <colorspace_fragment>
}`;

/** what it is drawn with, and what of that changes from one frame to the next */
export function stormCloud(): THREE.ShaderMaterial {
  const { x, z, base, top } = STORM;
  return new THREE.ShaderMaterial({
    uniforms: {
      billows: { value: billows() }, middle: { value: new THREE.Vector2(x, z) }, base: { value: base }, top: { value: top },
      light: { value: new THREE.Color(1, 1, 1) }, bolt: { value: new THREE.Color(0.72, 0.8, 1) }, struck: { value: new THREE.Vector3() },
      share: { value: 1 }, glow: { value: 0 }, night: { value: 0 }, near: { value: 1 }, far: { value: 2 }, within: { value: 0 }, turned: { value: 0 },
    },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false,
  });
}

/** a bolt is a ribbon of so many pieces, and so many more for the branch it has */
const PIECES = 14, BRANCH = 6;
/** Lays the ribbon of a bolt from the cloud to the ground at (x, y, z), its flat side to whoever stands at `eye`. */
export function layBolt(ribbon: THREE.BufferGeometry, { x, y, z, nth }: { x: number; y: number; z: number; nth: number }, eye: THREE.Vector3): void {
  const dice = mulberry32(nth), spots = ribbon.getAttribute('position') as THREE.BufferAttribute, off = Math.max(1, Math.hypot(x - eye.x, z - eye.z));
  const across = new THREE.Vector3((z - eye.z) / off, 0, -(x - eye.x) / off), wide = 0.35 + off * 0.0022, high = STORM.base + 25 - y;
  let corner = 0;
  const line = (from: THREE.Vector3, down: number, pieces: number, strays: number, thick: number): THREE.Vector3[] => {
    const all = [from];
    for (let i = 1; i <= pieces; i++) all.push(all[i - 1].clone().addScaledVector(across, (dice() - 0.5) * strays + (pieces === BRANCH ? strays * 0.5 : 0)).setY(from.y - (down * i) / pieces));
    // (the main one ends where it strikes)
    if (pieces === PIECES) { const wrong = new THREE.Vector3(x, y, z).sub(all[pieces]); all.forEach((at, i) => at.addScaledVector(wrong, i / pieces)); }
    for (let i = 0; i < pieces; i++) {
      const [a, b] = [i, i + 1].map((k) => thick * (1 - (0.7 * k) / pieces));
      for (const [k, side] of [[i, -a], [i, a], [i + 1, b], [i, -a], [i + 1, b], [i + 1, -b]]) {
        const { x: ax, y: ay, z: az } = all[k];
        spots.setXYZ(corner++, ax + across.x * side, ay, az + across.z * side);
      }
    }
    return all;
  };
  const main = line(new THREE.Vector3(x, y + high, z), high, PIECES, high * 0.16, wide);
  line(main[5].clone(), high * 0.32, BRANCH, high * 0.12, wide * 0.5);
  spots.needsUpdate = true;
}
export const ribbonOf = (): THREE.BufferGeometry => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * (PIECES + BRANCH)), 3));

export default function CedricsStorm() {
  const shape = useMemo(cloud, []), material = useMemo(stormCloud, []), ribbon = useMemo(ribbonOf, []);
  const mass = useRef<THREE.Mesh>(null), line = useRef<THREE.Mesh>(null), shown = useRef(0);
  const white = useMemo(() => new THREE.MeshBasicMaterial({ color: '#dfe8ff', transparent: true, fog: false, toneMapped: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), []);
  useWorldFrame((_, dt) => {
    stepStorm(dt);
    material.uniforms.turned.value = (material.uniforms.turned.value + TURNS * dt) % (2 * Math.PI);
  });
  useFrame(({ camera, scene }) => {
    if (!mass.current || !line.current) return;
    const { uniforms } = material, haze = scene.fog as THREE.Fog | null, bolt = lastBolt(), glow = bolt ? glowOf(bolt) : 0;
    const [r, g, b] = skyLight(), here = airHere(useGameStore.getState().destination);
    mass.current.visible = storm.stands > 0.01 && worldEnv.under < 0.5;
    uniforms.share.value = storm.stands;
    // (the bolt has its own light in it: that of the sky, which is struck as well, would make all of it pale)
    const dark = 1 / (1 + 2 * worldEnv.flash);
    uniforms.light.value.setRGB(r * dark, g * dark, b * dark);
    uniforms.night.value = worldEnv.night;
    uniforms.within.value = here.storm;
    uniforms.near.value = haze?.near ?? 1e5;
    uniforms.far.value = haze?.far ?? 2e5;
    uniforms.glow.value = glow * 1.3;
    if (bolt) uniforms.struck.value.set(bolt.x, STORM.base + 40, bolt.z);
    line.current.visible = !!bolt && !bolt.gentle && bolt.strength > 0.25 && glow > 0.02 && mass.current.visible;
    if (!line.current.visible || !bolt) return;
    if (shown.current !== bolt.nth) layBolt(ribbon, bolt, camera.position);
    shown.current = bolt.nth;
    const far = Math.hypot(bolt.x - camera.position.x, bolt.z - camera.position.z), fog = haze ? Math.min(1, Math.max(0, (far - haze.near) / (haze.far - haze.near))) : 0;
    // (it shines through fog in which nothing else is to be seen)
    white.opacity = Math.min(1, 1.4 * glow) * (1 - 0.75 * fog);
  });
  return (
    <>
      {/* (over the stars, and before all else that one sees through) */}
      <mesh ref={mass} name="Cedric's storm" geometry={shape} material={material} position={[STORM.x, 0, STORM.z]} renderOrder={-0.6} frustumCulled />
      <mesh ref={line} name="a bolt" geometry={ribbon} material={white} visible={false} frustumCulled={false} renderOrder={-0.5} />
    </>
  );
}
