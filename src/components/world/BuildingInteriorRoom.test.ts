// The rooms one goes into, as they are drawn: that the light in them gets to where one stands.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
// (a flame is where it burns, and named by whether it gives light)
vi.mock('./LabFlame', () => ({ default: ({ position, light }: { position: [number, number, number]; light?: unknown }) => createElement('group', { position, name: light ? 'flame that shines' : 'flame' }) }));
vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);

import { claspsOf, glassOf, lightsOf, stonesOf } from '@/game/brickwork/hall';
import { ROOFED } from '@/game/env';
import { INTERIORS, pocketFor } from '@/game/data/interiors';
import { levelsOf } from '@/game/mosaic/mosaic';
import { useGameStore } from '@/game/store/gameStore';
import { CrystalMaterial } from '@/lib/crystal';
import { HallStone, type About } from '@/lib/hallStone';
import { mountScene, type Mounted } from '@/testing/scene';
import BuildingInteriorRoom from './BuildingInteriorRoom';

const { xp } = useGameStore.getState();
let mounted: Mounted | null = null;
afterEach(async () => { await mounted?.unmount(); mounted = null; useGameStore.setState({ interior: null, buildings: [], xp }); vi.unstubAllGlobals(); });

it.each(Object.keys(INTERIORS))('casts no shadow on all that is in it: %s', async (type) => {
  useGameStore.setState({ interior: 'one', buildings: [{ id: 'one', type, x: 0, z: 0, rot: 0, built: 1 }] });
  mounted = await mountScene(createElement(BuildingInteriorRoom));
  mounted.scene.updateMatrixWorld(true);
  const { x, z } = pocketFor(type, 'one'), casting: THREE.Mesh[] = [];
  let bricks = 0;
  mounted.scene.traverse((o) => { if (o instanceof THREE.InstancedMesh) bricks += o.count; if (o instanceof THREE.Mesh && o.castShadow) casting.push(o); });
  expect(bricks).toBeGreaterThan(100);
  // from over the middle of the floor nothing is in the way of the lamp, which is over the roof
  const up = new THREE.Raycaster(new THREE.Vector3(x, 2.2, z), new THREE.Vector3(...ROOFED.room.from).normalize());
  for (const mesh of casting) mesh.raycast = (Object.getPrototypeOf(mesh) as THREE.Mesh).raycast;
  expect(up.intersectObjects(casting, false)).toEqual([]);
});

it('the tavern has a fire in its fireplace, low between the cheeks of it, that lights the room', async () => {
  useGameStore.setState({ interior: 'one', buildings: [{ id: 'one', type: 'tavern', x: 0, z: 0, rot: 0, built: 1 }] });
  mounted = await mountScene(createElement(BuildingInteriorRoom));
  mounted.scene.updateMatrixWorld(true);
  const room = pocketFor('tavern', 'one'), { x, z } = INTERIORS.tavern.furniture.find(({ what }) => what === 'fireplace')!, at: THREE.Vector3[] = [];
  mounted.scene.traverse((o) => { if (o.name === 'flame that shines') at.push(o.getWorldPosition(new THREE.Vector3())); });
  const fires = at.filter((p) => Math.hypot(p.x - room.x - x, p.z - room.z - z) < 0.4);
  expect(fires).toHaveLength(1);
  expect(fires[0].y).toBeGreaterThan(0.1);
  expect(fires[0].y).toBeLessThan(0.6);
});

it('the great hall has the floor and the windows that the skills have made, and each is mirrored where it is', async () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
  const learned = { ...xp, combat: 3000, mining: 3000, farming: 3000, woodcutting: 400 }, levels = levelsOf(learned), { floor } = useGameStore.getState().mosaic;
  useGameStore.setState({ xp: learned, interior: 'one', buildings: [{ id: 'one', type: 'keep', x: 0, z: 0, rot: 0, built: 1 }] });
  mounted = await mountScene(createElement(BuildingInteriorRoom));
  const batches: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>[] = [];
  mounted.scene.traverse((o) => { if (o instanceof THREE.InstancedMesh) batches.push(o); });
  const many = (is: (mesh: (typeof batches)[number]) => boolean) => batches.filter(is).reduce((sum, { count }) => sum + count, 0);
  const { laid, bare } = stonesOf(floor, levels), lights = lightsOf(floor, levels), stones = [...new Set(batches.map(({ material }) => material))].filter((it): it is HallStone & { about: About } => it instanceof HallStone && !!it.about);
  expect([false, true].map((isBare) => many(({ material }) => material instanceof HallStone && !!material.about && material.bare === isBare))).toEqual([laid.length, bare.length]);
  expect(many(({ material }) => material instanceof CrystalMaterial)).toBeGreaterThan(glassOf(floor, levels).length);
  for (const { about, panes, bare: isBare } of stones) {
    // (the walls: 0 to the west, 1 to the east, 2 to the north, where the door is)
    expect(about.windows.map(({ wall }) => wall)).toEqual(lights.map(({ at: [x, , z] }) => (z < -30 ? 2 : x < 0 ? 0 : 1)));
    if (isBare) continue;
    const light = (skill: string) => { const { r, g, b } = panes.value[lights.findIndex((it) => it.skill === skill)]; return { r, g, b }; };
    expect(light('combat').r).toBeGreaterThan(5 * light('combat').b);
    expect(light('mining').b).toBeGreaterThan(3 * light('mining').g);
  }
  // the clasps: a bowl to each, and a knob in the colour of each of the two that it holds together
  const clasps = claspsOf(floor, levels), at = new THREE.Vector3(), row = new THREE.Matrix4(), spots = batches.flatMap((mesh) => (
    Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, row); return at.setFromMatrixPosition(row).toArray(); })
  ));
  for (const { at: middle, hands } of clasps) {
    for (const [x, z] of [middle, ...hands]) expect(spots.some((spot) => Math.hypot(spot[0] - x * 0.35, spot[2] - z * 0.35) < 1e-3), `${x} ${z}`).toBe(true);
  }
});
