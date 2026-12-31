// Which part of a weapon is its blade, and the air and the motes round it: which are nothing to be seen but with their own shaders.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mouldOf } from '@/game/crafting/designs';
import { MELEE_TIER_ORDER } from '@/game/data/melee';
import { isMeleeSlot, WEAPON_SLOTS } from '@/game/data/weapons';
import { hasFile } from '@/testing/assets';
import { UNIT } from '../scale';
import { AIR, BLADES, frameOf, loadBlade, middleOf, roundIt } from './blades';
import { loadMould, type Mould } from './moulds';

const MOULDS = Object.keys(BLADES) as Mould[];
const corner = (shape: THREE.BufferGeometry, i: number, what = 'position') => new THREE.Vector3().fromBufferAttribute(shape.getAttribute(what), i);

it('there is a blade in every weapon, by whatever drawing, or a head on what it shoots', () => {
  const need = new Set([...WEAPON_SLOTS.filter(isMeleeSlot).flatMap((kind) => MELEE_TIER_ORDER.map((plan) => mouldOf({ kind, plan }))), 'bolt', 'arrow']);
  expect(new Set(MOULDS)).toEqual(need);
});

it('the air round a head is where that is, up and down along the shaft, and as wide as it is', () => {
  // (a bolt lies along z and is flat, an arrow along x and stands on edge: moulds.test.ts)
  for (const [mould, tip, foot, wide] of [['bolt', [0, 8.3, 8], [0, 8.3, 4.8], [1, 0, 0]], ['arrow', [12, 4, 0], [8, 4, 0], [0, 1, 0]]] as const) {
    const { position, quaternion } = frameOf(mould), { from, to } = BLADES[mould]!;
    const [top, low] = [to, from].map((y) => new THREE.Vector3(0, y * UNIT, 0).applyQuaternion(quaternion!).add(position!).divideScalar(UNIT).toArray());
    expect([top, low]).toEqual([tip, foot].map((at) => at.map((n) => expect.closeTo(n, 5))));
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion!).toArray()).toEqual(wide.map((n) => expect.closeTo(n, 5)));
  }
  expect(frameOf('sword')).toEqual({});
});

describe('the air and the motes', () => {
  const ROOM = { from: 4, to: 20, wide: 3, thick: 1, off: 2 }, { air, motes } = roundIt(ROOM);

  it('have no surface of their own: whoever draws them flat, as the line about a marked foe does, draws nothing', () => {
    const triangle = new THREE.Triangle();
    for (const shape of [air, motes]) for (let i = 0; i < shape.getAttribute('position').count; i += 3) {
      triangle.set(corner(shape, i), corner(shape, i + 1), corner(shape, i + 2));
      expect(triangle.getArea()).toBe(0);
    }
  });

  it('are two triangles each, which the shader opens to a square', () => {
    for (const shape of [air, motes]) {
      const opened = Array.from({ length: shape.getAttribute('position').count }, (_, i) => new THREE.Vector3(shape.getAttribute('corner').getX(i), shape.getAttribute('corner').getY(i)));
      const areas = Array.from({ length: opened.length / 3 }, (_, i) => new THREE.Triangle(...(opened.slice(3 * i, 3 * i + 3) as [THREE.Vector3, THREE.Vector3, THREE.Vector3])).getArea());
      expect([areas.length % 2, new Set(areas)]).toEqual([0, new Set([2])]);
    }
  });

  it('the one goes from end to end and beyond both, by as much as there is anything to see of it', () => {
    const ups = Array.from({ length: 6 }, (_, i) => corner(air, i).divideScalar(UNIT));
    expect([Math.min(...ups.map(({ y }) => y)), Math.max(...ups.map(({ y }) => y))]).toEqual([expect.closeTo(ROOM.from - AIR, 3), expect.closeTo(ROOM.to + AIR, 3)]);
    for (const { x, z } of ups) expect([x, z]).toEqual([0, expect.closeTo(ROOM.off, 3)]);
  });

  it('the others begin all over it, on both its sides, and no two are alike', () => {
    const many = motes.getAttribute('position').count / 6, at = Array.from({ length: many }, (_, i) => corner(motes, 6 * i).divideScalar(UNIT));
    expect(at.every(({ x, y, z }) => Math.abs(x) <= 1.001 && y >= 4 && y <= 20 && Math.abs(z - 2) <= 3.001)).toBe(true);
    expect([at.some(({ x }) => x > 0), at.some(({ x }) => x < 0), at.some(({ z }) => z > 3), at.some(({ z }) => z < 1)]).toEqual([true, true, true, true]);
    expect(new Set(Array.from({ length: many }, (_, i) => motes.getAttribute('luck').getX(6 * i))).size).toBe(many);
  });

  it('are taken for as large as they are drawn, so that they are not left out while some of them is in the picture', () => {
    for (const shape of [air, motes]) {
      const { center, radius } = shape.boundingSphere!;
      expect(center.toArray().map((n) => n / UNIT)).toEqual([0, expect.closeTo(12, 3), expect.closeTo(2, 3)]);
      expect(radius / UNIT).toBeGreaterThan(Math.hypot(8 + AIR, ROOM.wide + AIR) - 1);
    }
  });
});

describe.skipIf(!hasFile('/assets/minifigs/minifigkingleo01.obj'))("the blade of each of the original's own (this machine only)", () => {
  it('is the metal end of it, and as large as is said', async () => {
    const said: Record<string, string> = {};
    for (const mould of MOULDS) {
      const { face } = await loadBlade(mould), { geometry } = await loadMould({ mould }), { index } = face, box = new THREE.Box3();
      // (it is not a copy: it has the corners of the weapon itself)
      expect(face.getAttribute('position')).toBe(geometry.getAttribute('position'));
      for (let i = 0; i < index!.count; i++) box.expandByPoint(corner(face, index!.getX(i)).divideScalar(UNIT));
      const [least, most] = [box.min, box.max].map((at) => at.toArray().map((n) => Math.round(n) + 0).join());
      said[mould] = `${least} to ${most}, ${index!.count / 3} of ${(geometry.index ?? geometry.getAttribute('position')).count / 3} triangles`;
      const { from, to, wide, off = 0 } = BLADES[mould]!;
      expect([mould, Math.abs(box.max.y - to) < 2.5, from >= box.min.y - 1, wide <= (box.max.z - box.min.z) / 2 + 0.5, off + wide >= box.max.z - 2.5]).toEqual([mould, true, true, true, true]);
      const middle = new THREE.Vector3(...middleOf(mould)).divideScalar(UNIT);
      expect([mould, box.containsPoint(middle)]).toEqual([mould, true]);
    }
    expect(said).toMatchInlineSnapshot(`
      {
        "greatsword": "-1,5,-2 to 1,36,2, 18 of 186 triangles",
        "halberd": "-2,33,-9 to 2,55,14, 78 of 146 triangles",
        "spear": "-1,26,-3 to 1,44,3, 36 of 76 triangles",
        "sword": "-1,5,-2 to 1,26,2, 18 of 80 triangles",
      }
    `);
  });
});
