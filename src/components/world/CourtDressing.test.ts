import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./Torch', async () => {
  const { createElement } = await import('react');
  return { default: () => createElement('object3D', { name: 'torch' }) };
});

import { NPC_BY_ID } from '@/game/data/npcs';
import { NPC_KING } from '@/game/data/world';
import { SCOPED_DESTINATIONS, WORLD_DESTINATION_BY_ID, placeAt } from '@/game/data/worlds';
import { inFrontOf } from '@/game/facing';
import { mountGround, sampleTemplateGroundY, unmountGround } from '@/game/ground';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import { DestinationCourtDressing } from './CourtDressing';
import { Grounded } from './SceneDressing';

let mounted: Mounted | null = null;
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  unmountGround();
});

const THRONE = '/assets/props/castle_accessories/10_l407900.glb';
const BANNER = 'banner'; // (a piece of the catalogue)

/** the dressing of a destination as DestinationScope.tsx draws it, in a group at its origin, on ground that rises to the
 *  east: whatever stands on it is as high as its own spot */
async function dress(id: string): Promise<void> {
  const dest = WORLD_DESTINATION_BY_ID[id], { x, z } = dest.origin;
  mountGround(id, plate(x, 20, z, 200, 0.05));
  mounted = await mountScene(createElement('group', { position: [x, 0, z] }, createElement(DestinationCourtDressing, { dest })));
  mounted.scene.updateMatrixWorld(true);
}
/** where everything called `name` stands */
const spots = (name: string): THREE.Vector3[] => mounted!.scene.getObjectsByProperty('name', name).map((o) => o.getWorldPosition(new THREE.Vector3()));
/** what the game makes itself there, of boxes: all that is not a model (which goes by a name) */
const boxes = (): { box: THREE.Box3; color: string }[] => {
  const all: { box: THREE.Box3; color: string }[] = [];
  const look = (o: THREE.Object3D) => {
    if (o.name) return;
    if (o instanceof THREE.Mesh) all.push({ box: new THREE.Box3().setFromObject(o), color: `#${new THREE.Color(o.material.color).getHexString()}` });
    o.children.forEach(look);
  };
  look(mounted!.scene);
  return all;
};
const groundAt = ({ x, z }: { x: number; z: number }) => sampleTemplateGroundY(x, z);

describe("the King's Approach", () => {
  const { queen, john } = NPC_BY_ID;

  it('has the throne at the King’s back, on a dais that leaves him and the Queen the ground before it', async () => {
    await dress('template-01');
    const [{ box: dais }] = boxes(), [throne] = spots(THRONE), floor = groundAt(NPC_KING);
    expect(boxes()).toHaveLength(1);
    // they look north, so what is behind them is to the south
    expect([throne.x, throne.y - dais.max.y]).toEqual([expect.closeTo(NPC_KING.x, 2), expect.closeTo(0, 5)]);
    expect(throne.z).toBeGreaterThan(dais.min.z);
    expect(dais.min.z).toBeGreaterThan(Math.max(NPC_KING.z, queen.z) + 0.5);
    expect(dais.min.z).toBeLessThan(NPC_KING.z + 3);
    expect(dais.min.y).toBeCloseTo(floor, 4);
    // whoever sits in it looks where the King looks: north, and he is on the model's front (+z)
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(mounted!.scene.getObjectByName(THRONE)!.getWorldQuaternion(new THREE.Quaternion()));
    expect(front.z).toBeCloseTo(-1, 9);
    // a banner and a torch to either side
    for (const pair of [spots(BANNER), spots('torch')]) {
      expect(pair.map((p) => Math.sign(p.x - NPC_KING.x)).sort()).toEqual([-1, 1]);
      expect(pair[0].x + pair[1].x).toBeCloseTo(2 * NPC_KING.x, 2);
    }
    // (one of the banners the other's mirror image)
    expect(mounted!.scene.getObjectsByProperty('name', BANNER).map((o) => Math.sign(o.matrixWorld.determinant())).sort()).toEqual([-1, 1]);
  });

  it('has John’s stores round him on the ground, and nothing where one stands to talk to him', async () => {
    await dress('template-01');
    const stores: THREE.Vector3[] = [];
    mounted!.scene.traverse((o) => { if (o.name.includes('/scenery/')) stores.push(o.getWorldPosition(new THREE.Vector3())); });
    expect(stores).toHaveLength(4);
    const talking = inFrontOf(john);
    for (const s of stores) {
      expect(s.y).toBeCloseTo(groundAt(john), 4);
      const [toHim, toVisitor] = [john, talking].map((p) => Math.hypot(s.x - p.x, s.z - p.z));
      expect(toHim).toBeGreaterThan(2);
      expect(toHim).toBeLessThan(5);
      expect(toVisitor).toBeGreaterThan(1.5);
    }
  });
});

describe('the Tourney Grounds', () => {
  it('fly a pennant at either end of the tilt, each on its own ground, the blue one on Richard’s side', async () => {
    await dress('template-02');
    const flown = boxes().filter(({ color }) => color !== '#6b4a2a'), { richard } = NPC_BY_ID;
    expect(flown.map(({ color }) => color)).toEqual(['#b03a2e', '#2e5fb0']);
    const [red, blue] = (['redPennant', 'bluePennant'] as const).map((name) => placeAt('template-02', name));
    [red, blue].forEach((at, i) => {
      expect(flown[i].box.distanceToPoint(new THREE.Vector3(at.x, groundAt(at) + 2.6, at.z))).toBeLessThan(0.5);
    });
    expect(Math.abs(blue.z - richard.z)).toBeLessThan(Math.abs(red.z - richard.z));
  });
});

describe('every other destination', () => {
  it('is dressed by nobody here', async () => {
    for (const id of SCOPED_DESTINATIONS) {
      if (id === 'template-01' || id === 'template-02') continue;
      await dress(id);
      expect(mounted!.scene.children[0].children, id).toHaveLength(0);
      await mounted!.unmount();
      mounted = null;
    }
  });
});

describe('Grounded', () => {
  it('stands a piece on the ground at a spot of the world, in the group of its destination or in none', async () => {
    const origin = { x: 1300, z: 1000 }, at = { x: 1309, z: 975.5, lift: 0.5, yaw: 1 };
    mountGround('template-02', plate(origin.x, 20, origin.z, 100, 0.05));
    mounted = await mountScene([
      createElement(Grounded, { ...at, key: 'bare', children: createElement('object3D', { name: 'piece' }) }),
      createElement('group', { key: 'scope', position: [origin.x, 0, origin.z] },
        createElement(Grounded, { ...at, originOffset: origin, children: createElement('object3D', { name: 'piece' }) })),
    ]);
    mounted.scene.updateMatrixWorld(true);
    const pieces = mounted.scene.getObjectsByProperty('name', 'piece');
    expect(pieces).toHaveLength(2);
    for (const piece of pieces) {
      expect(piece.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([expect.closeTo(1309, 3), expect.closeTo(20 + 9 * 0.05 + 0.5, 3), expect.closeTo(975.5, 3)]);
      expect(piece.parent!.rotation.y).toBe(1);
    }
  });

  it('stands on the ground as soon as there is one: it loads after what stands on it', async () => {
    mounted = await mountScene(createElement(Grounded, { x: 5, z: 0, children: createElement('object3D', { name: 'piece' }) }));
    expect(mounted.scene.getObjectByName('piece')!.parent!.position.y).toBe(0);
    await mounted.change(() => mountGround('template-02', plate(0, 7, 0, 10)));
    expect(mounted.scene.getObjectByName('piece')!.parent!.position.y).toBe(7);
  });
});
