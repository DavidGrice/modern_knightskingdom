import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UNIT } from '@/lib/rig/figures';
import { mountScene, type Mounted } from '@/testing/scene';
import Bow from './Bow';
import { ARROW_OVER, NOCK, nockAt } from './bowString';

// (the bow of the original as far as its string: from the ends of its limbs to the arrow's nock between them)
const END = -7 * UNIT;
const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
  END, 27.6 * UNIT, 0, NOCK, ARROW_OVER, 0, END, -17.4 * UNIT, 0,
], 3));
vi.mock('@/lib/rig/moulds', () => ({
  loadMould: async ({ mould }: { mould: string }) => Object.assign(new THREE.Mesh(mould === 'bow' ? shape : undefined), { name: mould }),
}));

let world: Mounted | null = null;
afterEach(async () => { await world?.unmount(); world = null; });
const named = (name: string) => world!.scene.getObjectByName(name) as THREE.Mesh;
const string = () => { const at = named('bow').geometry.getAttribute('position'); return [0, 1, 2].map((i) => at.getX(i) / UNIT); };

describe('a longbow', () => {
  it("is the original's as it is there, a little drawn, for whoever only carries it", async () => {
    world = await mountScene(createElement(Bow));
    await world.frames(3);
    expect(named('bow').geometry).toBe(shape);
    expect(named('arrow').parent!.position.x).toBe(0);
  });

  it('is drawn as far as the player draws it: the middle of its string goes back with the arrow on it, and its ends stay', async () => {
    let drawn = 0;
    world = await mountScene(createElement(Bow, { drawn: () => drawn }));
    const seen: number[][] = [];
    for (drawn of [0, 0.5, 1, 0.5]) {
      await world.frames(1);
      const [upper, nock, lower] = string();
      expect([upper, lower].map((x) => +x.toFixed(5))).toEqual([-7, -7]);
      seen.push([+nock.toFixed(4), +((named('arrow').parent!.position.x + NOCK) / UNIT).toFixed(4)]);
    }
    // straight between the ends, and then two bricks further back; the arrow with it, to and fro
    expect(seen).toEqual([[-7, -7], [-14, -14], [-21, -21], [-14, -14]]);
    expect(nockAt(1) / UNIT).toBeCloseTo(-21, 9);
    // nobody else's string has moved
    expect(shape.getAttribute('position').getX(1)).toBeCloseTo(NOCK, 6);
  });

  it('has no arrow on it when there is none', async () => {
    world = await mountScene(createElement(Bow, { loaded: false, drawn: () => 0.3 }));
    await world.frames(1);
    expect([named('bow') !== undefined, named('arrow')]).toEqual([true, undefined]);
  });

  it('gives its own string back as it is put away', async () => {
    world = await mountScene(createElement(Bow, { drawn: () => 0 }));
    const own = named('bow').geometry, gone = vi.fn();
    expect(own).not.toBe(shape);
    own.addEventListener('dispose', gone);
    await world.unmount();
    world = null;
    expect(gone).toHaveBeenCalledTimes(1);
  });
});
