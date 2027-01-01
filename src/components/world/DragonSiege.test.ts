// A dragon over the homestead is gone by the dawn that whoever was knocked out meanwhile wakes to, and comes again another night. And what
// is struck at home is heard there, and not by who is far off.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('@react-three/drei', () => { const strip = new THREE.Texture(); return { useTexture: () => strip }; });
vi.mock('./DragonOmen', () => ({ loadDragonRig: () => new Promise(() => {}) }));

import { damagePlayer } from '@/game/combat';
import { GREEN_DRAGON } from '@/game/dragonSiegeConfig';
import { worldEnv } from '@/game/env';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import { audio } from '@/lib/audio';
import { piece } from '@/testing/foe';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin, game } from '@/testing/session';
import DragonSiegeController from './DragonSiegeController';

const cfg = { ...GREEN_DRAGON, allowed: () => true };
let mounted: Mounted;

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [piece('b1', 'hut', 10, 10)] });
});
afterEach(async () => {
  await mounted?.unmount();
  runSessionResetHooks();
  vi.restoreAllMocks();
});

describe('a dragon over the homestead', () => {
  it('is gone when whoever was knocked out wakes, and that once', async () => {
    const told = vi.fn();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    Object.assign(worldEnv, { night: 1, dayCount: worldEnv.dayCount + 1 });
    mounted = await mountScene(createElement(DragonSiegeController, { config: { ...cfg, record: told } }));
    await mounted.frames(1, 0);
    expect(cfg.air.busy).toBe(true);
    worldEnv.night = 0;
    damagePlayer(999);
    await mounted.frames(1, 0);
    expect([cfg.air.busy, told.mock.calls.map(([, routed]) => routed)]).toEqual([false, [false]]);
    expect(game().notifications.map(({ text }) => text)).toContain(cfg.lines.sated);
    damagePlayer(999);
    expect(told).toHaveBeenCalledTimes(1);
  });
});

describe('the bricks of a piece that is struck', () => {
  it('are heard where it stands, and in a house on the homestead', () => {
    const at = vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never), near = vi.mocked(audio.play);
    playerState.x = 5000;
    near.mockClear();
    game().damageBuilding('b1', 1);
    expect([at.mock.calls, near.mock.calls]).toEqual([[['brick_collide', 10, 10, 0.6]], []]);
    useGameStore.setState({ interior: { buildingId: 'b1', type: 'keep' } as never });
    game().damageBuilding('b1', 1);
    expect([at.mock.calls.length, near.mock.calls]).toEqual([1, [['brick_collide', 0.3]]]);
  });
});
