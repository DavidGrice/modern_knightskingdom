// How large what grows at home is drawn.
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InstancedNode } from './InstancedProps';

/** every batch drawn, by the model it is of */
const batches = vi.hoisted(() => new Map<string, unknown>());
vi.mock('./InstancedProps', () => ({
  InstancedProp: ({ url, nodes }: { url: string; nodes: unknown }) => { batches.set(url, nodes); return null; },
  InstancedSubMeshes: () => null,
  useDisposeSubMeshes: () => {},
}));

import { WORLD_SCALE } from '@/game/data/worlds';
import { useGameStore } from '@/game/store/gameStore';
import type { ResourceNodeState } from '@/game/types';
import { UNIT } from '@/lib/scale';
import { mountScene, type Mounted } from '@/testing/scene';
import ResourceNodes from './ResourceNodes';

const PINE = '/assets/props/scenery/l347100.glb', HERB = '/assets/props/scenery/l374100.glb';
const grown = (id: string, more: Partial<ResourceNodeState>): ResourceNodeState => (
  { id, kind: 'tree', x: 0, z: 0, yaw: 0, scale: 1, hitsLeft: 3, respawnAt: null, ...more } as ResourceNodeState
);
/** how many metres a unit of the model's file is drawn at, for each that stands there */
const metresAUnit = (url: string) => (batches.get(url) as InstancedNode[]).map(({ scale }) => scale * UNIT);

let mounted: Mounted | null = null;
const before = useGameStore.getState().nodes;
beforeEach(() => batches.clear());
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  useGameStore.setState({ nodes: before });
});

describe('what grows at home', () => {
  it('has trees as large as those of the other worlds, which are as large as their landscapes, and smaller as they are felled', async () => {
    useGameStore.setState({ nodes: [
      grown('a', { model: PINE }), grown('b', { model: PINE, scale: 1.2 }), grown('c', { model: PINE, hitsLeft: 1 }),
      grown('d', { model: PINE, hitsLeft: 0, respawnAt: 100 }),
    ] });
    mounted = await mountScene(createElement(ResourceNodes));
    expect(metresAUnit(PINE)).toEqual([WORLD_SCALE, WORLD_SCALE * 1.2, WORLD_SCALE * 0.8].map((m) => expect.closeTo(m, 9)));
  });

  it('has herbs as large as the original has them beside a minifigure', async () => {
    useGameStore.setState({ nodes: [grown('h', { kind: 'herb', hitsLeft: 1 })] });
    mounted = await mountScene(createElement(ResourceNodes));
    expect(metresAUnit(HERB)).toEqual([expect.closeTo(UNIT, 9)]);
  });
});
