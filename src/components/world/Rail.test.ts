// A rail with what leans on it: in a room of the watch tower, and in the yard as the Weapons Rack that one can build.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
// (where the original's files are not, blocks as large as what a pickaxe is made of, which moulds.test.ts has the sizes of)
vi.mock('@/lib/rig/moulds', async (original) => ((await import('@/testing/assets')).hasFile(KING) ? original() : {
  loadShaft: async ({ from, to }: Sawn) => block([-1.6, from, -1.6], [1.6, to, 1.6]),
  loadMould: async ({ mould }: Made) => (mould === 'horns' ? leaning(block([-12, -1.5, -1.5], [12, 7.6, 1.5])) : new THREE.Mesh()),
}));

import { hasFile } from '@/testing/assets';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import { meshesOf } from '@/lib/meshesOf';
import { loadMould, type Made, type Sawn } from '@/lib/rig/moulds';
import { UNIT } from '@/lib/scale';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { layOut } from '@/game/data/builds';
import { MADE } from '@/game/data/dressing';
import { railOf } from '@/game/data/hallBuilds';
import { ToolRail, WeaponRail } from './Rail';

const KING = vi.hoisted(() => '/assets/minifigs/minifigkingleo01.obj');
/** (the horns lean forward on their helmet) */
const leaning = (horns: THREE.Mesh) => { horns.geometry.rotateX(Math.atan2(4, 6.5)).translate(0.3 * UNIT, 15.9 * UNIT, 4.4 * UNIT); return horns; };
const block = ([x0, y0, z0]: number[], [x1, y1, z1]: number[]) => new THREE.Mesh(
  new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).scale(UNIT, UNIT, UNIT),
);

let mounted: Mounted | null = null;
afterEach(async () => { await mounted?.unmount(); mounted = null; });
/** the rail itself, laid of bricks, is the first there */
const railIn = (scene: THREE.Object3D) => boxOf(scene.children[0].children[0]);

describe('the weapons rack', () => {
  it('has its rail in the middle of its ground, as long as that', async () => {
    mounted = await mountScene(createElement(WeaponRail));
    const { min, max } = railIn(mounted.scene), [w, h, d] = layOut(railOf(5)).size;
    expect([min.x, min.y, min.z, max.x, max.y, max.z]).toEqual([-w / 2, 0, -d / 2, w / 2, h, d / 2].map((v) => expect.closeTo(v, 6)));
    expect(w).toBeCloseTo(BUILDABLE_BY_ID.weapons_rack.size[0], 9);
  });

  it.skipIf(!hasFile(KING))('takes up the room the catalogue gives it, with all that leans on it (this machine only)', async () => {
    const [w, h, d] = BUILDABLE_BY_ID.weapons_rack.size;
    await Promise.all((['spear', 'axe', 'sword', 'lionshield'] as const).map((mould) => loadMould({ mould })));
    mounted = await mountScene(createElement(WeaponRail));
    const [rail, ...weapons] = mounted.scene.children[0].children;
    expect(meshesOf(rail).length).toBeGreaterThan(0);
    expect(weapons.flatMap(meshesOf)).toHaveLength(5); // two spears, an axe, a sword and a shield
    const { min, max } = boxOf(mounted.scene);
    for (const [is, told] of [[min.x, -w / 2], [max.x, w / 2], [min.y, 0], [max.y, h]]) expect(Math.abs(is - told)).toBeLessThan(0.03);
    expect([min.z > -d / 2, max.z < d / 2 + 0.06]).toEqual([true, true]);
    // the shield stands on the rail
    expect(boxOf(weapons[4]).min.y).toBeCloseTo(railIn(mounted.scene).max.y, 1);
  });
});

describe('the rail with tools', () => {
  it('has the hammer and the pickaxe before it, with their ends on the ground, and neither head in it', async () => {
    mounted = await mountScene(createElement(ToolRail));
    const [, ...tools] = mounted.scene.children[0].children, rail = railIn(mounted.scene), [w, h] = MADE.toolRail;
    expect(tools).toHaveLength(2);
    for (const tool of tools) {
      const { min, max } = boxOf(tool);
      expect([Math.abs(min.y) < 0.03, max.y > rail.max.y, max.y <= h, max.x <= w / 2, min.x >= -w / 2], `${tool.position.x}`).toEqual([true, true, true, true, true]);
      // what of them is as low as the rail's own beam is before it: the parts that are thicker than a shaft
      for (const mesh of meshesOf(tool)) {
        const part = boxOf(mesh), thick = Math.min(part.max.x - part.min.x, part.max.z - part.min.z) > 0.2;
        if (thick && part.max.y > rail.max.y - 0.28 && part.min.y < rail.max.y) expect(part.min.z).toBeGreaterThan(rail.max.z - 0.02);
      }
    }
  });
});
