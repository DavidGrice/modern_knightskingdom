// An evening in the tavern: who goes there and when, that they have their supper in it, and that they stay until bed.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { worldEnv } from '@/game/env';
import { rebuildNav } from '@/game/navgrid';
import { solidsIn } from '@/game/solids';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding, Villager } from '@/game/types';
import { registerVillagerMob, resetVillagerMobs, villagerAt, villagerMobs } from '@/game/villagerMobs';
import { wayIn } from '@/game/wayOut';
import { aboutNow, clearAllWorkSignals } from '@/game/workSignal';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import type { Agent } from '../core/Agent';
import { createBlackboard } from '../core/Blackboard';
import { scoreAction } from '../core/scoring';
import { DRINKS, EAT_SUPPER, RESTS } from './eatSupper';
import { GO_TO_TAVERN } from './goToTavern';
import { TAKE_SHELTER } from './takeShelter';

const NOW = { target: null, now: 100 };
const FOLK = Array.from({ length: 10 }, (_, i): Villager => ({ id: `v${i}`, name: `Wat ${i}`, job: 'miner' }));
const piece = (id: string, type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x, z, rot: 0, built: 1, ...more });
const TAVERN = piece('p1', 'tavern', 20, 0), FIRE = piece('f1', 'campfire', -12, 4), TABLE = piece('t1', 'long_table', -20, -10);
const build = (...buildings: PlacedBuilding[]) => { useGameStore.setState({ buildings }); rebuildNav(); };
const doorOf = () => wayIn(TAVERN, solidsIn(null));
const toDoor = (agent: Agent) => Object.assign(agent.position, doorOf());
const somebody = ({ id }: Villager): Agent => {
  registerVillagerMob(id, 0, 0);
  return { id, archetype: 'villager', position: { x: 0, y: 0, z: 0 }, region: null, bb: createBlackboard(id, 'villager', null), intent: null } as unknown as Agent;
};
/** which of the three somebody would do now */
const wants = (agent: Agent) => [GO_TO_TAVERN, EAT_SUPPER, TAKE_SHELTER].filter((action) => scoreAction(action, agent, NOW).score > 0).map(({ id }) => id);

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], villagers: FOLK, inventory: { bread: 20 } });
  build(FIRE, TAVERN);
  Object.assign(worldEnv, { time: 21 / 24, dayCount: 9 });
  return () => { vi.restoreAllMocks(); resetVillagerMobs(); clearAllWorkSignals(); Object.assign(worldEnv, { time: 0.5, dayCount: 0, rain: 0 }); };
});

describe('they go to the tavern', () => {
  it('when the work is done and before bed, and to nothing else then, whatever the weather and whether they have eaten', () => {
    const agent = somebody(FOLK[0]), at = (hour: number) => { worldEnv.time = hour / 24; return wants(agent); };
    expect([12, 19.9, 20.5, 21.9, 22.1, 3].map(at)).toEqual([[], [], ['go_to_tavern'], ['go_to_tavern'], [], []]);
    worldEnv.time = 21 / 24;
    worldEnv.rain = 1;
    expect(wants(agent)).toEqual(['go_to_tavern']);
    worldEnv.time = 0.5; // (by day it is a roof like any other)
    expect(wants(agent)).toEqual(['take_shelter']);
    Object.assign(worldEnv, { time: 21 / 24, rain: 0 });
    game().eatSupper('v0');
    expect(wants(agent)).toEqual(['go_to_tavern']);
    useGameStore.setState({ inventory: {} });
    expect(wants(somebody(FOLK[1]))).toEqual(['go_to_tavern']);
  });

  it('and come out one after the other when it is time for bed, while whoever is not in there goes to bed at once', () => {
    const agents = FOLK.slice(0, 4).map(somebody), after = (seconds: number) => { worldEnv.time = 22 / 24 + seconds / worldEnv.dayLength; return agents.map((agent) => wants(agent).length); };
    villagerMobs.v2.indoors = 'h1'; // (in a hut of their own)
    for (const id of ['v0', 'v1', 'v3']) villagerMobs[id].indoors = TAVERN.id;
    expect([0.5, 1.9, 2.1, 5.9, 6.1].map(after)).toEqual([[0, 1, 0, 1], [0, 1, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 0]]);
  });

  it('but whoever has a seat at a table outside, and none in there, has supper at that first, if it is dry', () => {
    build(TAVERN, TABLE);
    const [seventh, eighth] = [somebody(FOLK[7]), somebody(FOLK[8])];
    expect([wants(seventh), wants(eighth)]).toEqual([['go_to_tavern'], ['eat_supper']]);
    worldEnv.rain = 1;
    expect(wants(eighth)).toEqual(['go_to_tavern']);
    worldEnv.rain = 0;
    useGameStore.setState({ inventory: {} }); // (nothing to have there)
    expect(wants(eighth)).toEqual(['go_to_tavern']);
    useGameStore.setState({ inventory: { bread: 9 } });
    game().eatSupper('v8');
    expect(wants(eighth)).toEqual(['go_to_tavern']);
  });

  it.each<[string, string[], () => void]>([
    ['it is not built yet', ['eat_supper'], () => build(FIRE, { ...TAVERN, built: 0.6 })],
    ['it stands in a settlement', ['eat_supper'], () => build(FIRE, { ...TAVERN, world: 'template-04' })],
    ['no way leads to its door', ['eat_supper'], () => build(FIRE, TAVERN, ...[-1, 0, 1].flatMap((i) => [-1, 1].flatMap((side) => [
      piece(`a${i}${side}`, 'stonewall', 20 + i * 8, side * 12), piece(`b${i}${side}`, 'stonewall', 20 + side * 12, i * 8, { rot: 1 }),
    ])))],
    ['they are a guard', [], () => useGameStore.setState({ villagers: [{ ...FOLK[0], job: 'defender' }] })],
    ['they live in a settlement', [], () => useGameStore.setState({ villagers: [{ ...FOLK[0], world: 'template-04' }] })],
    ['they are still on the road', [], () => { villagerMobs.v0.arriving = true; }],
  ])('not when %s', (_, instead, change) => {
    const agent = somebody(FOLK[0]);
    expect(wants(agent)).toEqual(['go_to_tavern']);
    change();
    expect(wants(agent)).toEqual(instead);
  });
});

describe('an evening there', () => {
  const run = (agent: Agent) => {
    const evening = GO_TO_TAVERN.createActivity!();
    evening.start(agent, NOW);
    const step = (seconds: number) => { let is = 'RUNNING'; for (let t = 0; t < seconds && is === 'RUNNING'; t += 0.1) is = evening.update(agent, 0.1, 100); return is; };
    return { evening, step };
  };

  it('is behind its door, with supper from the stores and a cup now and then, for as long as they stay', () => {
    const agent = somebody(FOLK[0]), clips = new Set<string>();
    agent.bb.movement = { status: 'arrived', distRemaining: 0 }; // (what is left of the last way they went)
    const { evening, step } = run(agent);
    expect(agent.intent).toMatchObject({ type: 'MOVE_TO', position: doorOf(), speed: 'walk' });
    expect([step(0.05), villagerMobs.v0.indoors, aboutNow('v0')]).toEqual(['RUNNING', undefined, 'at the tavern']);
    agent.bb.movement.status = 'moving';
    expect([step(30), villagerMobs.v0.indoors, game().inventory.bread]).toEqual(['RUNNING', undefined, 20]); // however long the way is
    agent.bb.movement.status = 'arrived';
    expect([step(1), villagerMobs.v0.indoors]).toEqual(['RUNNING', undefined]); // (somewhere else, before they set out)
    toDoor(agent);
    step(1);
    expect([villagerMobs.v0.indoors, villagerAt(FOLK[0]), game().inventory.bread]).toEqual(['p1', null, 20]);
    for (let t = 0; t < 40; t++) { expect(step(1)).toBe('RUNNING'); clips.add((agent.intent as { clip: string }).clip); }
    expect([[...clips].sort(), game().inventory.bread, game().villagers[0].ateOn]).toEqual([[DRINKS, RESTS].sort(), 19, 9]);
    evening.abort(agent);
    expect([villagerMobs.v0.indoors, agent.intent, aboutNow('v0')]).toEqual([undefined, null, null]);
  });

  it('they run to it in the rain', () => {
    const agent = somebody(FOLK[0]);
    worldEnv.rain = 1;
    const { step } = run(agent);
    expect(agent.intent).toMatchObject({ speed: 'run' });
    worldEnv.rain = 0;
    step(1);
    expect(agent.intent).toMatchObject({ speed: 'walk' });
    worldEnv.rain = 1; // (it begins on the way)
    step(1);
    expect(agent.intent).toMatchObject({ speed: 'run' });
  });

  it('whoever comes to a stop by the door is there: nobody walks up to it step by step while the player is away', () => {
    const agent = somebody(FOLK[0]), { x, z } = doorOf(), { step } = run(agent);
    step(0.2);
    Object.assign(agent.position, { x: x + 1, z: z + 1.3 });
    agent.bb.movement.status = 'blocked';
    expect([step(1), villagerMobs.v0.indoors]).toEqual(['RUNNING', 'p1']);
  });

  it('is over when the house comes down, or when they cannot get there', () => {
    const agent = somebody(FOLK[0]), lost = run(agent);
    agent.bb.movement = { status: 'moving', distRemaining: 9 };
    lost.step(0.2);
    agent.bb.movement.status = 'blocked';
    expect([lost.step(0.2), aboutNow('v0')]).toEqual(['FAILURE', null]);
    const { step } = run(agent);
    agent.bb.movement.status = 'moving';
    step(0.2);
    toDoor(agent);
    agent.bb.movement.status = 'arrived';
    step(1);
    expect(villagerMobs.v0.indoors).toBe('p1');
    build(FIRE);
    expect([step(1), villagerMobs.v0.indoors]).toEqual(['FAILURE', undefined]);
  });
});
