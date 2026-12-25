// A rail with what leans on it: in a room of the watch tower, and in the yard as the Weapons Rack that one can build.
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { hasFile } from '@/testing/assets';
import { boxOf } from '@/testing/measure';
import { mountScene } from '@/testing/scene';
import { meshesOf } from '@/lib/meshesOf';
import { loadMould } from '@/lib/rig/moulds';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { WeaponRail } from './Rail';

describe('the weapons rack', () => {
  it.skipIf(!hasFile('/assets/minifigs/minifigkingleo01.obj'))('takes up the room the catalogue gives it, with all that leans on it (this machine only)', async () => {
    const [w, h, d] = BUILDABLE_BY_ID.weapons_rack.size;
    await Promise.all((['spear', 'axe', 'sword', 'lionshield'] as const).map((mould) => loadMould({ mould })));
    const mounted = await mountScene(createElement(WeaponRail, { width: w }));
    expect(meshesOf(mounted.scene)).toHaveLength(3 + 5); // two posts and the rail; two spears, an axe, a sword and a shield
    const { min, max } = boxOf(mounted.scene);
    await mounted.unmount();
    for (const [is, told] of [[min.x, -w / 2], [max.x, w / 2], [min.y, 0], [max.y, h], [min.z, -d / 2], [max.z, d / 2]]) {
      expect(Math.abs(is - told)).toBeLessThan(0.03);
    }
  });
});
