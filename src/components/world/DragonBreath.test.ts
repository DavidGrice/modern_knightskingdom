// A dragon over the homestead: its fire comes out of its mouth and is there as the roof catches, it lights what is under it, and it
// throws a shadow. And while the player is away it goes on, as a raid does.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createElement as h, type ReactNode } from 'react';
import * as THREE from 'three';
import { dragonAir } from '@/game/dragonAir';
import { BREATH_SECONDS, FLIES, TONGUES } from '@/game/dragonBreath';
import { GREEN_DRAGON } from '@/game/dragonSiegeConfig';
import { LIGHTS } from '@/game/data/lights';
import { useBoltStore } from '@/game/combat';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { isFlame } from '@/lib/flames';
import { meshesOf } from '@/lib/meshesOf';
import { mountScene, type Mounted } from '@/testing/scene';
import DragonSiegeController from './DragonSiegeController';

vi.mock('@react-three/drei', () => { const strip = new THREE.Texture(); return { useTexture: () => strip }; });
vi.mock('./Shine', () => ({ default: ({ children, ...userData }: { children?: ReactNode }) => h('object3D', { name: 'shine', userData }, children) }));
// a dragon of boxes, as the original's file has it: upside down, its head toward -z, 22 from tip to tip
vi.mock('@/lib/obj/load', () => ({
  loadObjMtl: async () => {
    const box = (name: string, [x, y, z]: number[], [w, t, d]: number[]) => (
      Object.assign(new THREE.Mesh(new THREE.BoxGeometry(w, t, d).translate(x, y, z), new THREE.MeshStandardMaterial()), { name })
    );
    return new THREE.Group().add(
      box('011_shape2', [0, 0, 0], [2, 2, 6]), box('028_shape14', [0, 0, 5], [1, 1, 4]), box('066_shape26', [0, -1, -5], [1, 1, 4]),
      box('032_shape17', [6, 0, 0], [10, 0.2, 4]), box('036_shape17', [-6, 0, 0], [10, 0.2, 4]),
    );
  },
}));

let world: Mounted, still: boolean;
const HERO = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const siege = () => (window as unknown as { __kkSiege: { active: boolean; begin(): void } }).__kkSiege;
const jet = () => world.scene.getObjectByName("dragon's breath") as THREE.InstancedMesh;
const shines = (light: object) => world.scene.getObjectsByProperty('name', 'shine').filter(({ userData }) => userData.light === light);
const at = (one: THREE.Object3D) => { world.scene.updateMatrixWorld(true); return one.getWorldPosition(new THREE.Vector3()); };
const share = (light: object): number => shines(light)[0].userData.share();
const tongues = () => Array.from({ length: jet().count }, (_, i) => {
  const matrix = new THREE.Matrix4();
  jet().getMatrixAt(i, matrix);
  return new THREE.Vector3().setFromMatrixPosition(matrix);
});
const dragon = () => new THREE.Vector3(dragonAir.x, dragonAir.y, dragonAir.z);

beforeEach(async () => {
  still = false;
  vi.stubGlobal('window', { matchMedia: () => ({ matches: still }) });
  for (const what of ['play', 'playAt'] as const) vi.spyOn(audio, what).mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO as never);
  useGameStore.setState({ notify: () => {}, buildings: [{ id: 'hall', type: 'storehouse', x: 6, z: -4, rot: 0, built: 1 }], buildingHp: {} } as never);
  world = await mountScene(h(DragonSiegeController, { config: GREEN_DRAGON }));
  await world.change(() => siege().begin());
  await world.frames(2);
});
afterEach(async () => {
  await world.unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
/** until so long before its first breath does harm (seconds) */
const until = (before: number) => world.frames(Math.round((GREEN_DRAGON.firstBreath - before) * 30) - 2);

it('its fire leaves its mouth, and is at the roof as that catches', async () => {
  await until(FLIES + 0.2);
  expect([jet().visible, share(LIGHTS.dragonBreath), useGameStore.getState().buildingHp.hall]).toEqual([false, 0, undefined]);
  await world.frames(12); // (it has just left)
  const roof = new THREE.Vector3(6, 0, -4), first = tongues();
  expect(first.length).toBeGreaterThan(1);
  // (from the end of its head, which is 3.5 m before its middle)
  expect(Math.min(...first.map((tongue) => tongue.distanceTo(dragon())))).toBeGreaterThan(2);
  expect(Math.min(...first.map((tongue) => tongue.distanceTo(dragon())))).toBeLessThan(6);
  expect(useGameStore.getState().buildingHp.hall).toBeUndefined();
  await world.frames(10);
  expect(useGameStore.getState().buildingHp.hall).toBe(34);
  const all = tongues(), far = Math.min(...all.map((tongue) => Math.hypot(tongue.x - roof.x, tongue.z - roof.z)));
  expect(all.length).toBeLessThanOrEqual(TONGUES);
  expect(far).toBeLessThan(5);
  expect((jet().material as THREE.Material)).toSatisfy(isFlame);
});

it('it lights what is under it for as long as it is blown, half as brightly for whoever wants less movement', async () => {
  await until(-0.1);
  const [mouth] = shines(LIGHTS.dragonMouth), [thick] = shines(LIGHTS.dragonBreath);
  expect(at(mouth).distanceTo(dragon())).toBeLessThan(6);
  expect(at(thick).y).toBeLessThan(at(mouth).y - 4);
  expect(share(LIGHTS.dragonBreath)).toBe(1);
  still = true;
  expect(share(LIGHTS.dragonBreath)).toBe(0.5);
  await world.frames(Math.ceil(BREATH_SECONDS * 30));
  expect([share(LIGHTS.dragonBreath), share(LIGHTS.dragonMouth), jet().visible]).toEqual([0, 0, false]);
});

it('it turns its head to where it breathes', async () => {
  await until(-0.2);
  const [mouth] = shines(LIGHTS.dragonMouth), g = dragon(), there = at(mouth).sub(g), roof = new THREE.Vector3(6, g.y, -4).sub(g);
  // (flying round it, it has the roof to its side)
  const flies = new THREE.Vector3(-g.z, 0, g.x);
  expect(there.angleTo(roof)).toBeLessThan(flies.angleTo(roof));
});

it('it flies on and burns while the player is away, unseen and unheard, and is gone when its time is up', async () => {
  await world.frames(10);
  vi.mocked(audio.play).mockClear();
  vi.mocked(audio.playAt).mockClear();
  const was = dragon(), seen = () => { let all = true; jet().traverseAncestors((one) => { all &&= one.visible; }); return all; };
  expect(seen()).toBe(true);
  await world.change(() => useGameStore.setState({ destination: 'kings_approach' }));
  // (what the player shoots at there is not it, wherever that is)
  useBoltStore.setState({ bolts: [{ id: 1, hostile: false, pos: dragon() }] as never });
  await world.frames(150);
  expect([seen(), siege().active, dragonAir.busy, dragonAir.hostile]).toEqual([false, true, true, true]);
  expect(dragon().distanceTo(was)).toBeGreaterThan(10);
  expect(useGameStore.getState().buildingHp.hall).toBe(34);
  expect(useBoltStore.getState().bolts.length).toBe(1);
  // (one of the guards at home hits it)
  dragonAir.hit!("Tam's arrow");
  await world.frames(50 * 30);
  expect([siege().active, dragonAir.busy, dragonAir.hostile, useGameStore.getState().dragonSieges]).toEqual([false, false, false, 1]);
  expect(vi.mocked(audio.play).mock.calls.filter(([sound]) => sound === 'horn' || sound === 'thud')).toEqual([]);
  await world.change(() => useGameStore.setState({ destination: null }));
  await world.frames(30);
  expect(siege().active).toBe(false);
  useBoltStore.setState({ bolts: [] });
});

it('it throws a shadow, and catches none', () => {
  const parts = meshesOf(world.scene).filter(({ material }) => material instanceof THREE.MeshStandardMaterial);
  expect(parts.length).toBe(5);
  expect(parts.map(({ castShadow, receiveShadow }) => [castShadow, receiveShadow])).toEqual(parts.map(() => [true, false]));
});
