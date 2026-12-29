// What grows at home and what one mines there: how large it is drawn, and as which bricks.
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Build } from '@/game/data/builds';
import type { InstancedNode } from './InstancedProps';

/** every batch drawn, by the model it is of */
const batches = vi.hoisted(() => new Map<string, unknown>());
/** ...or by the build */
const laid = vi.hoisted(() => new Map<unknown, unknown>());
vi.mock('./InstancedProps', () => ({
  InstancedProp: ({ url, nodes }: { url: string; nodes: unknown }) => { batches.set(url, nodes); return null; },
  InstancedLaid: ({ build, nodes }: { build: Build; nodes: unknown }) => { laid.set(build, nodes); return null; },
}));

import { rockAt, STUMP } from '@/game/data/landBuilds';
import { useGameStore } from '@/game/store/gameStore';
import type { ResourceNodeState } from '@/game/types';
import { UNIT, WORLD_SCALE } from '@/lib/scale';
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
beforeEach(() => {
  batches.clear();
  laid.clear();
});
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

  it('leaves a stump of a tree that was felled, and has rocks lose what was struck off them', async () => {
    const rock = { kind: 'rock', scale: 1.2, hitsLeft: 4 } as const, iron = { ...rock, variant: 'iron' } as const;
    useGameStore.setState({ nodes: [
      grown('felled', { model: PINE, x: 5, respawnAt: 100 }), grown('r1', { ...rock, x: 1 }), grown('r2', { ...rock, x: 2, scale: 1.3 }),
      grown('r3', { ...rock, x: 3, hitsLeft: 2 }), grown('r4', { ...iron, x: 4 }), grown('gone', { ...rock, hitsLeft: 0, respawnAt: 100 }),
    ] });
    mounted = await mountScene(createElement(ResourceNodes));
    const at = (build: Build) => (laid.get(build) as InstancedNode[]).map(({ x, scale }) => [x, scale]);
    expect(at(STUMP)).toEqual([[5, 1]]);
    // (those that look the same are drawn at once)
    expect(at(rockAt({ ...rock, variant: undefined }))).toEqual([[1, 1], [2, 1]]);
    expect(at(rockAt({ ...rock, variant: undefined, hitsLeft: 2 }))).toEqual([[3, 1]]);
    expect(at(rockAt(iron))).toEqual([[4, 1]]);
    expect(laid.size).toBe(4);
  });
});
