import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { isCloth } from './cloth';
import { takeOut, type Run } from './corners';
import { fileIn, groupOf, groupOfKind, movingPartsOf, namedBy, takeApart, throwings, type MovingPart } from './movingParts';
import table from './movingParts.generated.json';
import { meshesOf } from './meshesOf';
import { standUpright } from './obj/standUpright';

const ALL = Object.keys(table);
/** where the files are (the others are in lab/) */
const FOLDER: Readonly<Record<string, string>> = {
  '12_l3207401': 'castle_accessories/', '12_l407100': 'windows_doors/', '14_l453201': 'windows_doors/', '16_l453202': 'windows_doors/',
  ...Object.fromEntries(['oc6032b1', 'oc6094-2', 'oc6094b5', 'oc6095-2', 'oc6098-1', 'oc6098-2', 'oc6098-3', 'oc6098-5', 'oc6098b1', 'oc6098b2'].map((name) => [name, 'buildings/'])),
};
const urlOf = (name: string) => `/assets/props/${FOLDER[name] ?? 'lab/'}${name}.glb`;

/** every part that moves, those that others carry too */
const all = (parts: readonly MovingPart[]): MovingPart[] => parts.flatMap((part) => [part, ...all(part.carries ?? [])]);
/** what of `root` can be seen: each triangle that is more than a point, as its corners are in the world */
function seen(root: THREE.Object3D): string[] {
  root.updateMatrixWorld(true);
  const at = new THREE.Vector3();
  return meshesOf(root).flatMap((mesh) => {
    const { position } = mesh.geometry.attributes, triangles: string[] = [];
    for (let i = 0; i < position.count; i += 3) {
      const corners = [0, 1, 2].map((k) => at.fromBufferAttribute(position, i + k).applyMatrix4(mesh.matrixWorld).toArray().map((n) => (n + 0.0001).toFixed(2)).join());
      if (new Set(corners).size > 1) triangles.push(corners.join(' '));
    }
    return triangles;
  }).sort();
}

/** a file of the model `name`: as many meshes as its table speaks of, each with a few triangles more than those, and every
 *  one of them somewhere of its own */
function fileOf(name: string): THREE.Group {
  const runs = all(movingPartsOf(name)!.moves).flatMap((part) => part.runs), root = new THREE.Group();
  for (let i = 0; i <= Math.max(...runs.map(([of]) => of)); i++) {
    const many = Math.max(0, ...runs.filter(([of]) => of === i).map(([, first, count]) => first + count)) + 5;
    const corners = Array.from({ length: many }, (_, t) => [t, i, 0, t + 0.5, i, 0, t, i, 0.5]).flat();
    root.add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)), new THREE.MeshStandardMaterial()));
  }
  return root;
}

describe('a model taken apart', () => {
  it.each(ALL)('%s has each part that moves in a group of its own, on its axis, and looks as it did', (name) => {
    const engine = fileOf(name), before = seen(engine);
    takeApart(name, meshesOf(engine));
    expect(seen(engine)).toEqual(before);
    for (const part of all(movingPartsOf(name)!.moves)) {
      const group = groupOf(engine, part)!;
      expect(group.userData.moves).toBe(true);
      expect(group.getWorldPosition(new THREE.Vector3()).toArray().map((n) => +n.toFixed(3) + 0)).toEqual(part.about.map((n) => n + 0));
      // it has its own triangles, and those of what it carries
      const count = all([part]).flatMap(({ runs }) => runs).reduce((sum, [, , many]) => sum + many, 0);
      expect(seen(group)).toHaveLength(count);
    }
  });

  it('is found again in a copy of it, whose arm swings with what lies on it', () => {
    const engine = fileOf('oc6096-4'), { arm, load } = throwings(movingPartsOf('oc6096-4')!)[0];
    takeApart('oc6096-4', meshesOf(engine));
    const copy = engine.clone(true), swung = groupOf(copy, arm!)!;
    expect(swung).not.toBe(groupOf(engine, arm!));
    swung.rotateOnAxis(new THREE.Vector3().fromArray(arm!.axle!), Math.PI / 2);
    copy.updateMatrixWorld(true);
    // the stone lay behind the axle, and lower: it is above it now, and ahead (heights grow downwards)
    const [x, y, z] = arm!.about, stone = groupOf(copy, load)!.getWorldPosition(new THREE.Vector3());
    expect(stone.x).toBeCloseTo(load.about[0], 3);
    expect([stone.y - y, stone.z - z].map((n) => +n.toFixed(3))).toEqual([-(load.about[2] - z), load.about[1] - y].map((n) => +n.toFixed(3)));
    expect(stone.x - x).toBeCloseTo(0.6, 2);
  });

  it('knows again what was taken out of its meshes before that', () => {
    // the first triangles of the arm were made a mesh of their own, as gold is, or a flag
    const engine = fileOf('oc6096-4'), { arm } = throwings(movingPartsOf('oc6096-4')!)[0], before = seen(engine);
    const meshes = meshesOf(engine), [of, first] = arm!.runs[0], some: Run[] = [[of, first, 2], [of, 0, 1]];
    const gold = new THREE.Mesh(takeOut(meshes, some, ['position']), new THREE.MeshBasicMaterial());
    gold.geometry.computeBoundingSphere();
    takeApart('oc6096-4', [...meshes, gold]);
    engine.add(gold);
    expect(seen(engine)).toEqual(before);
    const golden = meshesOf(groupOf(engine, arm!)!).filter(({ material }) => material === gold.material);
    expect(golden).toHaveLength(1);
    expect(golden[0].geometry.getAttribute('position').count).toBe(6);
    expect(golden[0].geometry.boundingSphere).toEqual(gold.geometry.boundingSphere);
  });

  it('keeps nothing twice, and nothing that shows nowhere', () => {
    for (const name of ALL) {
      const engine = fileOf(name), many = seen(engine).length;
      takeApart(name, meshesOf(engine));
      expect(meshesOf(engine).reduce((sum, { geometry }) => sum + geometry.getAttribute('position').count / 3, 0), name).toBe(many);
      for (const { geometry } of meshesOf(engine)) expect(geometry.getAttribute('position').count, name).toBeGreaterThan(0);
    }
  });

  it('is nothing that is done to any other model', () => {
    const chest = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry()));
    takeApart('l473800', meshesOf(chest));
    expect(chest.children).toHaveLength(1);
  });

  it.skipIf(!hasFile(urlOf('oc6096-4')))('is as large in our files as the table says, and stands where it did (this machine only)', async () => {
    for (const name of ALL) {
      const engine = await loadGlb(urlOf(name)), { foot, size, moves } = movingPartsOf(name)!;
      const stood = standUpright(name, engine);
      stood.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(engine, true), unit = stood.scale.x;
      expect(box.getSize(new THREE.Vector3()).divideScalar(unit).toArray().map((n) => +n.toFixed(1)), name).toEqual(size.map((n) => +n.toFixed(1)));
      expect(new THREE.Vector3().fromArray(foot).applyMatrix4(engine.matrixWorld).length(), name).toBeLessThan(0.001);
      for (const part of all(moves)) expect(seen(groupOf(engine, part)!).length, `${name}: ${part.is}`).toBeGreaterThan(0);
    }
  });

  it.skipIf(!hasFile(urlOf('12_l407100')))('has a leaf that opens away from its frame, if it is a door or a window (this machine only)', async () => {
    const leaves = ALL.filter((name) => movingPartsOf(name)!.moves[0].is === 'leaf' && urlOf(name).includes('windows_doors'));
    expect(leaves).toEqual(['12_l407100', '14_l453201', '16_l453202']);
    for (const name of leaves) {
      const model = await loadGlb(urlOf(name)), [{ about, axle }] = movingPartsOf(name)!.moves, leaf = groupOfKind(model, 'leaf');
      const middle = (things: THREE.Object3D[]) => {
        model.updateMatrixWorld(true);
        const box = new THREE.Box3();
        for (const thing of things) box.expandByObject(thing, true);
        return box.getCenter(new THREE.Vector3());
      };
      const frame = middle(meshesOf(model).filter((mesh) => mesh.parent !== leaf)), shut = middle([leaf]);
      leaf.quaternion.setFromAxisAngle(new THREE.Vector3().fromArray(axle!), Math.PI / 2);
      const out = middle([leaf]).sub(new THREE.Vector3().fromArray(about)), toFrame = frame.sub(shut).normalize();
      // square to where it was, all of it is on the side that the frame is not (it is as wide as the way through, give or take)
      expect(out.dot(toFrame), name).toBeLessThan(-9);
      expect(out.y, name).toBeCloseTo(shut.y - about[1], 3);
    }
  });

  it.skipIf(!hasFile(urlOf('oc6098b1')))('takes the flag of its turret along (this machine only)', async () => {
    const engine = await loadGlb(urlOf('oc6098b1')), turret = groupOf(engine, movingPartsOf('oc6098b1')!.moves[0])!;
    const flags = meshesOf(engine).filter(isCloth);
    expect(flags).toHaveLength(1);
    expect(flags[0].geometry.getAttribute('sway').count).toBe(3 * 46);
    expect(meshesOf(turret)).toContain(flags[0]);
  });
});

describe('a part of a model drawn by itself', () => {
  const URL = '/assets/props/buildings/oc6098-2.glb';
  const castle = () => {
    const model = fileOf('oc6098-2');
    takeApart('oc6098-2', meshesOf(model));
    return model;
  };

  it('is named after its file, by its kind: the gate, with its portcullis, out of the front of a castle', () => {
    const model = castle(), [gate] = movingPartsOf('oc6098-2')!.moves, part = namedBy(`${URL}#gate`, model);
    expect(seen(part)).toEqual(seen(groupOf(model, gate)!));
    expect(part.getObjectByName(groupOf(model, gate.carries![0])!.name)).toBeDefined();
    expect(groupOf(model, gate)!.parent).toBe(model); // (the castle has kept its own)
  });

  it('is the same one for everybody who asks for it of the same model, and another of another', () => {
    const model = castle(), part = namedBy(`${URL}#gate`, model);
    expect(namedBy(`${URL}#gate`, model)).toBe(part);
    expect(namedBy(`${URL}#portcullis`, model)).not.toBe(part);
    expect(namedBy(`${URL}#gate`, castle())).not.toBe(part);
  });

  it('is in the same file as the whole, which is what an address without such a name means', () => {
    const model = castle();
    expect(namedBy(URL, model)).toBe(model);
    expect([URL, `${URL}#gate`].map(fileIn)).toEqual([URL, URL]);
  });

  it('may be one that does not move, which the whole keeps as well: the ladder up a siege stair', () => {
    const URL = '/assets/props/buildings/oc6096-5.glb', model = new THREE.Group();
    for (const of of [0, 1, 2, 3]) {
      const corners = Array.from({ length: 700 }, (_, t) => [t, of, 0, t + 0.5, of, 0, t, of, 0.5]).flat();
      model.add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)), new THREE.MeshStandardMaterial()));
    }
    const whole = seen(model), ladder = namedBy(`${URL}#ladder`, model), is = seen(ladder);
    expect(is).toHaveLength(392);
    expect(is.filter((triangle) => !whole.includes(triangle))).toEqual([]);
    expect(seen(model)).toEqual(whole);
    expect(namedBy(`${URL}#ladder`, model)).toBe(ladder);
  });

  it.skipIf(!hasFile('/assets/props/buildings/oc6096-5.glb'))('is all of that ladder and nothing else (this machine only)', async () => {
    const stood = standUpright('oc6096-5#ladder', namedBy('/assets/props/buildings/oc6096-5.glb#ladder', await loadGlb('/assets/props/buildings/oc6096-5.glb')), 1);
    const { min, max } = new THREE.Box3().setFromObject(stood);
    expect(max.clone().sub(min).toArray()).toEqual([24, 51.1, 3.2].map((v) => expect.closeTo(v, 1)));
  });

  it('is an error to ask for if there is none of its kind', () => {
    expect(() => namedBy(`${URL}#beam`, castle())).toThrow('beam');
    expect(groupOfKind(new THREE.Group().add(castle()), 'portcullis').name).toMatch(/^portcullis /);
  });
});

describe('what an engine throws', () => {
  const told = (name: string) => throwings(movingPartsOf(name)!).map(({ turns, arm, load }) => [turns?.is, arm?.is, load.is]);

  it('lies on an arm or by itself, and on what turns with it', () => {
    expect(told('oc6096-4')).toEqual([[undefined, 'arm', 'stone']]);
    expect(told('oc1289')).toEqual([['turret', 'arm', 'stone']]);
    expect(told('oc6096b3')).toEqual([[undefined, 'arm', 'barrel'], [undefined, 'arm', 'barrel']]);
    expect(told('oc4801')).toEqual([['turret', undefined, 'bolt'], ['turret', undefined, 'bolt']]);
    expect(told('oc4806b2')).toEqual([['crossbow', undefined, 'bolt'], ['crossbow', undefined, 'bolt']]);
    expect(told('oc4806b3')).toEqual([[undefined, undefined, 'bolt'], [undefined, undefined, 'bolt']]);
  });

  it('is nothing, if it is no engine, whatever moves on it', () => {
    expect([told('oc6095-2'), told('oc6098-2')]).toEqual([[], []]);
  });

  it('is the same for the file that is a copy of another', () => {
    expect(movingPartsOf('cannon')).toBe(movingPartsOf('c3_cannon'));
    expect(movingPartsOf('l473800')).toBeUndefined();
  });
});
