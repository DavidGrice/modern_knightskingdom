// A piece of the catalogue, whoever draws it: put together once, and drawn in copies.
import { createElement } from 'react';
import * as THREE from 'three';
import { create } from 'zustand';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** what has been asked for of the original's models */
const asked = vi.hoisted((): string[] => []);
vi.mock('@/game/models', async () => {
  const { models } = await import('@/testing/models');
  return { ...models, useModels: (urls: readonly string[]) => { asked.push(...urls); return models.useModels(urls); } };
});

import { BUILDABLE_BY_ID, BUILDABLES } from '@/game/data/buildables';
import { layOut } from '@/game/data/builds';
import { meshesOf } from '@/lib/meshesOf';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import Piece, { usePiece, useShell } from './Piece';

/** which piece is asked for, for a test in which that changes */
const useAsked = create(() => ({ type: 'barrel' }));
let shared: THREE.Group, shell: THREE.BufferGeometry;
function Asks() {
  const { type } = useAsked();
  shared = usePiece(type);
  shell = useShell(type);
  return createElement(Piece, { type, position: [5, 1, 7], yaw: Math.PI / 2, scale: 2 });
}

let mounted: Mounted;
/** (sizes are known to a tenth of a millimetre of the brick, which is half a centimetre here) */
const roughly = (all: readonly number[]) => all.map((v) => expect.closeTo(v, 2));
const box = (thing: THREE.Object3D) => { const { min, max } = boxOf(thing); return [...min, ...max]; };
afterEach(async () => {
  await mounted.unmount();
  useAsked.setState({ type: 'barrel' });
});

describe('a piece of the catalogue', () => {
  it('stands on the ground in the middle, and a copy of it is drawn where it belongs, under its name', async () => {
    mounted = await mountScene(createElement(Asks));
    for (const type of ['barrel', 'mc006', 'gatehouse', 'quintain']) {
      await mounted.change(() => useAsked.setState({ type }));
      const [w, h, d] = layOut(BUILDABLE_BY_ID[type].made!).size, [drawn, ...more] = mounted.scene.children;
      expect(box(shared), type).toEqual(roughly([-w / 2, 0, -d / 2, w / 2, h, d / 2]));
      // turned a quarter, and twice as large
      expect([more, drawn.name, box(drawn)], type).toEqual([[], type, roughly([5 - d, 1, 7 - w, 5 + d, 1 + 2 * h, 7 + w])]);
      expect(drawn).not.toBe(shared);
      meshesOf(drawn).forEach((mesh, i) => expect([mesh.geometry, mesh.material]).toEqual([meshesOf(shared)[i].geometry, meshesOf(shared)[i].material]));
    }
  });

  it('is put together once, and the same is given to whoever asks for it', async () => {
    mounted = await mountScene(createElement(Asks));
    const [piece, one] = [shared, shell];
    await mounted.change(() => useAsked.setState({ type: 'fence' }));
    expect([shared === piece, shell === one]).toEqual([false, false]);
    await mounted.change(() => useAsked.setState({ type: 'barrel' }));
    expect([shared === piece, shell === one]).toEqual([true, true]);
  });

  it('that the game makes itself is a plain block there, as large as the catalogue has it, for which nothing is loaded', async () => {
    mounted = await mountScene(createElement(Asks));
    const own = BUILDABLES.filter(({ made }) => !made);
    expect(own.map(({ id }) => id)).toEqual(expect.arrayContaining(['campfire', 'forge', 'bed', 'farmplot', 'market_stall', 'weapons_rack']));
    asked.length = 0;
    for (const { id: type, size: [w, h, d] } of own) {
      await mounted.change(() => useAsked.setState({ type }));
      expect(box(shared), type).toEqual(roughly([-w / 2, 0, -d / 2, w / 2, h, d / 2]));
      expect(meshesOf(shared).map(({ castShadow, receiveShadow }) => [castShadow, receiveShadow]), type).toEqual([[true, true]]);
    }
    expect(asked).toEqual([]);
  });

  it('is one shape too, as large as it is, for what is seen of it before it stands', async () => {
    mounted = await mountScene(createElement(Asks));
    for (const type of ['barrel', 'gate', 'campfire']) {
      await mounted.change(() => useAsked.setState({ type }));
      expect(box(new THREE.Mesh(shell)), type).toEqual(roughly(box(shared)));
      expect(Object.keys(shell.attributes), type).toEqual(['position', 'normal', 'color']);
    }
  });
});
