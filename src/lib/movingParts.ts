// What moves on a model of the original's, a siege engine's most of all, and what flies off that.
//
// The original game keeps a model as a tree of parts: a catapult throws because the part that is its arm is turned about its
// axle, and takes along the bucket and the stone in it. The converter that made our files of its models put each of them down
// in one piece. Here a model is taken apart again as it is loaded: whatever moves on it is a group of its own, whose origin is
// on the axis it goes about, and what it carries is in there with it. (`userData.moves` says so of the group: whoever puts
// the meshes of a model together leaves it alone, lib/fold.ts.) Who only draws the model need not know. Which parts those
// are, and where their axes go, tools/model-parts.py found in the original's own models: it says what the table holds.
import * as THREE from 'three';
import { takeOut, type Run } from './corners';
import table from './movingParts.generated.json';
import { modelName, originalName } from './modelName';
import { meshesOf } from './meshesOf';

/** a place in a model's file, or a way to go: in its own units, of which heights grow downwards */
export type InFile = readonly [x: number, y: number, z: number];

/** what an engine throws, or shoots */
const LOADS = ['stone', 'barrel', 'bolt', 'missile'] as const;
export type Load = (typeof LOADS)[number];

/** One thing on a model that moves (tools/model-parts.py, `moves`) */
export interface MovingPart {
  readonly is: 'turret' | 'crossbow' | 'arm' | 'beam' | 'leaf' | 'gate' | 'portcullis' | 'drawbridge' | Load;
  readonly about: InFile;
  readonly axle?: InFile;
  /** how far a drawbridge is turned about its axle until it stands upright (degrees) */
  readonly upright?: number;
  readonly nose?: InFile;
  readonly runs: readonly Run[];
  readonly carries?: readonly MovingPart[];
}

export interface MovingParts {
  readonly foot: InFile;
  readonly size: InFile;
  readonly moves: readonly MovingPart[];
}

/** what moves on the model called `name`; undefined if nothing does */
export const movingPartsOf = (name: string): MovingParts | undefined => (
  (table as unknown as Readonly<Record<string, MovingParts>>)[originalName(name)]
);

/** One thing that an engine throws, and what it throws it with: an arm, or none, for a bolt and a missile fly off by
 *  themselves; on something that turns, or on nothing that does. */
export interface Throwing { readonly turns?: MovingPart; readonly arm?: MovingPart; readonly load: MovingPart & { readonly is: Load } }

const isLoad = (part: MovingPart): part is Throwing['load'] => (LOADS as readonly string[]).includes(part.is);

/** all that a model throws, one after the other: nothing, if it is no engine */
export function throwings({ moves }: MovingParts): Throwing[] {
  const from = (part: MovingPart, on: Omit<Throwing, 'load'>): Throwing[] => {
    if (isLoad(part)) return [{ ...on, load: part }];
    return (part.carries ?? []).flatMap((carried) => from(carried, { ...on, [part.is === 'arm' ? 'arm' : 'turns']: part }));
  };
  return moves.flatMap((part) => from(part, {}));
}

/** what the group of a part is called: by where it is, for there may be two of a kind */
export const called = ({ is, about }: MovingPart): string => `${is} ${about}`;

/** the group of `part` in a model that was taken apart, or in a copy of one */
export const groupOf = (model: THREE.Object3D, part: MovingPart): THREE.Object3D | undefined => model.getObjectByName(called(part));

/** the group of the first part of its kind in anything that has such models in it */
export function groupOfKind(models: THREE.Object3D, is: MovingPart['is']): THREE.Object3D {
  let group: THREE.Object3D | undefined;
  models.traverse((o) => { if (!group && o.name.startsWith(`${is} `)) group = o; });
  if (!group) throw new Error(`there is no ${is} in this model`);
  return group;
}

/** by the model it is of: each of its parts that somebody has drawn by itself */
const apart = new WeakMap<THREE.Object3D, Map<string, THREE.Group>>();

/** What else of a model one can ask for by itself, though nothing on it moves: by its name, the triangles it is made of (found
 *  by eye). The ladder is the one up the siege stair, without the hooks that it hangs by. */
const STILL: Readonly<Record<string, readonly Run[]>> = {
  'oc6096-5#ladder': [[3, 16, 148], [3, 220, 91], [3, 359, 7], [3, 368, 12], [3, 384, 12], [3, 458, 122]],
};

/** some of what is in a model, once more */
function copyOf(model: THREE.Object3D, runs: readonly Run[]): THREE.Object3D[] {
  return [...trianglesOf(meshesOf(model)).take(runs)].map(([mesh, its]) => (
    Object.assign(mesh.clone(false), { geometry: cut(new THREE.Mesh(mesh.geometry.clone()), its) })
  ));
}

/** What `url` names of the `model` in its file: all of it, or only a part, one that moves ("…/oc6098-2.glb#gate") or one that
 *  does not, which is then a model of its own, with what that carries. Whoever asks for the same is given the same. */
export function namedBy(url: string, model: THREE.Group): THREE.Group {
  const is = url.split('#')[1];
  if (!is || model.userData.standIn) return model; // (standIn.ts)
  const parts = apart.get(model) ?? new Map<string, THREE.Group>();
  let part = parts.get(is);
  if (!part) {
    const still = STILL[modelName(url)];
    part = new THREE.Group().add(...(still ? copyOf(model, still) : [groupOfKind(model, is as MovingPart['is']).clone(true)]));
    apart.set(model, parts.set(is, part));
  }
  return part;
}

/** the file that `url` names a model of, or a part of one */
export const fileIn = (url: string): string => url.split('#')[0];

/** Takes the model `name` apart, as it comes out of its .glb file: `meshes`, one to a material, and after them those that
 *  were made of some of their triangles since (corners.ts). */
export function takeApart(name: string, meshes: readonly THREE.Mesh[]): void {
  const parts = movingPartsOf(name);
  if (!parts) return;
  const triangles = trianglesOf(meshes);
  const setApart = (part: MovingPart, holder: THREE.Object3D, from: THREE.Vector3): void => {
    const group = new THREE.Group(), about = new THREE.Vector3().fromArray(part.about);
    group.name = called(part);
    group.userData.moves = true;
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
  for (const part of parts.moves) setApart(part, meshes[0].parent!, new THREE.Vector3());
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
