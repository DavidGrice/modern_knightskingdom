// Cedric's war party before the homestead: its two engines that work by themselves, from the night it comes until it goes.
// (When it comes is majorEventGating.test.ts's, and the man who works a third one enemyAi/siegeEngine.test.ts's.)
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { cedricWarState } from '@/game/cedricSiege';
import { gameClock } from '@/game/clock';
import { combatState, damagePlayer, useEnemyStore } from '@/game/combat';
import { lookOf } from '@/game/data/fronts';
import { roadEntry } from '@/game/data/road';
import { CEDRIC_REVEAL_QUEST } from '@/game/data/world';
import { CEDRIC_SIEGE_TIER, difficultyState } from '@/game/difficulty';
import { worldEnv } from '@/game/env';
import { layHomeGround } from '@/game/ground';
import { stepShots, useSiegeStore } from '@/game/siege';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { CharacterConfig, PlacedBuilding } from '@/game/types';
import { audio } from '@/lib/audio';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import CedricSiege from './CedricSiege';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const ENTRY = roadEntry(), CATAPULT = 'oc6096-4', THROWER = 'oc1289', DT = 1 / 20;
const piece = (id: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type: 'stable', x, z, rot: 0, built: 1, ...over });
const drawn = (type: string) => mounted.scene.getObjectByName(type)?.parent;
let mounted: Mounted;
/** seconds since it came; and what has been struck, by how much and why, and when that was thrown */
let now: number, thrown: { type: string; at: number }[], struck: [what: string, damage: number, cause: string][];

/** so many seconds of the siege */
async function pass(seconds: number, each: () => void = () => {}) {
  for (const until = now + seconds; now < until - DT / 2;) {
    now += DT;
    gameClock.advance(DT);
    await mounted.frames(1, DT);
    for (const { at, load: { type } } of useSiegeStore.getState().shots) if (at === gameClock.now()) thrown.push({ type, at: now });
    stepShots();
    each();
  }
}

beforeEach(async () => {
  [now, thrown, struck] = [0, [], []];
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  vi.spyOn(Math, 'random').mockReturnValue(0.1);
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({
    notify: () => {}, nodes: [], completedQuests: [CEDRIC_REVEAL_QUEST], buildings: [piece('barn', 6, 3), piece('begun', 0, 20, { built: 0.5 })],
    damageBuilding: (id: string, damage: number, cause: string) => { struck.push([id, damage, cause]); },
  } as never);
  useEnemyStore.getState().clear();
  difficultyState.tier = CEDRIC_SIEGE_TIER;
  Object.assign(worldEnv, { night: 1, dayCount: worldEnv.dayCount + 1 });
  layHomeGround(plate(ENTRY.x, 2, ENTRY.z, 14)); // (a rise at the end of the road)
  mounted = await mountScene(createElement(CedricSiege));
  await mounted.frames(1, 0);
});
afterEach(async () => {
  await mounted.unmount();
  worldEnv.night = 0;
  runSessionResetHooks();
  layHomeGround(null);
  useEnemyStore.getState().clear();
  vi.restoreAllMocks();
});

describe("the engines of Cedric's war party", () => {
  it('stand to either side of the end of the road, on the ground, looking at the homestead', () => {
    expect(cedricWarState.active).toBe(true);
    for (const [type, x, z] of [[CATAPULT, 6, 2], [THROWER, -6, -2]] as const) {
      const { position, rotation, scale } = drawn(type)!;
      expect([position.x - ENTRY.x, position.y, position.z - ENTRY.z, scale.x], type).toEqual([expect.closeTo(x), expect.closeTo(2), expect.closeTo(z), 1]);
      const look = lookOf(type, rotation.y), far = Math.hypot(position.x, position.z);
      expect([-Math.sin(look) * far, -Math.cos(look) * far], type).toEqual([expect.closeTo(-position.x), expect.closeTo(-position.z)]);
    }
  });

  it('throw at what stands there, first the one and then the other, and again as they are loaded; what they strike takes it', async () => {
    await pass(38);
    const [one, other] = [CATAPULT, THROWER].map((type) => thrown.filter((shot) => shot.type === type).map(({ at }) => at));
    expect(one).toEqual([expect.closeTo(5, 0), expect.closeTo(5 + 14.4, 0), expect.closeTo(5 + 28.8, 0)]);
    expect(other).toEqual([expect.closeTo(9, 0), expect.closeTo(9 + 14.4, 0), expect.closeTo(9 + 28.8, 0)]);
    await pass(10, () => { if (useSiegeStore.getState().shots.length === 0) useGameStore.setState({ buildings: [] }); });
    expect(struck).toEqual(Array.from({ length: thrown.length }, () => ['barn', 16, "was knocked down by Cedric's siege engines"]));
  });

  it('throw nothing while there is nothing to strike, and are gone when it is over', async () => {
    useGameStore.setState({ buildings: [piece('begun', 0, 20, { built: 0.5 })] });
    await pass(20);
    expect(thrown).toEqual([]);
    expect([!!drawn(CATAPULT), !!drawn(THROWER)]).toEqual([true, true]);
    await mounted.change(() => useEnemyStore.getState().clear()); // they have fled
    await pass(0.2);
    expect([cedricWarState.active, drawn(CATAPULT), drawn(THROWER)]).toEqual([false, undefined, undefined]);
    expect(useGameStore.getState().chronicle.map(({ kind }) => kind)).toEqual(['cedricRouted']);
  });

  it('go on while the player is away, unseen, and their time runs out there too', async () => {
    const shown = () => { const all: boolean[] = []; drawn(CATAPULT)?.traverseAncestors(({ visible }) => { all.push(visible); }); return all.length > 0 && all.every((is) => is); };
    await pass(4);
    expect(shown()).toBe(true);
    await mounted.change(() => useGameStore.setState({ destination: 'kings_approach' }));
    await pass(20);
    expect([shown(), thrown.length]).toEqual([false, 4]);
    await pass(47);
    expect(cedricWarState.active).toBe(false);
    await mounted.change(() => useGameStore.setState({ destination: null }));
    await pass(1);
    expect([cedricWarState.active, drawn(CATAPULT)]).toEqual([false, undefined]);
  });

  it('go in the night when the player is knocked out, and nobody has beaten him then', async () => {
    const day = worldEnv.dayCount, gold = useGameStore.getState().inventory.gold ?? 0;
    combatState.iframeUntil = 0;
    await mounted.change(() => damagePlayer(999));
    await pass(0.2);
    expect([cedricWarState.active, drawn(CATAPULT), drawn(THROWER)]).toEqual([false, undefined, undefined]);
    const st = useGameStore.getState();
    expect([st.chronicle, st.cedricRouted, st.inventory.gold ?? 0]).toEqual([[{ kind: 'cedricLeft', day }], false, gold]);
  });
});
