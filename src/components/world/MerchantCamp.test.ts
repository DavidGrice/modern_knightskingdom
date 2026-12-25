import { createElement } from 'react';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { layOut } from '@/game/data/builds';
import { MERCHANT_CAMP_WALLS, MERCHANT_SPOT } from '@/game/data/trade';
import { quarterTurnOf } from '@/lib/math';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import MerchantCamp from './MerchantCamp';

let mounted: Mounted;
beforeAll(async () => { mounted = await mountScene(createElement(MerchantCamp)); });
afterAll(async () => { await mounted.unmount(); });

describe("the merchant's camp", () => {
  it('draws one wall piece per entry of the table, in its order, on the ground and facing as the table says', () => {
    const walls = mounted.scene.children;
    expect(walls.length).toBeGreaterThan(0);
    expect(walls.map((w) => ({ model: w.name, x: w.position.x, z: w.position.z, yaw: w.rotation.y }))).toEqual(MERCHANT_CAMP_WALLS);
  });

  it('each of them is the wall that the player can build, and as large as theirs', () => {
    MERCHANT_CAMP_WALLS.forEach(({ model, x, z, yaw }, i) => {
      const { category, made } = BUILDABLE_BY_ID[model], [across, high, deep] = layOut(made!).size;
      expect(category).toBe('walls');
      const [w, d] = quarterTurnOf(yaw) % 2 ? [deep, across] : [across, deep], stands = boxOf(mounted.scene.children[i]);
      for (const [corner, at] of [[stands.min, [x - w / 2, 0, z - d / 2]], [stands.max, [x + w / 2, high, z + d / 2]]] as const) {
        expect(corner.distanceTo(new THREE.Vector3(...at)), model).toBeLessThan(1e-4);
      }
    });
  });

  // the shape, not the numbers: where exactly each piece stands is the table's to say (and its seams are still to tune)
  it('walls the merchant in on three sides and leaves the fourth open', () => {
    const STRAIGHT = 'mc005', CORNER = 'mc001';
    const across = (w: { x: number }) => Math.abs(w.x - MERCHANT_SPOT.x) < 3;
    const side = (w: { x: number }) => (across(w) ? 'middle' : w.x < MERCHANT_SPOT.x ? 'west' : 'east');
    const where = (model: string) => MERCHANT_CAMP_WALLS.filter((w) => w.model === model).map((w) => side(w) + (w.z < MERCHANT_SPOT.z ? ' back' : ' front')).sort();
    // a straight across the back, a straight wing on each side reaching forward past him, a corner joining each wing to the back
    expect(where(STRAIGHT)).toEqual(['east front', 'middle back', 'west front']);
    expect(where(CORNER)).toEqual(['east back', 'west back']);
    // ...and nothing across the front: that is the gate
    expect(MERCHANT_CAMP_WALLS.some((w) => across(w) && w.z > MERCHANT_SPOT.z)).toBe(false);
    // every piece is part of his yard, not somewhere else on the map
    for (const w of MERCHANT_CAMP_WALLS) expect(Math.hypot(w.x - MERCHANT_SPOT.x, w.z - MERCHANT_SPOT.z)).toBeLessThan(10);
  });
});
