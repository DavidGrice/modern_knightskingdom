// A raid on a settlement goes by its own raiders: somebody from the open road who fights there too is none of them.
import { createElement as h } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { gameClock } from '@/game/clock';
import { settlementRaidState, startSettlementRaid } from '@/game/settlementRaid';
import { useGameStore } from '@/game/store/gameStore';
import { foe } from '@/testing/foes';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin } from '@/testing/session';
import SettlementRaidRunner from './SettlementRaidRunner';

vi.mock('@/game/plotRaiders', () => ({ sendPlotRaider: () => true }));

const WORLD = 'template-03';
let world: Mounted;
beforeEach(async () => {
  begin();
  useEnemyStore.getState().clear();
  useGameStore.setState({ destination: WORLD, claimedWorlds: { [WORLD]: { x: 0, z: 0 } } } as never);
  world = await mountScene(h(SettlementRaidRunner));
});
afterEach(async () => { await world.unmount(); settlementRaidState.active = false; vi.restoreAllMocks(); });

it('neither harms the plot nor is he sent away with them', async () => {
  const robber = foe(1, 1, 'bandit', WORLD);
  robber.who = { name: 'the highwayman' } as EnemyData['who'];
  robber.mob.fleeing = true;
  startSettlementRaid(WORLD);
  const whole = settlementRaidState.plotHp;
  await world.frames(30);
  expect([settlementRaidState.active, settlementRaidState.plotHp, settlementRaidState.fought]).toEqual([true, whole, false]);
  foe(1, 1, 'bandit', WORLD);
  await world.frames(30);
  expect(settlementRaidState.plotHp).toBeLessThan(whole);
  gameClock.advance(1e4);
  await world.frames(2);
  expect(settlementRaidState.active).toBe(false);
  expect(useEnemyStore.getState().enemies).toEqual([robber]);
});
