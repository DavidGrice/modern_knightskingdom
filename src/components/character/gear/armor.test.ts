import { createElement } from 'react';
import { createPortal } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import { Helmet } from './armor';

const named = (name: string) => Object.assign(new THREE.MeshPhongMaterial(), { name });
// (as in the files: the pictures are the faces, 112 the good knight's and 115 the King's)
const hood = [named('tex112_s50t0'), named('glit046_s50t0'), named('glit018_s50t0')];
vi.mock('@/lib/rig/moulds', () => ({
  loadMould: async ({ mould }: { mould: string }) => Object.assign(new THREE.Mesh(undefined, mould === 'hood' ? hood : named('glit038_s50t0')), { name: mould }),
}));

let world: Mounted | null = null;
afterEach(async () => { await world?.unmount(); world = null; });

const king = () => {
  const rig = bareRig(), crown = new THREE.Mesh(undefined, named('glit034_s50t0'));
  const face = new THREE.Mesh(undefined, [named('tex115_s50t0'), named('glit018_s50t0')]);
  rig.joints.head.add(face, crown);
  return { rig, face, crown };
};

describe('a helmet', () => {
  it("goes on with its hood in place of what he has on his head, and it is his own face that looks out of it", async () => {
    const { rig, face, crown } = king();
    world = await mountScene(createPortal(createElement(Helmet, { rig }), rig.joints.head));
    expect([face.visible, crown.visible]).toEqual([false, false]);
    const [helmet, on] = ['helmet', 'hood'].map((name) => rig.joints.head.getObjectByName(name) as THREE.Mesh);
    expect([helmet.visible, on.visible]).toEqual([true, true]);
    expect((on.material as THREE.Material[]).map(({ name }) => name)).toEqual(['tex115_s50t0', 'glit046_s50t0', 'glit018_s50t0']);
    // the hood that all of them are copies of still has the face it came with
    expect(hood[0].name).toBe('tex112_s50t0');
  });

  it('taken off, leaves him as he was', async () => {
    const { rig, face, crown } = king();
    const at = rig.joints.head.children.length;
    world = await mountScene(createPortal(createElement(Helmet, { rig }), rig.joints.head));
    await world.unmount();
    world = null;
    expect([face.visible, crown.visible]).toEqual([true, true]);
    expect(rig.joints.head.children).toHaveLength(at);
  });
});
