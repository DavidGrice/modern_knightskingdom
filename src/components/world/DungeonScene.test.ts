// The Crypt as it is drawn: that its rooms and what leads from one to another hold whoever walks there, and nothing else does.
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./LabFlame', () => ({ default: () => null }));
vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);

import { cryptFloor } from '@/game/brickwork/floors';
import { dungeonState, generateDungeonLayout, resetDungeon } from '@/game/dungeon';
import { getMountedRegion, visitedGroundAt } from '@/game/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import DungeonScene from './DungeonScene';

let mounted: Mounted | null = null;
afterEach(async () => { await mounted?.unmount(); mounted = null; resetDungeon(); });

it('has ground at 0 in every room and corridor, and none beyond them', async () => {
  const layout = dungeonState.layout = generateDungeonLayout(), { origin, rooms, corridors } = layout;
  mounted = await mountScene(createElement('group', { position: [origin.x, 0, origin.z] }, createElement(DungeonScene)));
  mounted.scene.updateMatrixWorld(true);
  expect(getMountedRegion()).toBe('dungeon');
  for (const { cx, cz, halfX, halfZ } of rooms) {
    for (const [a, b] of [[0, 0], [0.98, 0.98], [-0.98, 0.98], [0.98, -0.98]]) expect(visitedGroundAt(cx + a * halfX, cz + b * halfZ)).toBeCloseTo(0, 6);
  }
  for (const { x0, x1, z0, z1 } of corridors) expect(visitedGroundAt((x0 + x1) / 2, (z0 + z1) / 2)).toBeCloseTo(0, 6);
  expect(visitedGroundAt(origin.x + 120, origin.z + 120)).toBeNull();
  // (and what one sees there are flags)
  expect(cryptFloor(layout).length).toBeGreaterThan(300);
});
