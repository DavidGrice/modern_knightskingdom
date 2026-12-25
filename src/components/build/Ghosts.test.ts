// What the build view shows of pieces that do not stand there yet, or are about to go: the piece itself where it would be, in
// one tone that one sees through, and the ground it takes. However many there are, each kind of them is drawn at once.
import { createElement } from 'react';
import * as THREE from 'three';
import { create } from 'zustand';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
/** the stone of a wall is half a metre to the south of its model's middle here */
vi.mock('@/game/collisionShapes', () => ({
  shapeFor: (type: string) => (type === 'mc006' ? [{ cx: 0, cy: 1, cz: 0.5, hx: 4, hy: 1, hz: 0.4 }] : null), shapesLoaded: () => true,
}));

import { BUILDABLE_BY_ID, heightOf, standsAt } from '@/game/data/buildables';
import { PASS, seeThrough, TONES } from '@/lib/seeThrough';
import { boxOf, rowsOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import Ghosts, { Footprints, type Ghost } from './Ghosts';

const ghost = (type: string, over: Partial<Ghost> = {}): Ghost => ({ type, x: 0, z: 0, rot: 0, tone: 'free', ...over });

/** what is to be drawn, for a test in which that changes while it is looked at */
const useDrawn = create<{ of: readonly Ghost[]; rising?: number }>(() => ({ of: [] }));
const Drawn = ({ as }: { as: typeof Ghosts | typeof Footprints }) => createElement(as, useDrawn());

let mounted: Mounted;
const batches = () => mounted.scene.children as THREE.InstancedMesh[];
async function draw(as: typeof Ghosts | typeof Footprints, of: readonly Ghost[], rising?: number) {
  useDrawn.setState({ of, rising }, true);
  mounted = await mountScene(createElement(Drawn, { as }));
  return batches();
}
const roughly = (rows: number[][]) => rows.map((row) => row.map((v) => expect.closeTo(v, 5)));
beforeEach(() => useDrawn.setState({ of: [] }, true));
afterEach(async () => { await mounted.unmount(); });

describe('pieces that are not there yet', () => {
  it('are drawn all of one kind and in one tone at once, and nothing if there are none', async () => {
    const all = [
      ghost('fence'), ghost('mc006', { x: 8 }), ghost('fence', { x: 3 }), ghost('fence', { x: 6, tone: 'refused' }), ghost('mc006', { x: 16 }),
    ];
    const drawn = await draw(Ghosts, all);
    // twice each: what is in front is found out first, and is painted then
    expect(drawn.map(({ count, material }) => [count, material])).toEqual([
      [2, seeThrough('free').front], [2, seeThrough('free').tone],
      [2, seeThrough('free').front], [2, seeThrough('free').tone],
      [1, seeThrough('refused').front], [1, seeThrough('refused').tone],
    ]);
    expect(drawn[0].geometry).toBe(drawn[1].geometry);
    await mounted.change(() => useDrawn.setState({ of: [] }));
    expect(batches()).toEqual([]);
  });

  it('are where each would stand: its stone on its square, turned as it is, and as large', async () => {
    const all = [
      ghost('mc006', { x: 10, y: 2, z: 20 }), ghost('mc006', { x: 30, z: 20, rot: 1 }), ghost('mc006', { x: 50, z: 20, rot: 1, yaw: 1.2, scale: 1.5 }),
    ];
    for (const batch of await draw(Ghosts, all)) {
      expect(rowsOf(batch)).toEqual(roughly(all.map((one) => { const { x, y, z, turn, scale } = standsAt(one); return [x, y, z, turn, scale]; })));
      expect(rowsOf(batch)[0].slice(0, 3)).toEqual([10, 2, 19.5].map((v) => expect.closeTo(v, 5)));
    }
  });

  it('are the pieces themselves, and cast no shadow', async () => {
    const [w, h, d] = BUILDABLE_BY_ID.barrel.size;
    for (const batch of await draw(Ghosts, [ghost('barrel')])) {
      const { min, max } = new THREE.Box3().setFromBufferAttribute(batch.geometry.getAttribute('position') as THREE.BufferAttribute);
      expect([...min, ...max]).toEqual([-w / 2, 0, -d / 2, w / 2, h, d / 2].map((v) => expect.closeTo(v, 5)));
      expect([batch.castShadow, batch.receiveShadow, batch.frustumCulled]).toEqual([false, false, false]);
    }
  });

  it('show how long the button has been held: the plan of the site rises in them, from the lowest foot to the highest top', async () => {
    const all = [ghost('barrel', { y: 1 }), ghost('fence', { x: 4, y: 3, scale: 2, tone: 'refused' })], top = 3 + 2 * heightOf('fence');
    const drawn = await draw(Ghosts, all, 0);
    /** which of a batch's tones is to be seen at a height, if any of it is */
    const seenAt = (y: number) => drawn.map(({ material }) => {
      const { color, colorWrite, clippingPlanes } = material as THREE.MeshLambertMaterial;
      return colorWrite && clippingPlanes!.every((plane) => plane.distanceToPoint(new THREE.Vector3(0, y, 0)) >= 0) ? `#${color.getHexString()}` : null;
    });
    const { planned, free, refused } = TONES;
    // what is in front is found out for all of a piece at once
    expect(drawn.map(({ renderOrder }) => renderOrder)).toEqual([PASS.front, PASS.tone, PASS.tone, PASS.front, PASS.tone, PASS.tone]);
    expect(drawn[0].material).toBe(seeThrough('free').front);
    for (const [i, { geometry }] of drawn.entries()) expect(geometry).toBe(drawn[i < 3 ? 0 : 3].geometry);
    for (const rising of [0, 0.5, 1]) {
      await mounted.change(() => useDrawn.setState({ rising }));
      const level = 1 + (top - 1) * rising;
      expect(seenAt(level + 0.001), `${rising}`).toEqual([null, free, null, null, refused, null]);
      expect(seenAt(level - 0.001), `${rising}`).toEqual([null, null, planned, null, null, planned]);
    }
    // (what else is drawn in these tones is not cut off with them)
    for (const tone of ['planned', 'free', 'refused'] as const) expect(seeThrough(tone).tone.clippingPlanes).toBeNull();
  });
});

describe('the ground a piece takes', () => {
  it('is as large as the catalogue has it and where the piece is put down, a little over the ground, however large the piece is', async () => {
    const [w, , d] = BUILDABLE_BY_ID.mc006.size;
    const all = [ghost('mc006', { x: 10, y: 2, z: 20, scale: 1.5 }), ghost('mc006', { x: 30, z: 20, rot: 1 }), ghost('mc006', { x: 50, z: 20, rot: 1, yaw: 1.2 })];
    const drawn = await draw(Footprints, all);
    expect(drawn).toHaveLength(2);
    for (const batch of drawn) {
      const { min, max } = boxOf(new THREE.Mesh(batch.geometry));
      expect([...min, ...max]).toEqual([-w / 2, 0, -d / 2, w / 2, 0, d / 2].map((v) => expect.closeTo(v, 5)));
      expect(rowsOf(batch)).toEqual(roughly([[10, 2.07, 20, 0, 1], [30, 0.07, 20, Math.PI / 2, 1], [50, 0.07, 20, 1.2, 1]]));
    }
  });

  it('is a patch with a frame round it, in the tone of the piece; and the frame is seen through all that stands before it', async () => {
    const [ground, frame] = await draw(Footprints, [ghost('mc006', { tone: 'refused' })]);
    const [under, round] = [ground, frame].map(({ material }) => material as THREE.MeshBasicMaterial);
    expect([under, round].map((m) => [m.color.getHexString(), m.transparent, m.depthWrite, m.depthTest])).toEqual([
      ['e04434', true, false, true], ['e04434', true, false, false],
    ]);
    // there is nothing of the frame but along its edges
    const [w, , d] = BUILDABLE_BY_ID.mc006.size, look = new THREE.Raycaster();
    const hits = (batch: THREE.InstancedMesh, x: number, z: number) => {
      look.set(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0));
      return look.intersectObject(new THREE.Mesh(batch.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))).length > 0;
    };
    const spots = [[0, 0], [w / 2 - 0.04, 0.3], [-w / 2 + 0.04, 0.3], [0.3, d / 2 - 0.04], [0.3, -d / 2 + 0.04], [w / 2 - 0.12, d / 2 - 0.12]];
    expect(spots.map(([x, z]) => hits(ground, x, z))).toEqual([true, true, true, true, true, true]);
    expect(spots.map(([x, z]) => hits(frame, x, z))).toEqual([false, true, true, true, true, false]);
  });

  it('is let go of when it is no more drawn', async () => {
    const drawn = await draw(Footprints, [ghost('barrel')]), gone = vi.fn();
    for (const { geometry, material } of drawn) {
      geometry.addEventListener('dispose', gone);
      (material as THREE.Material).addEventListener('dispose', gone);
    }
    await mounted.change(() => useDrawn.setState({ of: [] }));
    expect(gone).toHaveBeenCalledTimes(4);
  });
});
