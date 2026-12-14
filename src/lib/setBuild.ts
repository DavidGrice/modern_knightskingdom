'use client';
// The workshop's loader: a set module, split into the individual parts you
// place one at a time.
//
// `propRig` already loads these OBJs, but it buckets meshes by the rig lab's
// ROLE — four legs become `leg_upper#0..3` and everything unlabelled collapses
// into one `body` group. That is right for animating a horse and wrong for
// building a castle, where the unit of work is the individual `o` object.
// This keeps every object separate and hands them back in the order the plan
// says to place them.
import * as THREE from 'three';
import { loadObjOptionalMtl } from './obj/load';
import plans from '@/game/data/setPlans.generated.json';
import { JAIL_PLAN, JAIL_SET } from '@/game/data/jailSet';

const OBJ_BASE = '/assets/props/objrig';

export interface BuildPart {
  name: string;
  /** ready to add to a scene; already normalised and grounded */
  object: THREE.Object3D;
  /** the top of this part, for the "rises out of the ground" clip */
  topY: number;
  baseY: number;
  /** rough volume, used to price the step */
  vol: number;
}

export interface ModulePlan {
  asset: string;
  steps: { name: string; baseY: number; topY: number; cx: number; cz: number; vol: number }[];
  /** G-14a · drawn at this many metres a stud (8 of the OBJ's units), about its own origin, rather than 2 m tall — a
   *  set whose modules are the pieces of one model (data/jailSet.ts) — and, in studs, where in the set that origin goes */
  stud?: number;
  at?: [number, number, number];
}

export interface SetPlan {
  name: string;
  faction: string;
  modules: ModulePlan[];
  /** G-14a · built at this challenge ground, with Richard, and not on the home bench (keepSlice's startSet) */
  ground?: string;
  /** G-14a · what stands there before the first piece, and what goes on after the last: no work of the player's */
  before?: ModulePlan;
  after?: ModulePlan;
}

/** the nine sets the extraction ships a model for (gen-setplans), and G-14a's tenth, Richard's jail */
export const SET_PLANS: Record<string, SetPlan> = { ...(plans as { sets: Record<string, SetPlan> }).sets, [JAIL_SET]: JAIL_PLAN };

/** the height every module is measured and rendered at (matches gen-setplans) */
export const MODULE_HEIGHT = 2;

const cache = new Map<string, Promise<Map<string, THREE.Object3D> | null>>();

/**
 * One module's OBJ, each of its meshes by its name.
 *
 * The normalisation matches `PropModel` exactly — flip upright, scale to a
 * target height, centre on X/Z, ground at y=0 — because the workshop's
 * finished model has to be the same object the world already renders. (G-14a · a
 * module with a `stud` scale is flipped and scaled alone: its origin stays.)
 */
function loadMeshes(asset: string, stud?: number): Promise<Map<string, THREE.Object3D> | null> {
  const hit = cache.get(asset);
  if (hit) return hit;

  const job = (async () => {
    const root = await loadObjOptionalMtl(`${OBJ_BASE}/`, asset);
    if (!root) return null;

    // upright and scaled, exactly as PropModel does it
    const holder = new THREE.Group();
    root.rotation.x = Math.PI;
    holder.add(root);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const size = box.getSize(new THREE.Vector3());
    const s = stud ? stud / 8 : MODULE_HEIGHT / (size.y || 1);
    holder.scale.setScalar(s);
    holder.updateMatrixWorld(true);
    if (!stud) {
      const box2 = new THREE.Box3().setFromObject(holder);
      const centre = box2.getCenter(new THREE.Vector3());
      root.position.set(
        root.position.x - centre.x / s,
        root.position.y - box2.min.y / s,
        root.position.z - centre.z / s,
      );
      holder.updateMatrixWorld(true);
    }

    // MTLLoader hands back Phong; the scene's lighting is PBR, the same swap
    // propRig makes for the same reason
    const byName = new Map<string, THREE.Object3D>();
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const pbr = (m: THREE.Material) => {
        const src = m as THREE.MeshPhongMaterial;
        return new THREE.MeshStandardMaterial({
          color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
          map: src.map ?? null,
          transparent: src.transparent,
          alphaTest: src.alphaTest,
          roughness: 0.86,
          metalness: 0,
          side: THREE.DoubleSide,
        });
      };
      // G-14a · a mesh of one material keeps one: in a list, with no groups in
      // its geometry to say where each goes, three.js draws none of it (a third
      // of the nine sets' parts — 226 of 688 — and the jail's door were laid unseen)
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(pbr) : pbr(mesh.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (mesh.name) byName.set(mesh.name, mesh);
    });

    return byName;
  })();

  cache.set(asset, job);
  return job;
}

/**
 * Load one module and return its parts IN BUILD ORDER — the module the first set with that asset has, unless one is
 * given (G-14a: what stands around the jail, its `before` and `after`).
 *
 * The OBJ is fetched once, but the parts are the caller's own every time (G-14a): a set may hold one module more than
 * once, and one object cannot stand in two places. They share their geometry and materials.
 */
export async function loadModuleParts(
  asset: string,
  plan = Object.values(SET_PLANS).flatMap((set) => set.modules).find((m) => m.asset === asset),
): Promise<BuildPart[] | null> {
  // the plan holds the order; the OBJ holds the geometry
  const byName = plan ? await loadMeshes(asset, plan.stud) : null;
  if (!plan || !byName) return null;
  const parts: BuildPart[] = [];
  for (const step of plan.steps) {
    const obj = byName.get(step.name);
    if (!obj) continue;
    // lift each part out into world-normalised space so it can be parented
    // anywhere and still land where the plan says
    obj.updateWorldMatrix(true, false);
    const lifted = obj.clone();
    lifted.applyMatrix4(obj.matrixWorld);
    lifted.matrixAutoUpdate = false;
    lifted.updateMatrix();
    parts.push({ name: step.name, object: lifted, topY: step.topY, baseY: step.baseY, vol: step.vol });
  }
  return parts.length ? parts : null;
}

/** G-14b · a part of a module painted: in this colour, on materials of its own — loadModuleParts' parts share theirs
 *  with every other caller's, so a colour set on those would paint each jail, and each brick like it, there is */
export function paintPart(object: THREE.Object3D, color: THREE.Color): THREE.Object3D {
  const painted = (m: THREE.Material) => {
    const own = m.clone() as THREE.MeshStandardMaterial;
    own.color.copy(color);
    return own;
  };
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(painted) : painted(mesh.material);
  });
  return object;
}

/** total steps in a set, across every module */
export function setStepCount(setNum: string): number {
  const p = SET_PLANS[setNum];
  if (!p) return 0;
  return p.modules.reduce((t, m) => t + m.steps.length, 0);
}

/** which module and step a flat step index lands on */
export function locateStep(setNum: string, index: number): { module: number; step: number } | null {
  const p = SET_PLANS[setNum];
  if (!p) return null;
  let i = index;
  for (let m = 0; m < p.modules.length; m++) {
    const n = p.modules[m].steps.length;
    if (i < n) return { module: m, step: i };
    i -= n;
  }
  return null;
}

/**
 * M · Which set a buildable belongs to, if any. A siege engine in the build
 * menu IS a module of a real set — `oc6096-4` is a piece of Bull's Attack —
 * so building the set is what puts it in your hands. Anything not part of a
 * set is unaffected.
 */
const OWNER: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  for (const [num, plan] of Object.entries(SET_PLANS)) {
    for (const m of plan.modules) out[m.asset] = num;
  }
  return out;
})();

export function setOwning(buildableId: string): string | null {
  return OWNER[buildableId] ?? null;
}
