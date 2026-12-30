import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { meshesOf } from '@/lib/meshesOf';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import type { ChestplateTier } from '@/game/types';
import { Armour } from './armor';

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

/** what somebody has on his body bone that is to be seen, by name */
const seenOn = (bone: THREE.Object3D) => meshesOf(bone).filter(({ visible }) => visible).map(({ name }) => name);

const helmeted = (rig: ReturnType<typeof bareRig>) => mountScene(createElement(Armour, { rig, helmet: true, plate: null }));

describe('a helmet', () => {
  it("goes on with its hood in place of what he has on his head, and it is his own face that looks out of it", async () => {
    const { rig, face, crown } = king();
    world = await helmeted(rig);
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
    world = await helmeted(rig);
    await world.unmount();
    world = null;
    expect([face.visible, crown.visible]).toEqual([true, true]);
    expect(rig.joints.head.children).toHaveLength(at);
  });
});

describe('a plate', () => {
  it("is another chest in place of his own, of its tier's; and taken off, his own is there again", async () => {
    const rig = bareRig(), { body } = rig.joints;
    body.add(Object.assign(new THREE.Mesh(), { name: 'his own' }));
    const worn = (plate: ChestplateTier | null) => createElement(Armour, { rig, helmet: false, plate });
    for (const [plate, chest] of [['iron', 'knightly'], ['forged', 'gilded'], ['crested', 'royal']] as const) {
      world = await mountScene(worn(plate));
      expect(seenOn(body)).toEqual([chest]);
      await world.unmount();
      world = null;
      expect(seenOn(body)).toEqual(['his own']);
    }
  });
});
