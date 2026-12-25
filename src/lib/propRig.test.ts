import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// The loader itself is real. What it loads from is stood in for: the rig lab's chart (the same parts for any asset named
// "zz-charted…", none for anything else) and the two file loaders — what the files of the next asset turn out to be
// is set per test in `NEXT`.
const NEXT = vi.hoisted(() => ({ files: 'no-mtl' as 'no-mtl' | 'no-obj' | 'empty' | 'flag' | 'wheel' }));
vi.mock('./rigParts', () => ({
  loadPartRoles: async () => ({}),
  partRolesFor: (id: string | undefined) => (
    id?.startsWith('zz-charted') ? { '001_cloth': 'flag', '002_disc': 'wheel_FL', '003_disc': 'wheel_inner_FL' } : null
  ),
}));
vi.mock('three/examples/jsm/loaders/MTLLoader.js', async (original) => {
  const { MTLLoader } = await original<typeof import('three/examples/jsm/loaders/MTLLoader.js')>();
  return {
    MTLLoader: class extends MTLLoader {
      override loadAsync = async () => {
        if (NEXT.files === 'no-mtl') throw new Error('404');
        return this.parse('', '');
      };
    },
  };
});
vi.mock('three/examples/jsm/loaders/OBJLoader.js', () => ({
  OBJLoader: class {
    setMaterials() { return this; }
    setPath() { return this; }
    async loadAsync() {
      if (NEXT.files === 'no-obj') throw new Error('404');
      const group = new THREE.Group();
      if (NEXT.files === 'flag') {
        // as the exporter leaves a model: up is -Y. A pole five units tall, and above it — further down -Y — a
        // cloth, off to one side
        const pole = new THREE.Mesh(new THREE.BoxGeometry(4, 5, 4).translate(0, -2.5, 0), new THREE.MeshPhongMaterial());
        pole.name = '000_pole';
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 0.2).translate(1, -5.5, 0), new THREE.MeshPhongMaterial());
        cloth.name = '001_cloth';
        group.add(pole, cloth);
      }
      if (NEXT.files === 'wheel') {
        // a wheel that turns about z, and its hub, which reaches out of it
        for (const [i, [size, thick]] of [[8, 2], [3, 3]].entries()) {
          const disc = new THREE.Mesh(new THREE.BoxGeometry(size, size, thick).translate(20, -4, 5), new THREE.MeshPhongMaterial());
          disc.name = `00${i + 2}_disc`;
          group.add(disc);
        }
      }
      return group;
    }
  },
}));

import { tall } from '@/testing/pieces';
import { loadRiggedProp } from './propRig';
import { UNIT } from './scale';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const warnings = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

describe('loadRiggedProp, when there is no rig to load', () => {
  it('for an asset the lab has not charted: resolves null and, in development, says which asset and why — once', async () => {
    const warn = warnings();
    expect(await loadRiggedProp('zz-uncharted', tall(3.2))).toBeNull();
    expect(warn.mock.calls).toEqual([['[propRig] "zz-uncharted" has no rig to load: the rig lab charted no parts for it (/assets/rigs/part_roles.json)']]);
    // the same asset at the same height is one cached load: asked again, it is not reported again
    expect(await loadRiggedProp('zz-uncharted', tall(3.2))).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('for a charted asset whose MTL, or whose OBJ, does not load: the same, naming the file', async () => {
    const warn = warnings();
    NEXT.files = 'no-mtl';
    expect(await loadRiggedProp('zz-charted-no-mtl', tall(2))).toBeNull();
    NEXT.files = 'no-obj';
    expect(await loadRiggedProp('zz-charted-no-obj', tall(2))).toBeNull();
    expect(warn.mock.calls).toEqual([
      ['[propRig] "zz-charted-no-mtl" has no rig to load: its MTL or its OBJ did not load (/assets/props/objrig/zz-charted-no-mtl.mtl, .obj)'],
      ['[propRig] "zz-charted-no-obj" has no rig to load: its MTL or its OBJ did not load (/assets/props/objrig/zz-charted-no-obj.mtl, .obj)'],
    ]);
  });

  it('for a charted asset whose OBJ holds no mesh: the same', async () => {
    NEXT.files = 'empty';
    const warn = warnings();
    expect(await loadRiggedProp('zz-charted-empty', tall(2))).toBeNull();
    expect(warn.mock.calls).toEqual([['[propRig] "zz-charted-empty" has no rig to load: its OBJ holds no mesh']]);
  });

  it('keeps quiet in a production build', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    NEXT.files = 'no-mtl';
    const warn = warnings();
    expect(await loadRiggedProp('zz-uncharted-in-production', tall(3.2))).toBeNull();
    expect(await loadRiggedProp('zz-charted-no-mtl-in-production', tall(2))).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('loadRiggedProp, when there is one', () => {
  it('hands back the model stood upright at the height asked for, each charted part a group pivoted at its own middle, and says nothing', async () => {
    NEXT.files = 'flag';
    const warn = warnings();
    const rig = (await loadRiggedProp('zz-charted-flag', tall(3)))!;
    // the cloth is the charted part; whatever the chart does not name is the body
    expect(Object.keys(rig.parts).sort()).toEqual(['body', 'flag']);
    rig.group.updateMatrixWorld(true);
    const whole = new THREE.Box3().setFromObject(rig.group);
    const flag = new THREE.Box3().setFromObject(rig.parts.flag);
    // six units tall as exported, three metres as asked, standing on the ground
    expect(whole.min.y).toBeCloseTo(0, 9);
    expect(whole.max.y).toBeCloseTo(3, 9);
    // upright: the cloth, furthest down -Y in the export, is the top half metre
    expect(flag.min.y).toBeCloseTo(2.5, 9);
    expect(flag.max.y).toBeCloseTo(3, 9);
    // pivoted: the part's group sits at the middle of its own geometry, which is centred on it
    expect(rig.parts.flag.position.toArray()).toEqual([1, -5.5, 0]);
    const mesh = rig.parts.flag.children[0] as THREE.Mesh;
    mesh.geometry.computeBoundingBox();
    const middle = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
    expect(middle.length()).toBeCloseTo(0, 9);
    // and, were it a wheel: about what it would turn, the way it is thinnest, and how large it is (metres)
    expect(rig.parts.flag.userData).toEqual({ role: 'flag', axle: new THREE.Vector3(0, 0, 1), radius: expect.closeTo(0.5, 9) });
    expect(warn).not.toHaveBeenCalled();
  });

  it('hands it back life size unless it is told how tall it is to be', async () => {
    NEXT.files = 'flag';
    const { group, parts } = (await loadRiggedProp('zz-charted-life-size'))!;
    group.updateMatrixWorld(true);
    expect(new THREE.Box3().setFromObject(group).max.y).toBeCloseTo(6 * UNIT, 9);
    expect(parts.flag.userData.radius).toBeCloseTo(UNIT, 9);
  });

  it('makes one of a wheel and its hub, which goes about the axle of both and is as large as the wheel', async () => {
    NEXT.files = 'wheel';
    const { parts } = (await loadRiggedProp('zz-charted-wheel'))!;
    expect(Object.keys(parts)).toEqual(['wheel_FL']);
    expect([parts.wheel_FL.children.length, parts.wheel_FL.position.toArray()]).toEqual([2, [20, -4, 5]]);
    expect(parts.wheel_FL.userData).toEqual({ role: 'wheel_FL', axle: new THREE.Vector3(0, 0, 1), radius: expect.closeTo(4 * UNIT, 9) });
  });
});
