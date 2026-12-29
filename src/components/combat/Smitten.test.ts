// Fire and frost on a foe, to be seen while they last and no longer.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import * as THREE from 'three';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { SLOWS_FOR } from '@/game/crafting/jewels';
import { isFlame } from '@/lib/flames';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import Smitten from './Smitten';

vi.mock('@react-three/drei', () => { const strip = new THREE.Texture(); return { useTexture: () => strip }; });

let mounted: Mounted, foe: EnemyData;
const rig = bareRig();
beforeEach(async () => {
  useEnemyStore.getState().clear();
  useEnemyStore.getState().spawn('bandit', 0, 0);
  foe = useEnemyStore.getState().enemies[0];
  mounted = await mountScene(h('group', { position: [7, 2, -3], rotation: [0, 1, 0] }, h('primitive', { object: rig.group }), h(Smitten, { data: foe, rig })));
});
afterEach(async () => { await mounted.unmount(); });

const meshes = (fire: boolean) => (mounted.scene.getObjectsByProperty('type', 'Mesh') as THREE.Mesh[]).filter(({ material }) => isFlame(material) === fire);
const flames = () => meshes(true), ice = () => meshes(false);

it('nothing is on him whom no jewel has touched', async () => {
  await mounted.frames(2);
  expect([flames(), ice()]).toEqual([[], []]);
});

it('fire is about his body, wherever that is, and upright; it goes out with what fed it', async () => {
  foe.afire = { harm: 1, left: 3, by: 'melee' };
  await mounted.frames(2);
  const [fire] = flames();
  // (one thing to draw, however many flames, and none of them at a drawing of the place he happens to be at)
  expect([flames().length, (fire.material as THREE.Material).defines]).toEqual([1, { CARRIED: '' }]);
  const { array } = fire.geometry.getAttribute('flame');
  expect(new Set(array.filter((_, i) => i % 4 === 3)).size).toBeGreaterThan(3);
  const near = () => {
    mounted.scene.updateMatrixWorld();
    return new THREE.Box3().setFromObject(fire).getCenter(new THREE.Vector3()).distanceTo(rig.joints.body.getWorldPosition(new THREE.Vector3()));
  };
  expect(near()).toBeLessThan(0.4);
  expect(fire.getObjectByName('shine')).toBeDefined();
  rig.joints.hips.rotation.x = -Math.PI / 2; // (thrown on his back)
  await mounted.frames(1);
  expect(near()).toBeLessThan(0.4);
  expect(new THREE.Vector3(0, 1, 0).applyQuaternion(fire.getWorldQuaternion(new THREE.Quaternion())).y).toBeCloseTo(1, 6);
  rig.joints.hips.rotation.x = 0;
  foe.afire = undefined;
  await mounted.frames(1);
  expect(flames()).toEqual([]);
});

it('ice is about his feet, up at once, and goes in its last half second', async () => {
  foe.chilled = { by: 0.1, left: SLOWS_FOR };
  await mounted.frames(2);
  const [grown] = ice();
  expect(grown.scale.x).toBeLessThan(0.7);
  await mounted.frames(3);
  mounted.scene.updateMatrixWorld();
  const { min, max } = new THREE.Box3().setFromObject(grown);
  expect([min.y > 1.9, max.y > 2.1, max.y < 2.5]).toEqual([true, true, true]); // (he stands at 2)
  expect([(min.x + max.x) / 2, (min.z + max.z) / 2]).toEqual([expect.closeTo(7, 0), expect.closeTo(-3, 0)]);
  // another blow does not have it come up anew
  foe.chilled = { by: 0.1, left: SLOWS_FOR };
  await mounted.frames(1);
  expect(grown.scale.x).toBe(1);
  foe.chilled.left = 0.1;
  await mounted.frames(1);
  expect(grown.scale.x).toBeLessThan(0.3);
  foe.chilled = undefined;
  await mounted.frames(1);
  expect(ice()).toEqual([]);
});

it('neither is on one who has fallen', async () => {
  Object.assign(foe, { afire: { harm: 1, left: 3, by: 'melee' }, chilled: { by: 0.1, left: 2 } });
  await mounted.frames(2);
  expect([flames().length > 0, ice().length]).toEqual([true, 1]);
  foe.mob.state = 'dying';
  await mounted.frames(1);
  expect([flames(), ice()]).toEqual([[], []]);
});

it('nor on one too far off to be drawn, whose figure is not there to have them', async () => {
  Object.assign(foe, { afire: { harm: 1, left: 3, by: 'melee' }, chilled: { by: 0.1, left: 2 } });
  await mounted.frames(2);
  rig.group.visible = false;
  await mounted.frames(1);
  expect([flames(), ice()]).toEqual([[], []]);
  rig.group.visible = true;
  await mounted.frames(1);
  expect([flames().length, ice().length]).toEqual([1, 1]);
});
