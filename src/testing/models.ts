// The original's models, for a test: their files are not on the machine that runs the tests. In place of one there is a block
// as large as it is (game/data/modelSizes.ts), or if anything moves on it (lib/movingParts.ts), as much of it as is known
// from that: each such thing is where the model has it, and there is a speck of it to be seen. Whatever draws a model draws
// this then:
//
//   vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
import * as THREE from 'three';
import { fileOf, measured } from '@/game/data/modelSizes';
import { meshesOf } from '@/lib/meshesOf';
import { modelName } from '@/lib/modelName';
import { fileIn, movingPartsOf, namedBy, takeApart, type InFile, type MovingPart, type MovingParts } from '@/lib/movingParts';

const all = (parts: readonly MovingPart[]): MovingPart[] => parts.flatMap((part) => [part, ...all(part.carries ?? [])]);

const mesh = (corners: number[]): THREE.Mesh => {
  const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  shape.computeVertexNormals();
  return new THREE.Mesh(shape, new THREE.MeshStandardMaterial());
};

/** the meshes of a model on which something moves, as they are in its file: as many as its table speaks of, and one that
 *  reaches from one end of it to the other */
function specks({ foot: [x, y, z], size: [w, h, d], moves }: MovingParts): THREE.Mesh[] {
  /** the corners of the triangles of each of them */
  const corners: number[][] = [];
  const speck = ([px, py, pz]: InFile) => [px, py, pz, px + 0.1, py, pz, px, py, pz + 0.1];
  for (const { runs, about } of all(moves)) {
    for (const [of, first, count] of runs) {
      const its = corners[of] ??= [];
      for (let t = first; t < first + count; t++) speck(about).forEach((v, i) => { its[t * 9 + i] = v; });
    }
  }
  return [
    // (what of them is no such thing's lies in its foot)
    ...Array.from(corners, (its = []) => mesh(Array.from(its, (v, i) => v ?? [x, y, z][i % 3]))),
    mesh([x - w / 2, y, z - d / 2, x + w / 2, y - h, z + d / 2, x, y, z]),
  ];
}

/** a model of which nothing is known is a block of one stud */
const STUD: readonly [number, number, number] = [8, 8, 8];
function block(url: string): THREE.Mesh {
  const size = measured(fileOf(url));
  return new THREE.Mesh(new THREE.BoxGeometry(...(size[1] ? size : STUD)), new THREE.MeshStandardMaterial());
}

const files = new Map<string, THREE.Group>();
/** the file at `url`, as it is once it has been loaded and taken apart (or a part that is cut out of one, and does not move) */
function load(url: string): THREE.Group {
  let file = files.get(url);
  if (!file) {
    const name = modelName(url), moving = movingPartsOf(name);
    files.set(url, file = new THREE.Group().add(...(moving ? specks(moving) : [block(url)])));
    takeApart(name, meshesOf(file));
  }
  return file;
}
const modelAt = (url: string): THREE.Object3D => (movingPartsOf(modelName(fileIn(url))) ? namedBy(url, load(fileIn(url))) : load(url));

/** in place of game/models */
export const models = { useModels: (urls: readonly string[]) => urls.map(modelAt), useModel: modelAt, preloadModel() {}, forgetModel() {} };
