import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import plans from '@/game/data/setPlans.generated.json';
import { JAIL_PLAN } from '@/game/data/jailSet';
import type { Finish } from './obj/load';
import { MODULE_HEIGHT, SET_PLANS, loadModuleParts, locateStep, paintPart, setOwning, setStepCount } from './setBuild';

// The workshop's set plans and their loader. The goldens were written and run on the base before wave 76.4 (G-14a), the
// loader against stand-in OBJs (public/assets does not exist in CI): what that wave changed in one on purpose is said
// where it changed.

const loads: string[] = [];
/** stand-in modules by asset: named boxes [x0, y0, z0, x1, y1, z1] in OBJ units, y DOWN as the extraction's are */
const OBJS: Record<string, Record<string, [number, number, number, number, number, number]>> = {
  // the Small Catapult's own part names, each a 4 × 8 × 4 box above the last, so the module is 56 tall
  oc1289: Object.fromEntries((plans as unknown as { sets: typeof SET_PLANS }).sets['1289'].modules[0].steps
    .map((s, i) => [s.name, [0, -8 * (i + 1), 0, 4, -8 * i, 4]])),
  // the jail's brick and door, at the sizes theirs have
  c5_2x4: { '004_L_300100_PART_1_2461': [0, -9.6, 0, 32, 0, 16] },
  c5_door: { '005_L_461100': [3.2, -64, 0, 44.8, -3.2, 6.4], '011_L_407100': [0, -67.2, 3.2, 48, 0, 19.2] },
};
vi.mock('./obj/load', async (original) => ({
  ...(await original<typeof import('./obj/load')>()),
  loadObjOptionalMtl: async (_base: string, asset: string, finish: Finish) => {
    loads.push(asset);
    const obj = OBJS[asset];
    if (!obj) return null;
    const g = new THREE.Group();
    for (const [name, [x0, y0, z0, x1, y1, z1]] of Object.entries(obj)) {
      const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      const red = finish(new THREE.MeshPhongMaterial({ color: 0xff0000 }));
      // the module's second part is one of two materials, as OBJLoader gives them
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(geo, g.children.length === 1 ? [red, red.clone()] : red);
      mesh.name = name;
      g.add(mesh);
    }
    return g;
  },
}));
const boxOf = (o: THREE.Object3D) => new THREE.Box3().setFromObject(new THREE.Group().add(o.clone()));
const r3 = (v: THREE.Vector3) => v.toArray().map((n) => +n.toFixed(3) + 0);

beforeEach(() => { loads.length = 0; });

describe('golden: the nine sets', () => {
  const NINE = ['1289', '4801', '4806', '4807', '6032', '6094', '6095', '6096', '6098'];
  it('their names, houses, modules and step counts', () => {
    expect(NINE.map((n) => [n, SET_PLANS[n].name, SET_PLANS[n].faction, setStepCount(n), SET_PLANS[n].modules.map((m) => `${m.asset}:${m.steps.length}`).join(' ')])).toEqual([
      ['1289', 'Small Catapult', 'bull', 7, 'oc1289:7'],
      ['4801', 'Defence Archer', 'lion', 8, 'oc4801:8'],
      ['4806', 'Axe Cart', 'bull', 69, 'oc4806:19 oc4806b1:12 oc4806b2:21 oc4806b3:17'],
      ['4807', 'Fire Attack', 'bull', 11, 'oc4807:11'],
      ['6032', 'Catapult Crusher', 'bull', 81, 'oc6032:23 oc6032b1:15 oc6032b2:17 oc6032b3:19 oc6032b4:7'],
      ['6094', 'Guarded Treasury', 'mixed', 44, 'oc6094-1:13 oc6094-2:12 oc6094b5:19'],
      ['6095', 'Royal Joust', 'mixed', 90, 'oc6095-1:30 oc6095-2:9 oc6095b3:26 oc6095b4:14 oc6095b5:11'],
      ['6096', "Bull's Attack", 'bull', 174, 'oc6096-1:57 oc6096-2:18 oc6096-3:17 oc6096-4:9 oc6096-5:7 oc6096b3:32 oc6096b4:14 oc6096b5:20'],
      ['6098', "King Leo's Castle", 'lion', 204, 'oc6098-1:18 oc6098-2:40 oc6098-3:15 oc6098-4:10 oc6098-5:13 oc6098-6:12 oc6098-7:17 oc6098b1:30 oc6098b2:34 oc6098b3:15'],
    ]);
  });

  it('every part, in its order, with its measures', () => {
    expect(createHash('sha256').update(JSON.stringify(NINE.map((n) => SET_PLANS[n]))).digest('hex').slice(0, 16)).toBe('e256cbd2ef092060');
  });

  it('which module and step a flat step is, and which set a piece belongs to', () => {
    expect([0, 18, 19, 68, 69].map((i) => locateStep('4806', i))).toEqual([
      { module: 0, step: 0 }, { module: 0, step: 18 }, { module: 1, step: 0 }, { module: 3, step: 16 }, null,
    ]);
    expect([locateStep('nope', 0), setStepCount('nope')]).toEqual([null, 0]);
    expect(['oc6094-2', 'oc6094b5', 'oc6096-1', 'workbench'].map(setOwning)).toEqual(['6094', '6094', '6096', null]);
  });
});

describe('golden: loadModuleParts', () => {
  it('hands back a module\'s parts in the plan\'s order, upright, 2 m tall, centred, standing on the ground', async () => {
    const parts = (await loadModuleParts('oc1289'))!;
    const steps = SET_PLANS['1289'].modules[0].steps;
    expect(parts.map((p) => [p.name, p.baseY, p.topY, p.vol])).toEqual(steps.map((s) => [s.name, s.baseY, s.topY, s.vol]));
    const all = new THREE.Box3();
    parts.forEach((p) => all.union(boxOf(p.object)));
    expect([r3(all.min), r3(all.max)]).toEqual([[-0.071, 0, -0.071], [0.071, MODULE_HEIGHT, 0.071]]);
    // the OBJ's y points down: its first box, from 0 to -8, is the lowest
    expect(r3(boxOf(parts[0].object).max)).toEqual([0.071, 0.286, 0.071]);
    // CHANGED: a mesh of one material keeps one — in a list of one, with no groups in its geometry, three.js drew none
    // of it (on the base: toBeInstanceOf(Array)); one of several keeps its list
    expect((parts[0].object as THREE.Mesh).material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect((parts[1].object as THREE.Mesh).material).toMatchObject([{ isMeshStandardMaterial: true }, { isMeshStandardMaterial: true }]);
  });

  it('fetches a module once, however often it is asked for — CHANGED: and hands each asker parts of its own', async () => {
    const a = await loadModuleParts('oc1289');
    const b = await loadModuleParts('oc1289');
    expect(loads).toEqual([]); // fetched by the test above
    expect(b!.map((p) => p.name)).toEqual(a!.map((p) => p.name));
    // on the base: the same object. A set may hold one module more than once, and one object cannot stand in two places
    expect(b![0].object).not.toBe(a![0].object);
    expect((b![0].object as THREE.Mesh).geometry).toBe((a![0].object as THREE.Mesh).geometry);
    expect(boxOf(b![0].object)).toEqual(boxOf(a![0].object));
  });

  it('is null for a module with no file, and for one no set holds', async () => {
    expect([await loadModuleParts('oc4801'), await loadModuleParts('nope')]).toEqual([null, null]);
  });
});

describe('Richard\'s jail (G-14a)', () => {
  it('its repeated bricks are fetched once, and are distinct objects', async () => {
    const bricks = JAIL_PLAN.modules.filter((m) => m.asset === 'c5_2x4');
    expect(bricks.length).toBe(3);
    const parts = await Promise.all(bricks.map((m) => loadModuleParts(m.asset, m)));
    expect(loads).toEqual(['c5_2x4']);
    expect(new Set(parts.map((p) => p![0].object)).size).toBe(3);
  });

  it('its pieces keep one scale and their own origins — not each 2 m tall and centred — and the door its two parts in order', async () => {
    const [brick] = (await loadModuleParts('c5_2x4'))!;
    // 4 × 1.2 × 2 studs, 0.4 m a stud, up and away from the front
    expect([r3(boxOf(brick.object).min), r3(boxOf(brick.object).max)]).toEqual([[0, 0, -0.8], [1.6, 0.48, 0]]);
    const door = (await loadModuleParts('c5_door'))!;
    expect(door.map((p) => p.name)).toEqual(['011_L_407100', '005_L_461100']); // its frame, then the door in it
    for (const p of [brick, ...door]) {
      const b = boxOf(p.object);
      expect([b.min.y, b.max.y].map((v) => +v.toFixed(3) + 0), p.name).toEqual([p.baseY, p.topY].map((v) => +v.toFixed(3)));
    }
  });
});

const OBJRIG = fileURLToPath(new URL('../../public/assets/props/objrig', import.meta.url));
/** an OBJ's parts as their vertices, in studs, upright: x right, y up, z toward the front */
function vertices(asset: string): Map<string, number[][]> {
  const out = new Map<string, number[][]>();
  let cur: number[][] = [];
  for (const line of fs.readFileSync(`${OBJRIG}/${asset}.obj`, 'utf8').split(/\r?\n/)) {
    if (line.startsWith('o ')) out.set(line.slice(2).trim(), (cur = []));
    else if (line.startsWith('v ')) {
      const [x, y, z] = line.split(/\s+/).slice(1).map(Number);
      cur.push([x / 8, -y / 8, -z / 8]);
    }
  }
  return out;
}

describe.skipIf(!fs.existsSync(`${OBJRIG}/c5_ground.obj`))('the jail against the original\'s (this machine only)', () => {
  it('every piece the player lays lies, vertex on vertex, where the original\'s finished jail has it', () => {
    const ground = vertices('c5_ground');
    const move = (vs: number[][], at: number[]) => vs.map((v) => v.map((n, i) => n + at[i]));
    const parts = [...ground].map(([name, vs]) => ({ name, vs: move(vs, JAIL_PLAN.before!.at!) }));
    const found = JAIL_PLAN.modules.flatMap((m) => m.steps.map((s) => {
      const vs = move(vertices(m.asset).get(s.name)!, m.at!);
      const near = (a: number[], b: number[]) => a.every((n, i) => Math.abs(n - b[i]) < 0.005);
      return parts.find((p) => p.vs.length === vs.length && vs.every((v) => p.vs.some((w) => near(v, w))))?.name;
    }));
    expect(found).toEqual(['415_shape142', '412_shape142', '403_shape142', '399_shape139', '437_shape148', '364_shape128', '375_shape133', '387_shape133']);
    // and with what stands before and after them they are all of it: the 24 parts of the finished jail
    const around = [...JAIL_PLAN.before!.steps, ...JAIL_PLAN.after!.steps].map((s) => s.name);
    expect(around.every((n) => ground.has(n))).toBe(true);
    expect(new Set([...found, ...around]).size).toBe(24);
  });
});

describe('a part painted (G-14b)', () => {
  it('on materials of its own: the part as any other caller has it, and the ones loaded after, keep theirs', async () => {
    const colors = (o: THREE.Object3D) => [(o as THREE.Mesh).material].flat().map((m) => (m as THREE.MeshStandardMaterial).color.getHexString());
    const module = JAIL_PLAN.modules.find((m) => m.asset === 'c5_door')!;
    const [frame, leaf] = (await loadModuleParts('c5_door', module))!;
    const other = (await loadModuleParts('c5_door', module))!;
    const all = (o: THREE.Object3D) => [(o as THREE.Mesh).material].flat();
    for (const p of [frame, leaf]) for (const m of all(p.object)) m.vertexColors = true; // as those of the studs are
    const mine = [frame, leaf].map((p) => paintPart(p.object.clone(), new THREE.Color('#00ff00')));
    // a part of one material, and one of two (a list, its groups' own): every one of them painted
    expect(mine.map(colors).sort((a, b) => a.length - b.length)).toEqual([['00ff00'], ['00ff00', '00ff00']]);
    expect(mine.flatMap(all).some((m) => m.vertexColors)).toBe(false); // the studs too: not the colour they came in
    for (const p of [frame, leaf, ...other, ...(await loadModuleParts('c5_door', module))!]) expect(new Set(colors(p.object))).toEqual(new Set(['ff0000']));
    expect((mine[0] as THREE.Mesh).geometry).toBe((frame.object as THREE.Mesh).geometry); // its shape still shared
  });
});
