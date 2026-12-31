import { beforeEach, expect, it, vi } from 'vitest';
import { allyState, dismiss, enlist } from './allies';
import { useEnemyStore } from './combat';
import { ambush, tickEscort, TRAVELER, travelerWith } from './escort';
import { useGameStore } from './store/gameStore';

vi.mock('./plotRaiders', () => ({ plotSpot: () => ({ x: 1, z: 1 }), sendPlotRaider: () => true }));

const game = () => useGameStore.getState();
const take = () => { useGameStore.setState({ sideQuest: null }); game().acceptSideQuest('john', 'realm:escort:template-07:99:'); };

beforeEach(() => {
  game().newGame({ name: 'Test', hairSwatch: 5, torsoSwatch: 1, legsSwatch: 2 } as never);
  useEnemyStore.getState().clear();
  dismiss(TRAVELER);
});

it('has somebody walk with the player, and not behind a door', () => {
  expect(travelerWith(game())).toBeNull();
  take();
  expect(travelerWith(game())).toMatchObject({ id: TRAVELER, world: null, follows: true });
  expect(travelerWith({ ...game(), destination: 'template-02' })?.world).toBe('template-02');
  expect(travelerWith({ ...game(), destination: 'dungeon' })).toBeNull();
});

it('has robbers wait where they go, and is done once those are beaten', () => {
  take();
  tickEscort(game());
  expect(useEnemyStore.getState().enemies).toHaveLength(0);
  useGameStore.setState({ destination: 'template-07' });
  enlist(travelerWith(game())!);
  tickEscort(game());
  tickEscort(game());
  expect(useEnemyStore.getState().enemies.map(({ world }) => world)).toEqual(['template-07', 'template-07', 'template-07']);
  expect(game().sideQuest!.have).toBe(0);
  for (const e of useEnemyStore.getState().enemies) e.mob.state = 'dying';
  tickEscort(game());
  expect(game().sideQuest!.have).toBe(1);
  game().turnInSideQuest();
  expect(game().sideQuest).toBeNull();
});

it('lets the robbers go again with the player, who meets others when they come back', () => {
  take();
  useGameStore.setState({ destination: 'template-07' });
  enlist(travelerWith(game())!);
  tickEscort(game());
  useGameStore.setState({ destination: null });
  tickEscort(game());
  expect([ambush.at, game().sideQuest!.have]).toEqual([null, 0]);
});

it('is lost with the traveler', () => {
  take();
  useGameStore.setState({ destination: 'template-07' });
  enlist(travelerWith(game())!);
  allyState[TRAVELER].state = 'downed';
  tickEscort(game());
  expect(game().sideQuest).toBeNull();
});
