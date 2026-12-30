// The four rings of the arena as they are drawn: the ground one stands on, and what is in one of them alone.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./useRippleTexture', () => ({ useRippleTexture: () => new THREE.Texture() }));
vi.mock('./LabFlame', () => ({ default: () => null }));

import { arenaState, ARENA_ENVS, type ArenaEnvId } from '@/game/arena';
import { EDGE, FACE, POOLS } from '@/game/brickwork/arena';
import { STUD } from '@/game/brickwork/floors';
import { ARENA_ORIGIN, ARENA_RADIUS } from '@/game/data/worlds';
import { groundYIn } from '@/game/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import ArenaScene from './ArenaScene';

let mounted: Mounted | null = null;
afterEach(async () => { await mounted?.unmount(); mounted = null; arenaState.env = null; });
const enter = async (ring: ArenaEnvId) => {
  arenaState.env = ring;
  mounted = await mountScene(createElement('group', { position: [ARENA_ORIGIN.x, 0, ARENA_ORIGIN.z] }, createElement(ArenaScene, { envId: ring })));
  mounted.scene.updateMatrixWorld(true);
  return mounted.scene;
};
/** the round sheets of water, and what is bright by itself */
const madeOf = (scene: THREE.Object3D, is: (mesh: THREE.Mesh) => boolean): number => {
  let found = 0;
  scene.traverse((o) => { if (o instanceof THREE.Mesh && is(o)) found++; });
  return found;
};
const water = (scene: THREE.Object3D) => madeOf(scene, ({ geometry }) => geometry instanceof THREE.CircleGeometry);
const molten = (scene: THREE.Object3D) => madeOf(scene, (mesh) => mesh instanceof THREE.InstancedMesh && mesh.material instanceof THREE.MeshBasicMaterial);

describe('the arena', () => {
  it.each(ARENA_ENVS.map(({ id }) => id))('holds whoever walks in the %s ring at 0, as far as they get', async (ring) => {
    await enter(ring);
    for (const [x, z] of [[0, 0], [ARENA_RADIUS, 0], [0, -ARENA_RADIUS], [-28, 28], ...POOLS.map((pool) => [pool.x, pool.z])]) {
      expect(groundYIn('arena', ARENA_ORIGIN.x + x, ARENA_ORIGIN.z + z), `${x} ${z}`).toBeCloseTo(0, 6);
    }
  });

  it('has water in the flooded ring alone, and lava in the burning one', async () => {
    const seen: Partial<Record<ArenaEnvId, [boolean, boolean]>> = {};
    for (const { id } of ARENA_ENVS) {
      const scene = await enter(id);
      seen[id] = [water(scene) > 0, molten(scene) > 0];
      await mounted!.unmount();
    }
    mounted = null;
    expect(seen).toEqual({ earth: [false, false], water: [true, false], snow: [false, false], lava: [false, true] });
  });

  it('has its water go under the wall on every side, and not out behind it', async () => {
    const scene = await enter('water');
    let sheet!: THREE.Mesh;
    scene.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry instanceof THREE.CircleGeometry) sheet = o; });
    const { x, z } = sheet.getWorldPosition(new THREE.Vector3()), { radius, segments } = (sheet.geometry as THREE.CircleGeometry).parameters;
    const off = Math.hypot(x - ARENA_ORIGIN.x, z - ARENA_ORIGIN.z);
    expect(radius * Math.cos(Math.PI / segments) - off).toBeGreaterThan(FACE);
    expect(radius + off).toBeLessThan(FACE + 2 * STUD);
  });

  it('is laid anew when the ring changes while one is in it', async () => {
    const scene = await enter('earth');
    arenaState.env = 'lava';
    await mounted!.frames(20);
    expect(molten(scene)).toBeGreaterThan(0);
  });

  it('has a gate in its south, shut', async () => {
    const scene = await enter('earth'), gate = scene.getObjectByName('gatehouse')!, at = gate.getWorldPosition(new THREE.Vector3());
    expect([at.x - ARENA_ORIGIN.x, at.z - ARENA_ORIGIN.z > EDGE]).toEqual([0, true]);
  });
});

it('shines where its lava is', async () => {
  const scene = await enter('lava'), lamps: THREE.Vector3[] = [];
  scene.traverse((o) => { if (o.name === 'shine') lamps.push(o.getWorldPosition(new THREE.Vector3())); });
  for (const { x, z } of POOLS) expect(lamps.some((at) => Math.hypot(at.x - ARENA_ORIGIN.x - x, at.z - ARENA_ORIGIN.z - z) < 0.01)).toBe(true);
});
