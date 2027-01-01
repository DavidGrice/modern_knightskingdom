import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile } from '@/testing/assets';
import { materialsOf } from '../meshesOf';
import { pictureOn } from '../modelPictures';
import { PolishedMaterial } from '../polish';
import { loadDonor } from './donors';
import { UNIT } from '../scale';
import { gripOn, metalOn } from './finishes';
import { loadMould, loadShaft, MOULDS, type Made, type Mould } from './moulds';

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
        "gilded": "-8,-1,-3 to 8,12,5",
        "greatsword": "-2,-9,-7 to 2,36,7",
        "halberd": "-2,-17,-9 to 2,55,14",
        "helmet": "-8,1,-19 to 8,17,9",
        "hood": "-7,-4,-7 to 7,12,7",
        "horns": "-12,14,3 to 12,22,9",
        "knightly": "-8,-1,-3 to 8,12,5",
        "lance": "-8,-2,-10 to 36,8,50",
        "lionshield": "-8,-8,-6 to 8,10,4",
        "royal": "-8,-1,-3 to 8,12,5",
        "spear": "-2,-14,-3 to 2,44,3",
        "sword": "-1,-5,-5 to 1,26,6",
      }
    `);
  });

  it('are one of each for everybody, and one of each metal and grip', async () => {
    const plain = await loadMould({ mould: 'halberd' });
    expect(await loadMould({ mould: 'halberd' })).toBe(plain);
    const blued = await loadMould({ mould: 'halberd', metal: 'blued', grip: 'ash' });
    expect(await loadMould({ mould: 'halberd', metal: 'blued', grip: 'ash' })).toBe(blued);
    expect(await loadMould({ mould: 'halberd', metal: 'blued' })).not.toBe(blued);
    // they share their corners, and what is of the same stuff its material
    expect(blued.geometry).not.toBe(plain.geometry);
    expect(blued.geometry.getAttribute('position')).toBe(plain.geometry.getAttribute('position'));
    const [ash, metal] = materialsOf(blued), sword = await loadMould({ mould: 'sword', metal: 'blued', grip: 'ash' });
    expect(new Set(materialsOf(sword))).toEqual(new Set([ash, metal]));
  });

  it('are of their metal where they are of metal, and of their grip where the hand has hold of them', async () => {
    /** from where to where up and down each stuff is found, in units (a crossbow: from back to front) */
    const where = async (made: Made, along: 'y' | 'z' = 'y') => {
      const thing = await loadMould(made), corners = thing.geometry.getAttribute('position'), index = thing.geometry.index!;
      expect(index.count).toBe((await loadMould({ mould: made.mould })).geometry.getAttribute('position').count);
      const materials = materialsOf(thing);
      return Object.fromEntries(thing.geometry.groups.map(({ start, count, materialIndex }) => {
        const at = Array.from({ length: count }, (_, i) => (along === 'y' ? corners.getY(index.getX(start + i)) : corners.getZ(index.getX(start + i))) / UNIT);
        const of = materials[materialIndex!], is = of === metalOn(of, 'steel', 'oak') ? 'steel' : of === gripOn(of, 'steel', 'oak') ? 'oak' : 'own';
        return [is, `${Math.round(Math.min(...at))} to ${Math.round(Math.max(...at))}`];
      }));
    };
    const metal = 'steel', grip = 'oak';
    expect(await where({ mould: 'sword', metal, grip })).toMatchInlineSnapshot(`
      {
        "oak": "-5 to 3",
        "steel": "3 to 26",
      }
    `);
    expect(await where({ mould: 'greatsword', metal, grip })).toMatchInlineSnapshot(`
      {
        "oak": "-5 to 3",
        "steel": "-9 to 36",
      }
    `);
    expect(await where({ mould: 'halberd', metal, grip })).toMatchInlineSnapshot(`
      {
        "oak": "-17 to 39",
        "steel": "33 to 55",
      }
    `);
    expect(await where({ mould: 'spear', metal, grip })).toMatchInlineSnapshot(`
      {
        "oak": "-14 to 26",
        "steel": "25 to 44",
      }
    `);
    expect(await where({ mould: 'crossbow', metal, grip }, 'z')).toMatchInlineSnapshot(`
      {
        "oak": "-10 to 14",
        "own": "-1 to 7",
        "steel": "4 to 16",
      }
    `);
    expect(await where({ mould: 'bow', metal, grip })).toMatchInlineSnapshot(`
      {
        "oak": "-17 to 25",
        "own": "-18 to 26",
        "steel": "-21 to 29",
      }
    `);
    expect(await where({ mould: 'arrow', metal, grip })).toMatchInlineSnapshot(`
      {
        "own": "3 to 5",
        "steel": "2 to 7",
      }
    `);
    expect(await where({ mould: 'bolt', metal, grip }, 'z')).toMatchInlineSnapshot(`
      {
        "own": "-8 to 6",
        "steel": "5 to 8",
      }
    `);
    expect(await where({ mould: 'helmet', metal }, 'z')).toMatchInlineSnapshot(`
      {
        "own": "-19 to -8",
        "steel": "-10 to 9",
      }
    `);
  });

  it("have the picture on a chest left as it is, whatever metal the rest is made of", async () => {
    for (const mould of ['knightly', 'gilded', 'royal'] as const) {
      const picture = (made: Made) => loadMould(made).then((chest) => materialsOf(chest).filter(pictureOn));
      const own = await picture({ mould });
      expect(own.length, mould).toBeGreaterThan(0);
      expect(await picture({ mould, metal: 'gold' }), mould).toEqual(own);
    }
  });

  it("give a shaft of any length, as thick as the spear's, closed at both ends and thinner at its tip if asked", async () => {
    /** how high it goes, and how wide it is at its lower and its upper end, in units */
    const made = async (sawn: Parameters<typeof loadShaft>[0]) => {
      const { geometry } = await loadShaft(sawn), at = geometry.getAttribute('position'), facing = geometry.getAttribute('normal');
      const corners = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).divideScalar(UNIT));
      const wide = (y: number) => 2 * Math.max(...corners.filter((c) => Math.abs(c.y - y) < 0.01).map((c) => Math.hypot(c.x, c.z)));
      // (as in the files every face looks inward, and is drawn from both sides: lib/obj)
      const ends = [sawn.from, sawn.to].map((y) => corners.some((c, i) => Math.abs(c.y - y) < 0.01 && Math.abs(facing.getY(i)) > 0.9));
      expect([Math.min(...corners.map(({ y }) => y)), Math.max(...corners.map(({ y }) => y))]).toEqual([expect.closeTo(sawn.from, 4), expect.closeTo(sawn.to, 4)]);
      return { wide: [wide(sawn.from), wide(sawn.to)], ends };
    };
    const spear = (await made({ from: -10, to: 25 })).wide[0];
    expect(spear).toBeGreaterThan(3);
    expect(spear).toBeLessThan(3.3); // (the ring of a hand's fingers takes 3.2)
    expect(await made({ from: -10, to: 25 })).toEqual({ wide: [spear, expect.closeTo(spear, 3)], ends: [true, true] });
    expect(await made({ from: -7, to: 52, tip: 0.25 })).toEqual({ wide: [expect.closeTo(spear, 3), expect.closeTo(spear / 4, 3)], ends: [true, true] });
  });

  it("are polished as the King's own sword and crown are, and all of one metal where the original's is", async () => {
    const [sword, crown] = [await loadMould({ mould: 'greatsword' }), (await loadDonor('minifigkingleo01')).parts.get(27)!];
    for (const [metal, own] of [['silver', sword], ['gold', crown]] as const) {
      const [material, ...more] = materialsOf(await loadMould({ mould: 'greatsword', metal }));
      expect(more).toEqual([]);
      expect(material).toBeInstanceOf(PolishedMaterial);
      expect((material as PolishedMaterial).color.getHexString()).toBe((own.material as PolishedMaterial).color.getHexString());
    }
    // iron is the original's own gray, on a great sword as well; and what is of iron with a plain grip looks as it did
    const [iron] = materialsOf(await loadMould({ mould: 'greatsword', metal: 'iron' })) as THREE.MeshStandardMaterial[];
    const [gray] = materialsOf(await loadMould({ mould: 'sword' })) as THREE.MeshStandardMaterial[];
    expect(iron.color.getHexString()).toBe(gray.color.getHexString());
    expect(materialsOf(await loadMould({ mould: 'sword', metal: 'iron' }))).toEqual([gray]);
  });
});
