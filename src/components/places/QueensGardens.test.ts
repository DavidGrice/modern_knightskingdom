// The Queen's Gardens as they are drawn: the ground people stand on, the King over the hedges, another maze every day.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LAND_ENDS, LAND_HALF, landAt } from '@/game/gardens/land';
import { FOUNTAIN, HEDGE, MAZE, METRES } from '@/game/gardens/plan';
import { useGameStore } from '@/game/store/gameStore';
import { mountScene, type Mounted } from '@/testing/scene';
import QueensGardens from './QueensGardens';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('../world/useRippleTexture', async () => {
  const { Texture } = await import('three');
  return { useRippleTexture: () => new Texture() };
});
vi.mock('../world/LabFlame', () => ({ default: () => null }));
vi.mock('@/lib/minifigRig', async (original) => ({
  ...(await original<object>()), assembleRiggedMinifig: async () => (await import('@/testing/figure')).bareRig(),
}));

let mounted: Mounted | null = null;
afterEach(async () => { await mounted?.unmount(); mounted = null; useGameStore.setState({ dayCount: 1 }); });

/** where every brick and tree stands: those of the maze, and all others */
function standing(): { maze: string[]; others: string[] } {
  const found = { maze: [] as string[], others: [] as string[] }, maze = mounted!.scene.getObjectByName('the maze')!, own = new Set<THREE.Object3D>();
  maze.traverse((o) => own.add(o));
  mounted!.scene.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) found[own.has(o) ? 'maze' : 'others'].push(`${o.count} ${o.instanceMatrix.array.slice(0, o.count * 16).join(' ')}`);
  });
  return found;
}

describe("the Queen's Gardens", () => {
  it('lie on ground that holds whoever walks there: grass, and over it the walks', async () => {
    mounted = await mountScene(createElement(QueensGardens));
    const ground = mounted.scene.getObjectByName('ground')!;
    const under = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0)).intersectObject(ground, true)[0]?.point.y;
    mounted.scene.updateMatrixWorld(true);
    expect(under(30, 25)).toBeCloseTo(0, 6);
    expect(under(-100, 60)).toBeCloseTo(landAt(-100, 60), 0);
    expect(under(FOUNTAIN.x * METRES.stud, (FOUNTAIN.z + 20) * METRES.stud)).toBeCloseTo(METRES.plate / 2, 6); // a walk
    let instanced = 0;
    ground.traverse((o) => { if (o instanceof THREE.InstancedMesh) instanced++; });
    expect(instanced).toBe(0); // (no brick is ground)
  });

  it('end level with the meadow that goes on past them, so that no edge is seen', async () => {
    for (let along = -LAND_HALF; along <= LAND_HALF; along += 5) for (const [x, z] of [[along, LAND_HALF], [along, -LAND_HALF], [LAND_HALF, along], [-LAND_HALF, along]]) expect(landAt(x, z)).toBeCloseTo(LAND_ENDS, 6);
  });

  it('have the King in stone in the middle of the maze, seen from outside of it', async () => {
    mounted = await mountScene(createElement(QueensGardens));
    const king = await vi.waitFor(async () => {
      await mounted!.frames(1);
      return mounted!.scene.getObjectByName('the King in stone') ?? Promise.reject(new Error('he is not there yet'));
    }, { timeout: 15_000 }); // (his file is read first, which takes a while on a machine that has much to do)
    const at = king.getWorldPosition(new THREE.Vector3());
    expect([at.x, at.z]).toEqual([MAZE.x * METRES.stud, MAZE.z * METRES.stud].map((v) => expect.closeTo(v, 6)));
    expect(at.y + 2 * 1.75).toBeGreaterThan(HEDGE * 3 * METRES.plate + 1);
  }, 20_000);

  it('have other hedges the next day, and all else as it was', async () => {
    mounted = await mountScene(createElement(QueensGardens));
    const before = standing();
    await mounted.change(() => useGameStore.setState({ dayCount: 2 }));
    const after = standing();
    expect(before.others.length).toBeGreaterThan(20);
    expect(after.others).toEqual(before.others);
    expect(after.maze).not.toEqual(before.maze);
  });
});
