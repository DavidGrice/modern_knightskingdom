// Fire, as the original game plays it: a strip of 32 small drawings of a flame, on black, one shown after the other on a
// flat piece that is always turned to whoever looks.
//
// The torches on the original's castles, carts and engines have such a piece each, which wears the strip (picture 10) and
// shows its first drawing. Drawn like any other face of a model it is a black card with a flame on it. Drawn with the
// material of this file it is a fire: its light is added to what is behind it, so that black is nothing, the drawings
// follow each other, and it turns about its own length to face the camera. The game's own fires, on its torches and in
// its hearths, are made of the same (components/world/LabFlame.tsx).
import * as THREE from 'three';
import { memoFor } from './memo';
import { pictureOn } from './modelPictures';

/** the strip, as the original numbers its pictures */
const FLAME = 10;
const DRAWINGS = 32;
const DRAWINGS_A_SECOND = 15;

/** the drawing that is shown now, and how far it is through: for all fires alike */
const now = { value: 0 };

/* The attribute `flame` of a corner: how far it lies (xyz) from the line up the middle of its flame, about which the
   flame turns, and which of its model's flames that is, counted from 0 (w), so that they do not flicker as one. */

const FACING = /* glsl */`
#ifdef USE_INSTANCING
	mat4 flameFrame = modelViewMatrix * instanceMatrix;
#else
	mat4 flameFrame = modelViewMatrix;
#endif
	vec4 mvPosition = flameFrame * vec4( transformed - flame.xyz, 1.0 );
	vec3 flameEdge = mat3( flameFrame ) * flame.xyz;
	vec3 flameAcross = cross( mat3( flameFrame ) * cross( normal, flame.xyz ), isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : - mvPosition.xyz );
	float flameSeen = length( flameAcross ); // nothing, where one looks straight down on it
	mvPosition.xyz += flameSeen > 0.0 ? flameAcross * length( flameEdge ) / flameSeen : flameEdge;
	gl_Position = projectionMatrix * mvPosition;
`;

const PLAYING = /* glsl */`
#include <uv_vertex>
#ifdef USE_MAP
#ifdef USE_INSTANCING
	vec3 flamePlace = ( modelMatrix * instanceMatrix )[ 3 ].xyz;
#else
	vec3 flamePlace = modelMatrix[ 3 ].xyz;
#endif
	// (a torch and the next one, and two of one model, are each at a drawing of their own)
	float flameAt = flame.w * 11.0;
#ifndef CARRIED
	flameAt += dot( flamePlace.xz, vec2( 3.7, 5.3 ) );
#endif
	vMapUv.x += floor( mod( flameNow + flameAt, ${DRAWINGS}.0 ) ) / ${DRAWINGS}.0;
#endif
`;

/** Haze dims what is made of light. It adds no light of its own to it: that would show the black card again, the paler the
 *  further off. */
export const DIMMED_BY_HAZE = THREE.ShaderChunk.fog_fragment.replace('fogColor', 'vec3( 0.0 )');

export class FlameMaterial extends THREE.MeshBasicMaterial {
  /** What `Material.clone` makes it with, and then copies the rest into it. `carried`: for a fire that goes from place to place
   *  (its drawings would follow each other the faster or the slower, or backward, as it went). */
  constructor(map: THREE.Texture | null = null, opacity = 1, carried = false) {
    super({ map, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    if (carried) this.defines = { CARRIED: '' };
  }

  override onBeforeCompile(shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader' | 'fragmentShader'>): void {
    shader.uniforms.flameNow = now;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec4 flame;\nuniform float flameNow;\nvoid main() {')
      .replace('#include <uv_vertex>', PLAYING)
      .replace('#include <project_vertex>', FACING);
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', DIMMED_BY_HAZE);
  }

  override onBeforeRender(): void {
    now.value = (performance.now() / 1000 * DRAWINGS_A_SECOND) % DRAWINGS;
  }
}

export const isFlame = (material: THREE.Material | THREE.Material[]): boolean => material instanceof FlameMaterial;

/** Sets the fires of `meshes`, a model, alight. */
export function lightFlames(meshes: readonly THREE.Mesh[]): void {
  const lit = new Map<THREE.Material, FlameMaterial>();
  let flames = 0;
  const light = (material: THREE.Material): THREE.Material => {
    if (pictureOn(material) !== FLAME) return material;
    if (!lit.has(material)) lit.set(material, new FlameMaterial((material as THREE.MeshStandardMaterial).map, material.opacity));
    return lit.get(material)!;
  };
  for (const mesh of meshes) {
    const { geometry, material } = mesh;
    if (!Array.isArray(material)) {
      mesh.material = light(material);
      if (isFlame(mesh.material)) flames += setTurning(geometry, 0, geometry.getAttribute('position').count, flames);
      continue;
    }
    const materials = mesh.material = material.map(light);
    for (const { start, count, materialIndex = 0 } of geometry.groups) {
      if (isFlame(materials[materialIndex])) flames += setTurning(geometry, start, start + count, flames);
    }
  }
}

/** Has the flames of `geometry` from its `from`th corner to the one before its `to`th turn, each about the line up its
 *  middle. Each is a rectangle, two triangles, and shows an upright piece of the strip. `before` of the model's flames
 *  have been told so already; the answer is how many this told. */
export function setTurning(geometry: THREE.BufferGeometry, from: number, to: number, before = 0): number {
  const { position, uv } = geometry.attributes, corner = new THREE.Vector3(), half = new THREE.Vector3();
  if (!geometry.getAttribute('flame')) geometry.setAttribute('flame', new THREE.BufferAttribute(new Float32Array(4 * position.count), 4));
  const flame = geometry.getAttribute('flame');
  for (let i = from; i + 6 <= to; i += 6) {
    const corners = [0, 1, 2, 3, 4, 5].map((k) => i + k);
    const left = corners.reduce((a, b) => (uv.getX(b) < uv.getX(a) ? b : a));
    // the one across from it, at the same height of the picture
    const right = corners.find((c) => Math.abs(uv.getY(c) - uv.getY(left)) < 1e-4 && uv.getX(c) - uv.getX(left) > 1e-4);
    if (right === undefined) continue;
    half.fromBufferAttribute(position, right).sub(corner.fromBufferAttribute(position, left)).divideScalar(2);
    const middle = (uv.getX(left) + uv.getX(right)) / 2;
    for (const c of corners) {
      const side = uv.getX(c) < middle ? -1 : 1;
      flame.setXYZW(c, side * half.x, side * half.y, side * half.z, before + (i - from) / 6);
    }
  }
  return (to - from) / 6;
}

/** The flames of `geometry`: where the middle of each is, and how tall it is, in the geometry's own frame. */
export const flamesOf = memoFor((geometry: THREE.BufferGeometry): { at: THREE.Vector3; tall: number }[] => {
  const { position, flame } = geometry.attributes, corner = new THREE.Vector3(), aside = new THREE.Vector3(), rooms = new Map<number, THREE.Box3>();
  for (let i = 0; i < (flame?.count ?? 0); i++) {
    if (aside.fromBufferAttribute(flame, i).lengthSq() === 0) continue; // (this is no flame's)
    const which = flame.getW(i), room = rooms.get(which) ?? new THREE.Box3();
    rooms.set(which, room.expandByPoint(corner.fromBufferAttribute(position, i).sub(aside)));
  }
  // (what is drawn as two crossed cards is one flame)
  const flames: { at: THREE.Vector3; tall: number }[] = [];
  for (const room of rooms.values()) {
    const at = room.getCenter(new THREE.Vector3()), tall = room.getSize(aside).length();
    if (!flames.some((one) => one.at.distanceTo(at) < Math.max(tall, one.tall) / 4)) flames.push({ at, tall });
  }
  return flames;
});
