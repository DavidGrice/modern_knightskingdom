// The shadows that lamps throw (lib/lamps.ts), which also keep their light on their own side of a wall.
//
// A few of the lamps have a row each of one shadow map: all that stands in their light, seen from where they are, in six squares
// for the six ways there are to look. three's own machinery draws them, so everything throws the shadow there that it throws
// in the sun. Six times the whole world for each torch would be far too much, though. So a row is drawn anew only every so
// often (lib/shining.ts says when), and only from what stands near its lamp, be it a few bricks of a wall of thousands.
import * as THREE from 'three';
import { waves } from './cloth';
import { LOOKS, shadowDepths, SHADOW_DOTS, SHADOW_MARGIN, SHADOW_NEAR, SHADOW_ROWS } from './lamps';
import { materialsOf } from './meshesOf';

/** What is larger than this from its middle to its edge and has no shine to it, which alone the landscapes have not
 *  (lib/landscape.ts), is the land itself: it stops no light that would be missed, and is most of what there is to draw
 *  (metres). The walls of a castle are as large, for all that is of one color there is one mesh. */
const LAND = 60;
const isLand = (mesh: THREE.Mesh, radius: number): boolean => (
  radius >= LAND && !(mesh as THREE.InstancedMesh).isInstancedMesh && materialsOf(mesh).every((material) => (material as THREE.MeshLambertMaterial).isMeshLambertMaterial)
);

/** One row of the map, with all that three asks the shadows of a light. (It has a class of its own for that, which it gives
 *  nobody.) */
export class Row {
  readonly camera = new THREE.PerspectiveCamera(2 * THREE.MathUtils.RAD2DEG * Math.atan(SHADOW_MARGIN), 1, SHADOW_NEAR, 10);
  readonly mapSize = new THREE.Vector2(SHADOW_DOTS, SHADOW_DOTS);
  readonly autoUpdate = true;
  private readonly squares: THREE.Vector4[];
  private readonly sight = new THREE.Frustum();

  constructor(readonly map: THREE.WebGLRenderTarget, row: number) {
    this.squares = LOOKS.map((_, i) => new THREE.Vector4(i, row, 1, 1));
  }

  getFrameExtents(): THREE.Vector2 { return EXTENT; }
  getViewportCount(): number { return LOOKS.length; }
  getViewport(i: number): THREE.Vector4 { return this.squares[i]; }
  getFrustum(): THREE.Frustum { return this.sight; }

  /** (called for each of the squares in turn, before it is drawn) */
  updateMatrices(light: THREE.Object3D, i: number): void {
    const { camera } = this, [toward, right, up] = LOOKS[i];
    camera.matrixWorld.makeBasis(right, up, _back.copy(toward).negate()).copyPosition(light.matrixWorld);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this.sight.setFromProjectionMatrix(_seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }
}
const EXTENT = new THREE.Vector2(LOOKS.length, SHADOW_ROWS), _back = new THREE.Vector3(), _seen = new THREE.Matrix4();

const sphere = new THREE.Sphere();
/** the sphere that `mesh` lies in, in the world (scratch) */
export function roomOf(mesh: THREE.Mesh): THREE.Sphere {
  const own = mesh as THREE.InstancedMesh; // (a batch, and a mesh with bones, know it themselves)
  if (own.boundingSphere === null) own.computeBoundingSphere();
  if (!own.boundingSphere && !mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  return sphere.copy(own.boundingSphere ?? mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
}

/** Whether `mesh`, which casts shadows, stands in the light of a lamp there, and is to throw its shadow in it. A flag is not:
 *  it waves all the time, and would do so in the shadow of where it was a moment ago. */
export function standsIn(mesh: THREE.Mesh, at: Readonly<THREE.Vector3>, reach: number): boolean {
  const { center, radius } = roomOf(mesh);
  return center.distanceTo(at) < reach + radius && !isLand(mesh, radius) && !waves(mesh);
}

/** What of something large stands in a lamp's light, in a mesh of its own. */
abstract class Picked<M extends THREE.Mesh> {
  /** what is drawn for all of it, or null where none of it is in the light */
  mesh: M | null = null;
  /** how all of it, and the lamp, were as this was last picked out */
  private readonly was = { shape: null as THREE.BufferGeometry | null, state: '', reach: 0, at: new THREE.Vector3(), world: new THREE.Matrix4() };

  /** `step`: how far the lamp goes before it is picked out anew (metres) */
  constructor(protected readonly all: M, private readonly step: number) {}

  /** ...picked out anew if all of it has changed since, or the lamp has gone a step */
  pick(at: Readonly<THREE.Vector3>, reach: number): M | null {
    const { all, was, step } = this, { geometry, matrixWorld } = all, state = this.state();
    if (was.shape !== geometry) this.dispose();
    else if (was.state === state && was.reach === reach && was.at.distanceTo(at) < step && was.world.equals(matrixWorld)) return this.mesh;
    Object.assign(was, { shape: geometry, state, reach });
    was.at.copy(at);
    was.world.copy(matrixWorld);
    // (in its own measure, along whichever of its sides that is the most)
    const [a, b, c] = [0, 1, 2].map((side) => _side.setFromMatrixColumn(matrixWorld, side).length());
    this.choose(_spot.copy(at).applyMatrix4(_seen.copy(matrixWorld).invert()), (reach + step) / Math.min(a, b, c));
    if (this.mesh) {
      this.mesh.material = all.material;
      this.mesh.customDepthMaterial = all.customDepthMaterial;
      this.mesh.matrixWorld.copy(matrixWorld);
    }
    return this.mesh;
  }

  /** another whenever something in it is */
  protected abstract state(): string;
  /** makes `mesh` of what is `within` so much of the lamp, all in its own measure */
  protected abstract choose(lamp: Readonly<THREE.Vector3>, within: number): void;
  abstract dispose(): void;
}
const _spot = new THREE.Vector3(), _side = new THREE.Vector3();

/** As many of a batch as that is: a mine has bricks by the ten thousand, and a torch in it lights a few hundred. */
export class Few extends Picked<THREE.InstancedMesh> {
  constructor(all: THREE.InstancedMesh) { super(all, 0.5); }

  protected state(): string { return `${this.all.instanceMatrix.version} ${this.all.count}`; }

  protected choose(lamp: Readonly<THREE.Vector3>, within: number): void {
    const { all } = this, { geometry, instanceMatrix: { array }, count } = all, picked: number[] = [];
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { center: { x, y, z }, radius } = geometry.boundingSphere!;
    for (let i = 0, k = 0; i < count; i++, k += 16) {
      const dx = array[k] * x + array[k + 4] * y + array[k + 8] * z + array[k + 12] - lamp.x;
      const dy = array[k + 1] * x + array[k + 5] * y + array[k + 9] * z + array[k + 13] - lamp.y;
      const dz = array[k + 2] * x + array[k + 6] * y + array[k + 10] * z + array[k + 14] - lamp.z;
      const wide = Math.sqrt(Math.max(array[k] ** 2 + array[k + 1] ** 2 + array[k + 2] ** 2, array[k + 4] ** 2 + array[k + 5] ** 2 + array[k + 6] ** 2, array[k + 8] ** 2 + array[k + 9] ** 2 + array[k + 10] ** 2));
      if (dx * dx + dy * dy + dz * dz < (within + radius * wide) ** 2) picked.push(k);
    }
    if (!picked.length || (this.mesh && this.mesh.instanceMatrix.count < picked.length)) this.dispose();
    if (!picked.length) return;
    const room = Math.ceil(picked.length * 1.25), few = this.mesh ??= Object.assign(new THREE.InstancedMesh(geometry, all.material, room), {
      castShadow: true,
      // (A shadow has no color. But batches with colors and those without are drawn by different programs, and to make the
      // other one stops the game for a moment.)
      instanceColor: all.instanceColor && new THREE.InstancedBufferAttribute(new Float32Array(3 * room), 3),
    });
    few.count = picked.length;
    picked.forEach((from, i) => few.instanceMatrix.array.set(array.subarray(from, from + 16), 16 * i));
    few.instanceMatrix.needsUpdate = true;
    few.computeBoundingSphere();
  }

  dispose(): void {
    this.mesh?.dispose();
    this.mesh = null;
  }
}

/** The faces near the lamp of something as large as a castle, of which all that is of one color is one mesh. */
export class Faces extends Picked<THREE.Mesh> {
  constructor(all: THREE.Mesh) { super(all, 3); }

  protected state(): string { return `${this.all.geometry.index?.version} ${(this.all.geometry.attributes.position as THREE.BufferAttribute).version}`; }

  protected choose(lamp: Readonly<THREE.Vector3>, within: number): void {
    this.dispose();
    const { index, attributes } = this.all.geometry, { position } = attributes, picked: number[] = [];
    const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], middle = new THREE.Vector3();
    for (let i = 0; i < (index ?? position).count; i += 3) {
      const those = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      corner.forEach((at, k) => at.fromBufferAttribute(position, those[k]));
      middle.copy(corner[0]).add(corner[1]).add(corner[2]).divideScalar(3);
      const wide = Math.sqrt(Math.max(...corner.map((at) => at.distanceToSquared(middle))));
      if (middle.distanceToSquared(lamp) < (within + wide) ** 2) picked.push(...those);
    }
    if (!picked.length) return;
    const shape = new THREE.BufferGeometry().setIndex(picked);
    shape.attributes = { ...attributes }; // (the same corners, so nothing but the list of faces goes to the card)
    this.mesh = Object.assign(new THREE.Mesh(shape, this.all.material), { castShadow: true, frustumCulled: false });
  }

  dispose(): void {
    if (!this.mesh) return;
    this.mesh.geometry.attributes = {}; // (these are not its own, and still needed)
    this.mesh.geometry.dispose();
    this.mesh = null;
  }
}

/** a batch of fewer than this, and what is smaller from its middle to its edge (metres), is drawn as it is */
const MANY = 24, LARGE = 20;
/** what picks out of `mesh` what stands near a lamp, or null if it is drawn as it is */
function pickerOf(mesh: THREE.Mesh): Few | Faces | null {
  const batch = mesh as THREE.InstancedMesh;
  if (!batch.isInstancedMesh) return roomOf(mesh).radius < LARGE || Array.isArray(mesh.material) ? null : new Faces(mesh);
  // (not where its shape, too, says something about each of the batch)
  const told = Object.values(mesh.geometry.attributes).some((attribute) => (attribute as THREE.InstancedBufferAttribute).isInstancedBufferAttribute);
  return batch.count < MANY || told ? null : new Few(batch);
}

export class LampShadows {
  private readonly map = new THREE.WebGLRenderTarget(LOOKS.length * SHADOW_DOTS, SHADOW_ROWS * SHADOW_DOTS, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, stencilBuffer: false, depthTexture: shadowDepths,
  });
  private readonly rows = Array.from({ length: SHADOW_ROWS }, (_, row) => new Row(this.map, row));
  /** by its row, what of each large thing stands near its lamp (null: it is drawn as it is) */
  private readonly picked = this.rows.map(() => new Map<THREE.Mesh, Few | Faces | null>());
  /** what three is to draw the shadows of */
  private readonly light = Object.assign(new THREE.Object3D(), { shadow: this.rows[0] });
  /** ...and a world with nothing in it but what stands near that */
  private readonly about = new THREE.Scene();

  constructor() {
    // (it was one dot large until now, and a picture that the card has is as large for good as it was at first)
    shadowDepths.dispose();
    shadowDepths.image.width = this.map.width;
    shadowDepths.image.height = this.map.height;
    shadowDepths.needsUpdate = true;
  }

  /** Draws the shadows that `near` throws in the light of a lamp there, in a row of the map. To be called while three draws its
   *  own shadows: `draw` is what does that. */
  draw(draw: THREE.WebGLShadowMap['render'], row: number, at: Readonly<THREE.Vector3>, reach: number, near: readonly THREE.Mesh[], camera: THREE.Camera): void {
    const shadow = this.rows[row];
    if (shadow.camera.far !== reach) {
      shadow.camera.far = reach;
      shadow.camera.updateProjectionMatrix();
    }
    this.light.matrixWorld.makeTranslation(at);
    this.light.shadow = shadow;
    // (each is wiped before it is drawn, and the others are to stay as they are)
    this.map.scissorTest = true;
    this.map.scissor.set(0, row * SHADOW_DOTS, this.map.width, SHADOW_DOTS);
    this.about.children = this.pickedOf(near, this.picked[row], at, reach);
    draw([this.light as unknown as THREE.Light], this.about, camera);
    this.about.children = [];
  }

  private pickedOf(near: readonly THREE.Mesh[], picked: Map<THREE.Mesh, Few | Faces | null>, at: Readonly<THREE.Vector3>, reach: number): THREE.Mesh[] {
    const still = new Set(near);
    for (const [mesh, some] of picked) if (!still.has(mesh)) { some?.dispose(); picked.delete(mesh); }
    return near.flatMap((mesh) => {
      if (!picked.has(mesh)) picked.set(mesh, pickerOf(mesh));
      const some = picked.get(mesh);
      return some ? some.pick(at, reach) ?? [] : mesh;
    });
  }

  dispose(): void {
    this.map.dispose();
    for (const row of this.picked) for (const some of row.values()) some?.dispose();
  }
}
