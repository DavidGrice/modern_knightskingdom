// Supper as it is acted: who is called to the fire and when, and that the meal is eaten there and nowhere else.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closeTalk } from '@/game/encounters/talk';
import { worldEnv } from '@/game/env';
import { seatByFire } from '@/game/fireside';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding, Villager } from '@/game/types';
import { registerVillagerMob, resetVillagerMobs, villagerAt, villagerMobs } from '@/game/villagerMobs';
import { talkTo } from '@/game/villageTalk';
import { aboutNow, clearAllWorkSignals, setWorkSignal, SUPPER, workSignals } from '@/game/workSignal';
import { seatOf } from '@/game/seats';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import type { Agent } from '../core/Agent';
import { createBlackboard } from '../core/Blackboard';
import { scoreAction } from '../core/scoring';
import { DRINKS, EAT_SUPPER } from './eatSupper';
import { TAKE_SHELTER } from './takeShelter';

const NOW = { target: null, now: 100 };
const WAT: Villager = { id: 'v1', name: 'Wat', job: 'miner' };
const FIRE: PlacedBuilding = { id: 'f1', type: 'campfire', x: 12, z: 4, rot: 0, built: 1 };
let agent: Agent;
const wants = () => scoreAction(EAT_SUPPER, agent, NOW).score;

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [FIRE], villagers: [WAT], inventory: { bread: 5 } });
  Object.assign(worldEnv, { time: 21 / 24, dayCount: 9 });
  registerVillagerMob('v1', 0, 0);
  agent = { id: 'v1', archetype: 'villager', position: { x: 0, y: 0, z: 0 }, region: null, bb: createBlackboard('v1', 'villager', null), intent: null } as unknown as Agent;
  return () => { vi.restoreAllMocks(); resetVillagerMobs(); clearAllWorkSignals(); Object.assign(worldEnv, { time: 0.5, dayCount: 0, rain: 0 }); };
});

describe('they are called to supper', () => {
  it('in the evening only, before bed and after the day\'s work, and out of the rain first', () => {
    const at = (hour: number) => { worldEnv.time = hour / 24; return wants() > 0; };
    expect([12, 19.9, 20.5, 21.9, 22.1, 3].map(at)).toEqual([false, false, true, true, false, false]);
    expect(EAT_SUPPER.weight).toBeLessThan(TAKE_SHELTER.weight);
  });

  it('no more of them than there are dishes, whoever has come already', () => {
    useGameStore.setState({ inventory: { bread: 4 } });
    setWorkSignal('v1', { active: true, targetId: 'f1', kind: SUPPER });
    expect(wants()).toBeGreaterThan(0); // (their own)
    setWorkSignal('v2', { active: true, targetId: 'f1', kind: SUPPER });
    expect(wants()).toBe(0);
    useGameStore.setState({ inventory: { bread: 4, pottage: 4 } });
    expect(wants()).toBeGreaterThan(0);
  });

  it('and not out in the rain, whether it has begun before or after, unless they have no house to run to', () => {
    worldEnv.rain = 1;
    expect(wants()).toBeGreaterThan(0);
    useGameStore.setState({ buildings: [FIRE, { ...FIRE, id: 's1', type: 'storehouse' }] });
    expect(wants()).toBe(0);
  });

  it.each<[string, () => void]>([
    ['they have had it', () => game().eatSupper('v1')],
    ['the stores have nothing for them', () => useGameStore.setState({ inventory: { bread: 3 } })],
    ['no fire or table stands at home', () => useGameStore.setState({ buildings: [{ ...FIRE, built: 0.4 }] })],
    ['they are a guard', () => useGameStore.setState({ villagers: [{ ...WAT, job: 'defender' }] })],
    ['they live in a settlement', () => useGameStore.setState({ villagers: [{ ...WAT, world: 'template-04' }] })],
    ['they are still on the road', () => { villagerMobs.v1.arriving = true; }],
    ['the player is away', () => useGameStore.setState({ destination: 'template-04' })],
  ])('and not when %s', (_, change) => {
    expect(wants()).toBeGreaterThan(0);
    change();
    expect(wants()).toBe(0);
  });
});

describe('the meal', () => {
  const run = () => {
    const meal = EAT_SUPPER.createActivity!();
    meal.start(agent, NOW);
    const step = (seconds: number) => { let is = 'RUNNING'; for (let t = 0; t < seconds && is === 'RUNNING'; t += 0.1) is = meal.update(agent, 0.1, 100); return is; };
    return { meal, step };
  };

  it('is eaten in their own place by the fire, with a cup, and comes out of the stores as it ends', () => {
    agent.bb.movement = { status: 'arrived', distRemaining: 0 }; // (what is left of the last way they went)
    const { step } = run();
    expect(agent.intent).toMatchObject({ type: 'MOVE_TO', position: seatByFire(WAT, FIRE, game())! });
    expect([step(0.1), aboutNow('v1')]).toEqual(['RUNNING', 'at supper']);
    agent.bb.movement.status = 'moving';
    expect([step(20), game().inventory.bread]).toEqual(['RUNNING', 5]); // on the way, however long it is
    agent.bb.movement.status = 'arrived';
    step(0.1);
    expect(agent.intent).toEqual({ type: 'FACE', target: { x: 12, z: 4 } });
    step(1);
    expect([agent.intent, game().inventory.bread]).toMatchObject([{ type: 'PLAY_ANIM', clip: DRINKS }, 5]);
    expect([step(20), game().inventory.bread, game().villagers[0].ateOn, aboutNow('v1')]).toEqual(['SUCCESS', 4, 9, null]);
  });

  it('is eaten at a table that has a seat for them, and they are on it until it is over or something calls them away', () => {
    const table: PlacedBuilding = { ...FIRE, id: 't1', type: 'long_table', x: 30 }, seat = seatOf(table, 0);
    useGameStore.setState({ buildings: [FIRE, table] });
    const { step } = run();
    expect(agent.intent).toMatchObject({ type: 'MOVE_TO', position: seat.from });
    expect(workSignals.v1.targetId).toBe('t1:0'); // (their seat, not the table: or two would sit down on one)
    step(0.1);
    expect(villagerMobs.v1.sits).toBeUndefined(); // (they are on their way)
    agent.bb.movement.status = 'arrived';
    step(1);
    expect([villagerMobs.v1.sits, villagerAt(WAT), agent.intent]).toMatchObject([seat, seat, { clip: DRINKS }]);
    const clips = [3, 3, 3].map((wait) => { step(wait); return (agent.intent as { clip: string }).clip; });
    expect([clips, game().inventory.bread]).toEqual([['anim_r_restpose', DRINKS, 'anim_r_restpose'], 5]);
    expect([step(20), game().inventory.bread, villagerMobs.v1.sits]).toEqual(['SUCCESS', 4, undefined]);

    useGameStore.setState({ villagers: [WAT] });
    const again = run();
    again.step(1);
    expect(villagerMobs.v1.sits).toBeDefined();
    again.meal.abort(agent);
    expect([villagerMobs.v1.sits, agent.intent, aboutNow('v1')]).toEqual([undefined, null, null]);
    // (the table is gone, or stands elsewhere)
    for (const buildings of [[FIRE], [FIRE, { ...table, x: 34 }]]) {
      useGameStore.setState({ buildings: [FIRE, table] });
      const gone = run();
      gone.step(1);
      useGameStore.setState({ buildings });
      expect([gone.step(0.1), villagerMobs.v1.sits]).toEqual(['FAILURE', undefined]);
    }
  });

  it('is not over while they are spoken to at table: nobody else gets their seat meanwhile', () => {
    useGameStore.setState({ buildings: [{ ...FIRE, id: 't1', type: 'long_table', x: 30 }] });
    agent.bb.movement = { status: 'arrived', distRemaining: 0 };
    const { step } = run();
    step(2);
    talkTo('v1');
    expect([step(60), aboutNow('v1'), game().inventory.bread]).toEqual(['RUNNING', 'at supper', 5]);
    closeTalk();
    expect([step(0.1), villagerMobs.v1.sits, game().inventory.bread]).toEqual(['SUCCESS', undefined, 4]);
  });

  it('is off when the fire goes, the way is shut or something calls them away, and nothing is eaten', () => {
    const gone = run();
    useGameStore.setState({ buildings: [] });
    expect(gone.step(1)).toBe('FAILURE');
    useGameStore.setState({ buildings: [FIRE] });
    const shut = run();
    shut.step(0.1);
    agent.bb.movement.status = 'blocked';
    expect(shut.step(1)).toBe('FAILURE');
    const called = run();
    called.meal.abort(agent);
    expect([agent.intent, aboutNow('v1'), game().inventory.bread]).toEqual([null, null, 5]);
  });
});
