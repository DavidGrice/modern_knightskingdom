// Flags and banners in the wind, as the original game waves them.
//
// It has drawn each of its cloths in a round of drawings, to be shown one after the other, and our files of its models have
// the first of these. All of them are waves of the simplest kind: every spot of a cloth goes from one side to the other and
// back like the end of a pendulum, and its neighbour a little later, so that the wave runs from where the cloth is held to
// where it is free. Which parts of a model are cloth, and how each of them waves, tools/model-parts.py worked out from those
// drawings: it says what the table holds.
//
// Here the cloths are taken out of a model as it is loaded, into meshes of their own. What these are drawn with waves them,
// by the clock and nothing else: nobody has to do anything for them from one frame to the next.
import * as THREE from 'three';
import { takeOut, type Run } from './corners';

/** what it comes to at a spot: so much for each unit of the way along x, y and z, and so much to begin with */
type Slope = readonly [x: number, y: number, z: number, begin: number];
/** how a cloth waves (tools/model-parts.py, `cloths`) */
interface Wave {
  parts?: readonly number[];
  runs: readonly Run[];
  aside: readonly number[];
  swing: Slope;
  most: number;
  phase: Slope;
  /** its file has no drawing of it as it waves: there it is flat */
  flat?: boolean;
}

/** The war banner hangs still in the original, which put it up inside its castles. It is the one people have flying over
 *  their homestead: held along its upper edge, it goes as the original's big flags do. */
const OURS: Readonly<Record<string, readonly Wave[]>> = {
  '18_l7196300': [{ parts: [8], runs: [[3, 0, 280]], aside: [0, 0, 1], swing: [0, 0.0375, 0, 4.5], most: 4.5, phase: [0.1, 0, 0, 0], flat: true }],
};

const cloths = async (name: string): Promise<readonly Wave[]> => (
  OURS[name] ?? ((await import('./modelCloths.generated.json')).default as unknown as Record<string, readonly Wave[]>)[name] ?? []
);

/** As with all that swings, the larger a cloth is the slower: a wave four times as long takes twice the time. One that is a
 *  radian further on with each metre goes through so many rounds a minute. */
const ROUNDS = 24;

/** The wind, which is one for all: how far the hand of a clock has come that goes round once a minute. (Each cloth goes
 *  through a whole number of rounds of its own in that time, so that none jumps when the hand begins anew.) */
const wind = { get value(): number { return 2 * Math.PI * (performance.now() / 60_000 % 1); } };

const WAVING = /* glsl */`
attribute vec4 sway; // which way a corner goes, as far as it goes, and how far through its round it is where it lies (w)
attribute vec4 rise; // how much farther its neighbours go, and how far ahead its cloth is of the model's first (w)
attribute vec4 run;  // how much later they do, by as much as it goes, and how many rounds it does a minute if a metre is a unit (w)
uniform float wind;
void main() {
#ifdef USE_INSTANCING
	mat4 clothFrame = modelMatrix * instanceMatrix;
#else
	mat4 clothFrame = modelMatrix;
#endif
	float rounds = floor( run.w / sqrt( length( clothFrame[ 0 ].xyz ) ) + 0.5 );
	// (the wind comes over the land: it is at one tower a little sooner than at the next)
	float swing = sway.w + rise.w + rounds * wind + dot( clothFrame[ 3 ].xz, vec2( 0.13, 0.21 ) );
`;

/** has all that `shader` draws wave */
function wave(shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader'>): void {
  shader.uniforms.wind = wind;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', WAVING)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n\tobjectNormal = normalize( objectNormal - rise.xyz * sin( swing ) - run.xyz * cos( swing ) );')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed += sway.xyz * ( sin( swing ) - sin( sway.w ) );');
}

/* (three tells programs apart by the text of `onBeforeCompile`, and once the game is packed that is no more than a few
   letters: another material's may be the same.) */

class ClothMaterial extends THREE.MeshStandardMaterial {
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void { wave(shader); }
  override customProgramCacheKey(): string { return 'cloth'; }
}

class ClothShadow extends THREE.MeshDepthMaterial {
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void { wave(shader); }
  override customProgramCacheKey(): string { return 'cloth'; }
}

/** The flags and banners of one model that wear one material. */
class Cloth extends THREE.Mesh {
  /** (three takes for this what picture its material wears, to cut the shadow out by. It does not notice when that is
   *  another from one mesh to the next: none shares it but with its own copies) */
  override customDepthMaterial: THREE.Material = new ClothShadow({ depthPacking: THREE.RGBADepthPacking });

  override copy(source: THREE.Object3D, recursive?: boolean): this {
    super.copy(source, recursive);
    if (source instanceof Cloth) this.customDepthMaterial = source.customDepthMaterial;
    return this;
  }
}

export const isCloth = (object: THREE.Object3D): boolean => object instanceof Cloth;
/** whether `mesh` waves, be it a batch of cloths */
export const waves = (mesh: THREE.Mesh): boolean => mesh.geometry.hasAttribute('sway');

/** Has the cloths of the model `name` wave, as it comes out of its .glb file: `meshes`, one to a material. */
export async function unfurlGlb(name: string, meshes: readonly THREE.Mesh[]): Promise<void> {
  const waves = await cloths(name), wear = asCloth();
  for (const [i, mesh] of meshes.entries()) {
    const here = waves.flatMap((wave, nth) => wave.runs.filter(([of]) => of === i).map((run) => ({ wave, nth, run })));
    if (!here.length) continue;
    const cloth = new Cloth().copy(mesh, false);
    cloth.material = wear(mesh.material);
    cloth.geometry = takeOut(meshes, here.map(({ run }) => run), Object.keys(mesh.geometry.attributes));
    let first = 0;
    for (const { wave, nth, run: [, , triangles] } of here) first = unfurl(cloth.geometry, first, 3 * triangles, wave, nth);
    enclose(cloth.geometry);
    mesh.parent!.add(cloth);
  }
}

/** The same as it comes out of its .obj file: `parts`, whose names begin with their numbers. */
export async function unfurlObj(name: string, parts: readonly THREE.Mesh[]): Promise<void> {
  const waves = await cloths(name), wear = asCloth();
  for (const [nth, wave] of waves.entries()) {
    for (const part of parts.filter((one) => wave.parts?.includes(parseInt(one.name, 10)))) {
      const cloth = new Cloth().copy(part, false);
      cloth.material = wear(part.material);
      unfurl(cloth.geometry, 0, cloth.geometry.getAttribute('position').count, wave, nth);
      enclose(cloth.geometry);
      part.parent!.add(cloth);
      part.removeFromParent();
    }
  }
}

/** what the cloths of a model wear in place of its materials: those that wore one still do */
function asCloth() {
  const worn = new Map<THREE.Material, THREE.Material>();
  const wear = (material: THREE.Material): THREE.Material => {
    if (!worn.has(material)) worn.set(material, new ClothMaterial().copy(material as THREE.MeshStandardMaterial));
    return worn.get(material)!;
  };
  return (material: THREE.Material | THREE.Material[]) => (Array.isArray(material) ? material.map(wear) : wear(material));
}

/** Writes down how what is of one cloth in `geometry` is to wave, `count` corners from the `first` on. It is the model's
 *  `nth`, and does not go with the others. The answer is the first corner after it. */
function unfurl(geometry: THREE.BufferGeometry, first: number, count: number, { aside, swing, most, phase, flat }: Wave, nth: number): number {
  const { position, normal } = geometry.attributes, next = first + count;
  const [sway, rise, run] = ['sway', 'rise', 'run'].map((name) => {
    if (!geometry.getAttribute(name)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(4 * position.count), 4));
    return geometry.getAttribute(name);
  });
  const way = new THREE.Vector3().fromArray(aside), farther = new THREE.Vector3().fromArray(swing), later = new THREE.Vector3().fromArray(phase);
  const rounds = ROUNDS * Math.sqrt(later.length()), at = new THREE.Vector3(), lit = new THREE.Vector3();
  for (let i = first; i < next; i++) {
    at.fromBufferAttribute(position, i);
    const far = THREE.MathUtils.clamp(at.dot(farther) + swing[3], 0, most), begin = at.dot(later) + phase[3];
    // it has two sides, each with triangles of its own: they are lit from there
    const side = lit.fromBufferAttribute(normal, i).dot(way) < 0 ? -1 : 1, on = far < 0.99 * most ? side : 0, by = side * far;
    normal.setXYZ(i, side * way.x, side * way.y, side * way.z);
    sway.setXYZW(i, far * way.x, far * way.y, far * way.z, begin);
    rise.setXYZW(i, on * farther.x, on * farther.y, on * farther.z, 2.4 * nth);
    run.setXYZW(i, by * later.x, by * later.y, by * later.z, rounds);
    if (!flat) continue;
    at.addScaledVector(way, far * Math.sin(begin));
    position.setXYZ(i, at.x, at.y, at.z);
  }
  return next;
}

/** Has a cloth, whose corners these are, wave as one does that is `scale` times as large: whoever asks has made it that. */
export function scaleWaves(geometry: THREE.BufferGeometry, corners: readonly number[], scale: number): void {
  const { sway, run } = geometry.attributes; // (what `rise` and `run` say besides is the same for a cloth of any size)
  for (const i of corners) {
    sway.setXYZ(i, scale * sway.getX(i), scale * sway.getY(i), scale * sway.getZ(i));
    run.setW(i, run.getW(i) / Math.sqrt(scale));
  }
  enclose(geometry);
}

/** writes down what ball all of a cloth stays in, on either side */
function enclose(geometry: THREE.BufferGeometry): void {
  const { sway } = geometry.attributes, far = new THREE.Vector3();
  let farthest = 0;
  for (let i = 0; i < sway.count; i++) farthest = Math.max(farthest, far.fromBufferAttribute(sway, i).length());
  geometry.boundingBox = null;
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 2 * farthest; // from one side to the other
}
