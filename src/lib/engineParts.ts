// What moves on a siege engine of the original's, and what flies off it.
//
// The original game keeps a model as a tree of parts: a catapult throws because the part that is its arm is turned about its
// axle, and takes along the bucket and the stone in it. The converter that made our files of its models put each of them down
// in one piece. Here an engine is taken apart again as it is loaded: whatever moves on it is a group of its own, whose
// origin is on the axis it goes about, and what it carries is in there with it. Who only draws the model need not know. Which
// parts those are, and where their axes go, tools/model-parts.py found in the original's own models: it says what the
// table holds.
import * as THREE from 'three';
import { takeOut, type Run } from './corners';
import table from './engineParts.generated.json';
import { originalName } from './modelName';

/** a place in a model's file, or a way to go: in its own units, of which heights grow downwards */
export type InFile = readonly [x: number, y: number, z: number];

/** what an engine throws, or shoots */
export type Load = 'stone' | 'barrel' | 'bolt' | 'missile';

/** One thing on an engine that moves (tools/model-parts.py, `engines`) */
export interface MovingPart {
  readonly is: 'turret' | 'crossbow' | 'arm' | Load;
  readonly about: InFile;
  readonly axle?: InFile;
  readonly nose?: InFile;
  readonly runs: readonly Run[];
  readonly carries?: readonly MovingPart[];
}

export interface EngineParts {
  readonly foot: InFile;
  readonly size: InFile;
  readonly moves: readonly MovingPart[];
}

/** how the engine whose model is called `name` works; undefined if that is no engine */
export const enginePartsOf = (name: string): EngineParts | undefined => (
  (table as unknown as Readonly<Record<string, EngineParts>>)[originalName(name)]
);

/** One thing that an engine throws, and what it throws it with: an arm, or none, for a bolt and a missile fly off by
 *  themselves; on something that turns, or on nothing that does. */
export interface Throwing { readonly turns?: MovingPart; readonly arm?: MovingPart; readonly load: MovingPart & { readonly is: Load } }

/** all that `engine` throws, one after the other */
export function throwings(engine: EngineParts): Throwing[] {
  const from = (part: MovingPart, on: Omit<Throwing, 'load'>): Throwing[] => {
    if (!part.carries) return [{ ...on, load: part as Throwing['load'] }];
    return part.carries.flatMap((carried) => from(carried, { ...on, [part.is === 'arm' ? 'arm' : 'turns']: part }));
  };
  return engine.moves.flatMap((part) => from(part, {}));
}

/** what the group of a part is called: by where it is, for there may be two of a kind */
const called = ({ is, about }: MovingPart): string => `${is} ${about}`;

/** the group of `part` in a model that was taken apart, or in a copy of one */
export const groupOf = (model: THREE.Object3D, part: MovingPart): THREE.Object3D | undefined => model.getObjectByName(called(part));

/** Takes the model `name` apart, as it comes out of its .glb file: `meshes`, one to a material, and after them those that
 *  were made of some of their triangles since (corners.ts). */
export function takeApart(name: string, meshes: readonly THREE.Mesh[]): void {
  const engine = enginePartsOf(name);
  if (!engine) return;
  const triangles = trianglesOf(meshes);
  const setApart = (part: MovingPart, holder: THREE.Object3D, from: THREE.Vector3): void => {
    const group = new THREE.Group(), about = new THREE.Vector3().fromArray(part.about);
    group.name = called(part);
    group.position.subVectors(about, from);
    holder.add(group);
    for (const [mesh, runs] of triangles.take(part.runs)) {
      const its = mesh.clone(false);
      its.geometry = cut(mesh, runs);
      its.position.sub(about);
      group.add(its);
    }
    for (const carried of part.carries ?? []) setApart(carried, group, about);
  };
  for (const part of engine.moves) setApart(part, meshes[0].parent!, new THREE.Vector3());
  const left = triangles.left();
  for (const mesh of meshes) {
    if (left.has(mesh)) mesh.geometry = cut(mesh, left.get(mesh)!);
    else mesh.removeFromParent();
  }
}

/** some of the triangles of `mesh`, with all that it says of them */
function cut(mesh: THREE.Mesh, runs: readonly Run[]): THREE.BufferGeometry {
  const geometry = takeOut([mesh], runs, Object.keys(mesh.geometry.attributes));
  geometry.boundingSphere = mesh.geometry.boundingSphere?.clone() ?? null; // (they are in there, and those of a flag as it waves)
  return geometry;
}

/** The triangles that a file has in its meshes, wherever they are by now: in one of `meshes`, and not yet taken. */
function trianglesOf(meshes: readonly THREE.Mesh[]) {
  const at: (readonly [mesh: THREE.Mesh, nth: number] | undefined)[][] = [];
  for (const [i, mesh] of meshes.entries()) {
    const { userData, attributes: { position } } = mesh.geometry;
    let nth = 0;
    for (const [of, first, count] of (userData.runs ?? [[i, 0, position.count / 3]]) as readonly Run[]) {
      for (let t = first; t < first + count; t++) (at[of] ??= [])[t] = [mesh, nth++];
    }
  }
  /** takes these: which they are of which of the meshes */
  const take = (runs: readonly Run[]): Map<THREE.Mesh, Run[]> => {
    const found = new Map<THREE.Mesh, [number, number, number][]>();
    for (const [of, first, count] of runs) {
      for (let t = first; t < first + count; t++) {
        const place = at[of][t];
        if (!place) continue;
        at[of][t] = undefined;
        const [mesh, nth] = place, its = found.get(mesh) ?? [], last = its.at(-1);
        if (last && last[1] + last[2] === nth) last[2]++;
        else its.push([0, nth, 1]);
        found.set(mesh, its);
      }
    }
    return found;
  };
  return { take, left: () => take(at.flatMap((of, i) => [[i, 0, of.length] as const])) };
}
