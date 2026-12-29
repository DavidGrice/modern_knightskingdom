import { createElement as h } from 'react';
import { expect, it, vi } from 'vitest';
import { bolts, useRiderless } from '@/game/combat/riderless';
import { rebuildNav } from '@/game/navgrid';
import { mountScene } from '@/testing/scene';
import { begin } from '@/testing/session';
import Riderless from './Riderless';

vi.mock('../world/RiggedProp', () => ({ default: ({ assetId }: { assetId: string }) => h('object3D', { name: assetId }) }));

it('the horse of whoever was thrown runs away, its head first, and is gone', async () => {
  begin();
  rebuildNav();
  const stage = await mountScene(h(Riderless));
  await stage.change(() => bolts('l7339212', { x: 20, z: 10, yaw: 0 }));
  await stage.frames(1);
  const at = stage.scene.getObjectByName('l7339212')!.parent!, from = at.position.clone();
  await stage.frames(60);
  const way = at.position.clone().sub(from);
  expect(way.length()).toBeGreaterThan(10);
  expect((way.x * Math.sin(at.rotation.y) + way.z * Math.cos(at.rotation.y)) / Math.hypot(way.x, way.z)).toBeGreaterThan(0.7);
  await stage.frames(60 * 12);
  expect(useRiderless.getState().horses).toEqual([]);
  bolts('l7339212', { x: 20, z: 10, yaw: 0 });
  begin();
  expect(useRiderless.getState().horses, 'in another game').toEqual([]);
  expect(stage.scene.getObjectByName('l7339212')).toBeUndefined();
  await stage.unmount();
});
