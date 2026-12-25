// What the build view draws over the ground: the pieces that would be set down, what is told about the one in hand, what the
// wrecking tool would take, and the spade's water.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('@/game/data/labCapabilities', async (original) => ({ ...(await original<object>()), labIsCorner: (asset?: string) => asset === 'mc002' }));

import { sizeFor, standsAt } from '@/game/data/buildables';
import { frontOf, halvesOf, lookOf } from '@/game/data/fronts';
import type { BuildRect } from '@/game/types';
import { WATER_BANK } from '@/game/waterworks';
import { PASS, TONES, type Tone } from '@/lib/seeThrough';
import { boxOf, rowsOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import BuildGhost, { type BuildGhostProps, type InHand, type Proposed } from './BuildGhost';

let mounted: Mounted;
afterEach(async () => { await mounted.unmount(); });

const NOTHING: BuildGhostProps = {
  laying: [], rising: 0, held: null, ground: 0, marquee: null, marqueeHits: [], waterRect: null, waterEval: {} as BuildGhostProps['waterEval'],
};
async function draw(over: Partial<BuildGhostProps>) {
  mounted = await mountScene(createElement(BuildGhost, { ...NOTHING, ...over }));
  mounted.scene.updateMatrixWorld(true);
}
/** what is drawn on a shape of this kind */
function on(kind: string): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] {
  const found: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  mounted.scene.traverse((thing) => { if ((thing as THREE.Mesh).geometry?.type === kind && !(thing as THREE.InstancedMesh).isInstancedMesh) found.push(thing as (typeof found)[0]); });
  return found;
}
const colour = (mesh: THREE.Mesh) => `#${(mesh.material as THREE.MeshBasicMaterial).color.getHexString()}`;
/** where the pieces are that are drawn in this tone */
const toned = (tone: Tone) => (mounted.scene.children as THREE.InstancedMesh[])
  .filter((batch) => batch.renderOrder === PASS.tone && colour(batch) === TONES[tone])
  .map((batch) => rowsOf(batch).map((row) => row.map((v) => Math.round(v * 1e3) / 1e3)));

/** the piece in hand at (30, -20), 2 m up */
const inHand = (type: string, over: Partial<InHand> = {}): InHand => ({ type, x: 30, y: 2, z: -20, rot: 0, ok: true, free: false, joins: null, ...over });

describe("the build view's arrow", () => {
  it('stands before the front of the piece and points away from it, whatever it is, however it is turned and however large it is', async () => {
    for (const type of ['oc6096-4', 'oc6096-3', 'warcart', 'mc006', 'oc6094b5', 'window', 'gate']) {
      for (const [yaw, scale] of [[0, 1], [Math.PI / 2, 1], [2.2, 1.5]]) {
        const held = inHand(type, { yaw, scale }), { x, y, z } = standsAt(held);
        await draw({ held });
        const [arrow] = on('ConeGeometry'), look = lookOf(type, yaw), ahead = new THREE.Vector3(-Math.sin(look), 0, -Math.cos(look));
        const at = arrow.getWorldPosition(new THREE.Vector3()).sub(new THREE.Vector3(x, y + 0.12, z));
        // (1.5 m long, it begins a third of a metre before the piece)
        expect(at.distanceTo(ahead.clone().multiplyScalar(halvesOf(type).along * scale + 1.1)), type).toBeLessThan(1e-6);
        const tip = new THREE.Vector3(0, 1, 0).transformDirection(arrow.matrixWorld);
        expect(tip.distanceTo(ahead), type).toBeLessThan(1e-6);
        await mounted.unmount();
      }
    }
    expect(frontOf('oc6096-4')).not.toBeCloseTo(frontOf('mc006'), 1); // (they do not all look the same way on their models)
    await draw({});
  });

  it('is not there for a corner, which turns a run either way', async () => {
    await draw({ held: inHand('mc002') });
    expect(on('ConeGeometry')).toEqual([]);
  });

  it('is red where the piece may not stand, and is seen through whatever stands before it', async () => {
    for (const [ok, its] of [[true, '#eaffc9'], [false, '#ffc9c9']] as const) {
      await draw({ held: inHand('mc006', { ok }) });
      const [arrow] = on('ConeGeometry');
      expect([colour(arrow), arrow.material.depthTest]).toEqual([its, false]);
      if (ok) await mounted.unmount();
    }
  });
});

describe('what else is told about the piece in hand', () => {
  it('is a ring round one that goes by no grid', async () => {
    await draw({ held: inHand('mc006', { free: true, rot: 1, yaw: 1.4 }) });
    const [ring] = on('RingGeometry'), { min, max } = boxOf(ring), wide = Math.max(...sizeFor('mc006', 1)) / 2;
    expect([...min, ...max]).toEqual([30 - wide - 0.45, 2.1, -20 - wide - 0.45, 30 + wide + 0.45, 2.1, -20 + wide + 0.45].map((v) => expect.closeTo(v, 5)));
    await mounted.unmount();
    await draw({ held: inHand('mc006') });
    expect(on('RingGeometry')).toEqual([]);
  });

  it('is a gold seam halfway to the wall that it joins', async () => {
    await draw({ held: inHand('mc006', { joins: { x: 38, z: -20 } }) });
    const [seam] = on('PlaneGeometry');
    expect(seam.position.toArray()).toEqual([34, 2.14, -20]);
    expect(colour(seam)).toBe('#e8c141');
    await mounted.unmount();
    await draw({ held: inHand('mc006') });
    expect(on('PlaneGeometry')).toEqual([]);
  });
});

describe('the pieces over the ground', () => {
  const run: Proposed[] = [0, 3, 6].map((x) => ({ type: 'barrel', x, y: 1, z: 5, rot: 0, ok: x < 6 }));

  it('are those that would be set down: blue where they may stand, and red where they may not', async () => {
    await draw({ laying: run });
    expect(toned('free')).toEqual([[[0, 1, 5, 0, 1], [3, 1, 5, 0, 1]]]);
    expect(toned('refused')).toEqual([[[6, 1, 5, 0, 1]]]);
    expect(toned('going')).toEqual([]);
  });

  it('and those that the wrecking tool would take, under whose patch the ground is as high as it is there', async () => {
    const marquee: BuildRect = { minX: -1, maxX: 5, minZ: 2, maxZ: 9 };
    await draw({ marquee, ground: 14, marqueeHits: [{ id: 'b901', type: 'barrel', x: 3, y: 14, z: 5, rot: 2 }] });
    expect(toned('going')).toEqual([[[3, 14, 5, expect.closeTo(Math.PI, 2), 1]]]);
    expect(toned('free')).toEqual([]);
    const [patch] = on('PlaneGeometry'), { min, max } = boxOf(patch);
    expect([...min, ...max]).toEqual([-1, 14.05, 2, 5, 14.05, 9].map((v) => expect.closeTo(v, 5)));
    expect(colour(patch)).toBe('#e04434');
  });
});

describe('the water that the spade would dig', () => {
  const waterRect: BuildRect = { minX: 0, maxX: 6, minZ: -4, maxZ: 4 };
  it.each([
    ['dug', { mode: 'dig', problem: null }, ['#c9b878', '#3fa8d8']],
    ['filled in', { mode: 'fill', problem: null }, ['#c9b878', '#a08a50']],
    ['refused', { mode: 'dig', problem: 'too small' }, ['#e04434', '#8a2a20']],
  ])('%s: is there with the bank round it', async (_, verdict, colours) => {
    await draw({ waterRect, waterEval: verdict as unknown as BuildGhostProps['waterEval'] });
    const [bank, water] = on('PlaneGeometry');
    expect([colour(bank), colour(water)]).toEqual(colours);
    const sides = (mesh: THREE.Mesh) => { const { min, max } = boxOf(mesh); return [min.x, max.x, min.z, max.z]; };
    expect(sides(water)).toEqual([0, 6, -4, 4].map((v) => expect.closeTo(v, 5)));
    expect(sides(bank)).toEqual([-WATER_BANK, 6 + WATER_BANK, -4 - WATER_BANK, 4 + WATER_BANK].map((v) => expect.closeTo(v, 5)));
  });
});
