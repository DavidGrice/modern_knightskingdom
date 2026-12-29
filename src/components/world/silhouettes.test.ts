// Who is there to be outlined, and what lies over that.
import { createElement as h, useRef } from 'react';
import type { Group } from 'three';
import { expect, it, vi } from 'vitest';
import { useEnemyStore } from '@/game/combat';
import { horses, mountHorse, registerHorse, resetRiding } from '@/game/riding';
import { foe } from '@/testing/foes';
import { mountScene } from '@/testing/scene';
import { begin } from '@/testing/session';
import Enemies from '../combat/Enemies';
import MountedHorse from './MountedHorse';
import { asDrawn, covers, figures, useCover, useFoeFigure } from './silhouettes';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('./RiggedProp', () => ({ default: ({ assetId }: { assetId: string }) => h('object3D', { name: assetId }) }));

function Foe({ id }: { id: number }) {
  const group = useRef<Group>(null);
  useFoeFigure(id, group);
  return h('group', { ref: group, name: `foe ${id}` });
}
function Hands({ drawn }: { drawn: boolean }) {
  const group = useRef<Group>(null);
  useCover(group);
  return drawn && h('group', { ref: group, name: 'hands' });
}
const names = () => [[...figures].map(([id, ref]) => [id, asDrawn(ref)?.name]), [...covers].map((ref) => asDrawn(ref)?.name)];

it('is whoever is in the world just now, as they are drawn', async () => {
  const world = await mountScene(h('group', { name: 'field' }, h(Foe, { id: 7 }), h(Foe, { id: 8 }), h(Hands, { drawn: true })));
  expect(names()).toEqual([[[7, 'foe 7'], [8, 'foe 8']], ['hands']]);
  world.scene.getObjectByName('foe 8')!.visible = false;
  expect(names()).toEqual([[[7, 'foe 7'], [8, undefined]], ['hands']]);
  world.scene.getObjectByName('field')!.visible = false; // (as all is that waits for something to load)
  expect(names()).toEqual([[[7, undefined], [8, undefined]], [undefined]]);
  await world.unmount();
  expect(names()).toEqual([[], []]);
});

it('hands that are not there yet, or no more, hide nothing', async () => {
  const world = await mountScene(h(Hands, { drawn: false }));
  expect(names()).toEqual([[], [undefined]]);
  await world.unmount();
});

it('every foe on the field is there, and the horse the player sits on lies over them', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }); // (the horse is looked for now and then)
  begin({ paused: true });
  useEnemyStore.getState().clear();
  const one = foe(3, -8);
  registerHorse('herd', '/assets/props/creatures/l7339200.glb', 10, 60);
  mountHorse('herd');
  const world = await mountScene(h('group', null, h(Enemies), h(MountedHorse)));
  await world.change(() => { vi.advanceTimersByTime(130); });
  expect([figures.get(one.id)!.current!.position.toArray(), [...covers].map(({ current }) => !!current?.getObjectByName('l7339200'))]).toEqual([[3, 0, -8], [true]]);
  await world.unmount();
  resetRiding();
  delete horses.herd;
  vi.useRealTimers();
  useEnemyStore.getState().clear();
});
