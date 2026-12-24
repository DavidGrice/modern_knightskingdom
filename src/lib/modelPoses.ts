// The parts of the models that lie the wrong way round in our files of them, put right as a model is loaded.
//
// The original game keeps a model as a tree of parts, each turned about a point of its own: by a bearing, a pitch and a
// roll. The converter that made our files takes the pitch and the roll for their opposites, so whatever leans, hangs or lies
// on its side does so the other way: the hook of a ladder points down, a lowered drawbridge up. And in two of the maps
// somebody hangs in the air, where the original was when they were saved. Which parts those are, and what puts each of them
// right, was worked out from the original's own models by tools/model-parts.py, which says what the table holds.
//
// (The minifigures have such parts too, and are not in the table: lib/rig takes them as they lie in their files.)
import * as THREE from 'three';

type Run = readonly number[]; // [mesh, the first of its triangles, how many]

interface Turn {
  about: readonly number[];
  turn: readonly number[];
  shift?: readonly number[];
  parts?: readonly number[];
  runs: readonly Run[];
}
interface Pose {
  was: readonly number[];
  turns: readonly Turn[];
}

/** the files that the game has under another name than the original's */
const COPIES: Readonly<Record<string, string>> = { cannon: 'c3_cannon' };

async function poseOf(name: string): Promise<Pose | undefined> {
  const poses = (await import('./modelPoses.generated.json')).default as unknown as Record<string, Pose>;
  return poses[COPIES[name] ?? name];
}

/** so many corners of a geometry, from the `first` on */
interface Corners { of: THREE.BufferGeometry; first: number; count: number }

/** Puts the model `name` right, as it comes out of its .glb file: `meshes`, one to a material. A file made anew since, by a
 *  better converter, is left as it is. */
export async function putGlbRight(name: string, meshes: readonly THREE.Mesh[]): Promise<void> {
  putRight(await poseOf(name), ({ runs }) => runs.map(([mesh, first, count]) => ({ of: meshes[mesh].geometry, first: 3 * first, count: 3 * count })));
}

/** The same as it comes out of its .obj file: `meshes`, one to a part, whose names begin with the parts' numbers. */
export async function putObjRight(name: string, meshes: readonly THREE.Mesh[]): Promise<void> {
  putRight(await poseOf(name), ({ parts }) => meshes.filter((mesh) => parts?.includes(parseInt(mesh.name, 10)))
    .map(({ geometry }) => ({ of: geometry, first: 0, count: geometry.getAttribute('position').count })));
}

function putRight(pose: Pose | undefined, cornersOf: (turn: Turn) => Corners[]): void {
  if (!pose || !isAt(cornersOf(pose.turns[0])[0], pose.was)) return;
  for (const turn of pose.turns) for (const corners of cornersOf(turn)) move(corners, turn);
}

/** whether the first of `corners` is at `place` */
const isAt = (corners: Corners | undefined, place: readonly number[]): boolean => !!corners
  && at.fromBufferAttribute(corners.of.getAttribute('position'), corners.first).distanceTo(centre.fromArray(place)) < 0.01;

const at = new THREE.Vector3(), centre = new THREE.Vector3(), by = new THREE.Quaternion(), on = new THREE.Vector3();

/** turns the corners about a point, and then shifts them */
function move({ of, first, count }: Corners, { about, turn, shift = [0, 0, 0] }: Turn): void {
  const { position, normal } = of.attributes;
  centre.fromArray(about);
  by.fromArray(turn);
  on.fromArray(shift);
  for (let i = first; i < first + count; i++) {
    at.fromBufferAttribute(position, i).sub(centre).applyQuaternion(by).add(centre).add(on);
    position.setXYZ(i, at.x, at.y, at.z);
    if (!normal) continue;
    at.fromBufferAttribute(normal, i).applyQuaternion(by);
    normal.setXYZ(i, at.x, at.y, at.z);
  }
  // (the loader took them from the file)
  of.boundingBox = null;
  of.boundingSphere = null;
}
