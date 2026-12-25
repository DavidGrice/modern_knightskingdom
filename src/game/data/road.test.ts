// The road is laid from the original's plates, one to a cell of its route.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GRID_UNIT } from '@/lib/scale';
import { hasFile, loadGlb } from '@/testing/assets';
import { PIECES, ROAD_TILE } from './road';

const plate = (id: string) => `/assets/props/scenery/${id}.glb`;

describe("the road's plates", () => {
  it.skipIf(!PIECES.every(({ id }) => hasFile(plate(id))))('are as wide as the cells they are laid in, on the building grid (this machine only)', async () => {
    for (const { id } of PIECES) {
      const { x, z } = new THREE.Box3().setFromObject(await loadGlb(plate(id))).getSize(new THREE.Vector3());
      expect([x * GRID_UNIT, z * GRID_UNIT], id).toEqual([expect.closeTo(ROAD_TILE, 4), expect.closeTo(ROAD_TILE, 4)]);
    }
  });
});
