// Laid bricks as they are drawn: each where it was laid, in its own colour, with real studs only near whoever looks.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Brick } from '@/game/data/builds';
import { measured } from '@/game/data/modelSizes';
import { UNIT } from '@/lib/scale';
import { mountScene, type Mounted } from '@/testing/scene';
import Brickwork from './Brickwork';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

const WIDE = 'basic/18_l300800', ONE = 'basic/00_l300500';
const BRICKS: Brick[] = [
  { what: WIDE, at: [0, 0, 0], colour: '#ff0000' }, { what: WIDE, at: [20, 3, 0], turn: 1, colour: '#0000ff' }, { what: ONE, at: [0, 0, 40], colour: '#ffffff' },
];
const STUD = 8 * UNIT;

let mounted: Mounted | null = null;
afterEach(async () => { await mounted?.unmount(); mounted = null; });

async function laid(as: { casts?: boolean } = {}) {
  mounted = await mountScene(createElement(Brickwork, { of: BRICKS, ...as }));
  await mounted.frames(1);
  const batches: THREE.InstancedMesh[] = [];
  mounted.scene.traverse((o) => { if (o instanceof THREE.InstancedMesh) batches.push(o); });
  const studs = batches.find(({ geometry }) => geometry instanceof THREE.CylinderGeometry)!;
  return { studs, bricks: batches.filter((one) => one !== studs) };
}

describe('laid bricks', () => {
  it('are one batch to a kind, each brick where it was laid and in its own colour', async () => {
    const { bricks } = await laid();
    expect(bricks.map(({ count }) => count).toSorted()).toEqual([1, 2]);
    const wide = bricks.find(({ count }) => count === 2)!, at = new THREE.Matrix4(), tint = new THREE.Color(), box = new THREE.Box3(), [w, , d] = measured(WIDE);
    wide.geometry.computeBoundingBox();
    [0, 1].forEach((i) => {
      wide.getMatrixAt(i, at);
      const middle = box.copy(wide.geometry.boundingBox!).applyMatrix4(at).getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      expect([middle.x, middle.z, box.min.y]).toEqual([expect.closeTo(i * 20 * STUD, 6), expect.closeTo(0, 6), expect.closeTo(i * 9.6 * UNIT, 6)]);
      expect([size.x, size.z]).toEqual((i ? [d, w] : [w, d]).map((v) => expect.closeTo(v * UNIT, 6)));
      wide.getColorAt(i, tint);
      expect(tint.getHexString()).toBe(i ? '0000ff' : 'ff0000');
    });
    expect((wide.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('ffffff'); // (else it would dye them all)
  });

  it('cast no shadow if they are a room, and have them cast on them for all that', async () => {
    for (const casts of [undefined, false]) {
      const { bricks } = await laid({ casts });
      expect(bricks.map(({ castShadow, receiveShadow }) => [castShadow, receiveShadow])).toEqual(bricks.map(() => [casts !== false, true]));
      await mounted!.unmount();
    }
    mounted = null;
  });

  it('have their studs in the round only near whoever looks', async () => {
    const { studs } = await laid(), { camera, frames } = mounted!;
    const all = BRICKS.reduce((sum, { what }) => sum + Math.round(measured(what)[0] * measured(what)[2] / 64), 0);
    const from = async (x: number, y: number, z: number) => { camera.position.set(x, y, z); camera.updateMatrixWorld(); await frames(1); return studs.count; };
    expect(await from(0, 1.6, 2)).toBe(all);
    expect(await from(0, 1.6, 40 * STUD + 14)).toBe(1); // (only the farthest of the three is within reach)
    expect(await from(100, 1.6, 0)).toBe(0);
  });
});
