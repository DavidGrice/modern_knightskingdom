import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile } from '@/testing/assets';
import { materialsOf } from '../meshesOf';
import { PolishedMaterial } from '../polish';
import { loadDonor } from './donors';
import { UNIT } from './figures';
import { loadMould, MOULDS, type Mould } from './moulds';

describe.skipIf(!hasFile('/assets/minifigs/minifigkingleo01.obj'))("the original's things to hold and wear (this machine only)", () => {
  it('are each as large as there, and stand in the hand as there: from the middle of the ring of its fingers', async () => {
    const boxes: Record<string, string> = {};
    for (const mould of Object.keys(MOULDS) as Mould[]) {
      const { geometry } = await loadMould({ mould });
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!, units = (v: THREE.Vector3) => v.toArray().map((n) => Math.round(n / UNIT) + 0);
      boxes[mould] = `${units(min)} to ${units(max)}`;
    }
    // left, up and ahead; a stud is 8 of these
    expect(boxes).toMatchInlineSnapshot(`
      {
        "arrow": "-12,1,-1 to 12,7,1",
        "axe": "-2,-14,-2 to 2,35,11",
        "bolt": "-2,8,-8 to 2,9,8",
        "bow": "-12,-21,-2 to 2,29,2",
        "bullshield": "-14,-8,-2 to 14,8,5",
        "crossbow": "-12,-1,-10 to 12,8,16",
        "greatsword": "-2,-9,-7 to 2,36,7",
        "halberd": "-2,-17,-9 to 2,55,14",
        "helmet": "-8,1,-19 to 8,17,9",
        "hood": "-7,-4,-7 to 7,12,7",
        "lance": "-8,-2,-10 to 36,8,50",
        "lionshield": "-8,-8,-6 to 8,10,4",
        "spear": "-2,-14,-3 to 2,44,3",
        "sword": "-1,-5,-5 to 1,26,6",
      }
    `);
  });

  it('are one of each for everybody, and one of each steel', async () => {
    const plain = await loadMould({ mould: 'halberd' });
    expect(await loadMould({ mould: 'halberd' })).toBe(plain);
    const blued = await loadMould({ mould: 'halberd', steel: 'blued' });
    expect(await loadMould({ mould: 'halberd', steel: 'blued' })).toBe(blued);
    expect(blued).not.toBe(plain);
    expect(blued.geometry).toBe(plain.geometry);
    // (it is of two colours, and each goes the same part of the way to blue)
    const colours = (thing: THREE.Mesh) => materialsOf(thing).map((material) => (material as THREE.MeshPhongMaterial).color);
    expect(new Set(colours(plain).map((colour) => colour.getHexString())).size).toBe(2);
    const blue = new THREE.Color('#6f7480');
    colours(plain).forEach((was, i) => expect(colours(blued)[i].b - was.b).toBeCloseTo((blue.b - was.b) * 0.375, 6));
  });

  it("are polished as the King's own sword and crown are", async () => {
    const [sword, crown] = [await loadMould({ mould: 'greatsword' }), (await loadDonor('minifigkingleo01')).parts.get(27)!];
    for (const [steel, own] of [['silver', sword], ['gold', crown]] as const) {
      const { material, geometry } = await loadMould({ mould: 'halberd', steel });
      expect(material).toBeInstanceOf(PolishedMaterial);
      expect((material as PolishedMaterial).color.getHexString()).toBe((own.material as PolishedMaterial).color.getHexString());
      expect(geometry).toBe((await loadMould({ mould: 'halberd' })).geometry);
    }
  });
});
