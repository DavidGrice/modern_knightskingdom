// The player's own people at a feast: who is called, what they leave for it, and what they do there until it is over.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { worldEnv } from '@/game/env';
import { callFeast, stepFeast } from '@/game/feast/feast';
import { feastNow, placeFor, type Feast } from '@/game/feast/now';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { PlacedBuilding, Villager } from '@/game/types';
import { registerVillagerMob, resetVillagerMobs, villagerMobs } from '@/game/villagerMobs';
import { aboutNow, clearAllWorkSignals, isPaidMeanwhile } from '@/game/workSignal';
import { rebuildNav } from '@/game/navgrid';
import { audio } from '@/lib/audio';
import { goTo } from '@/testing/road';
import { begin } from '@/testing/session';
import type { Agent } from '../core/Agent';
import { createBlackboard } from '../core/Blackboard';
import { scoreAction } from '../core/scoring';
import { DRINKS, EAT_SUPPER, RESTS } from './eatSupper';
import { GO_TO_FEAST } from './goToFeast';
import { GO_TO_TAVERN } from './goToTavern';
import { ACTIONS } from './index';

const NOW = { target: null, now: 100 };
const FOLK = Array.from({ length: 6 }, (_, i): Villager => ({ id: `v${i}`, name: `Wat ${i}`, job: 'miner' }));
const FIRE: PlacedBuilding = { id: 'f1', type: 'campfire', x: 10, z: 8, rot: 0, built: 1 }, TAVERN: PlacedBuilding = { ...FIRE, id: 'p1', type: 'tavern', x: 34 };
const somebody = ({ id }: Villager): Agent => {
  registerVillagerMob(id, 0, 0);
  return { id, archetype: 'villager', position: { x: 0, y: 0, z: 0 }, region: null, bb: createBlackboard(id, 'villager', null), intent: null } as unknown as Agent;
};
const isCalled = (agent: Agent) => scoreAction(GO_TO_FEAST, agent, NOW).score > 0;
const feast = () => feastNow() as Feast;

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], villagers: FOLK, inventory: { bread: 20 }, chronicle: [], buildings: [FIRE, TAVERN] });
  rebuildNav();
  goTo({ x: 10, z: 11 }, FIRE);
  Object.assign(worldEnv, { time: 17 / 24, dayCount: 9, rain: 0 });
  return () => { runSessionResetHooks(); vi.restoreAllMocks(); resetVillagerMobs(); clearAllWorkSignals(); Object.assign(worldEnv, { time: 0.5, dayCount: 0, rain: 0 }); };
});

describe('they are called', () => {
  it('as long as it is on, and go to nothing else in the evening until it is over', () => {
    const agent = somebody(FOLK[0]);
    expect(isCalled(agent)).toBe(false);
    callFeast();
    worldEnv.time = 21 / 24;
    expect([GO_TO_FEAST, GO_TO_TAVERN, EAT_SUPPER].map((action) => scoreAction(action, agent, NOW).score > 0)).toEqual([true, false, false]);
    feast().part = 'goes';
    expect([GO_TO_FEAST, GO_TO_TAVERN, EAT_SUPPER].map((action) => scoreAction(action, agent, NOW).score > 0)).toEqual([false, true, false]); // (they have eaten)
  });

  it.each<[string, () => void]>([
    ['a guard', () => useGameStore.setState({ villagers: [{ ...FOLK[0], job: 'defender' }] })],
    ['whoever lives in a settlement', () => useGameStore.setState({ villagers: [{ ...FOLK[0], world: 'template-04' }] })],
    ['whoever is still on the road to their new home', () => { villagerMobs.v0.arriving = true; }],
    ['anybody whom the player has left', () => useGameStore.setState({ destination: 'template-01' })],
  ])('but not %s', (_, change) => {
    const agent = somebody(FOLK[0]);
    callFeast();
    expect(isCalled(agent)).toBe(true);
    change();
    expect(isCalled(agent)).toBe(false);
  });

  it('but not whoever finds no place left: they go on with their work', () => {
    const agent = somebody(FOLK[0]), other = somebody(FOLK[1]);
    callFeast();
    for (let i = 0; placeFor(`x${i}`); i++);
    expect([isCalled(agent), isCalled(other)]).toEqual([false, false]);
    feast().taken.delete('x0');
    placeFor(agent.id);
    expect([isCalled(agent), isCalled(other)]).toEqual([true, false]);
  });

  it('from any work, but not from danger', () => {
    const agent = somebody(FOLK[0]);
    callFeast();
    // (what somebody is at already counts for more: core/Reasoner.ts)
    const mine = GO_TO_FEAST.weight, weightOf = (id: string) => ACTIONS.find((a) => a.id === id)!.weight;
    for (const id of ['gather_resource', 'haul_to_deposit', 'seek_deposit', 'tend_farmplot', 'sleep']) expect(mine).toBeGreaterThan(weightOf(id) * 1.4375);
    for (const id of ['engage_threat_villager', 'take_cover', 'flee_to_safety']) expect(mine * 1.4375).toBeLessThan(weightOf(id));
    agent.bb.threatLevel = 1;
    expect(isCalled(agent)).toBe(false);
  });
});

describe('at the feast', () => {
  const run = (agent: Agent) => {
    const activity = GO_TO_FEAST.createActivity!();
    activity.start(agent, NOW);
    return { activity, step: (seconds: number) => { let is = 'RUNNING'; for (let t = 0; t < seconds && is === 'RUNNING'; t += 0.1) is = activity.update(agent, 0.1, 100); return is; } };
  };
  const arrives = (agent: Agent) => { Object.assign(agent.position, (agent.intent as { position: { x: number; z: number } }).position); agent.bb.movement.status = 'arrived'; };

  it('each has a seat of their own while there are any, and they eat and drink there until it is over, for no loss of wages', () => {
    callFeast();
    const agents = FOLK.map(somebody), runs = agents.map(run), clips = new Set<string>();
    expect(runs.map(({ step }) => step(0.05))).toEqual(Array(6).fill('RUNNING'));
    expect([aboutNow('v0'), isPaidMeanwhile('v0')]).toEqual(['at the feast', true]);
    agents.forEach(arrives);
    // (each looks at the table, or at the fire, and they do not all lift their cups at once)
    runs.forEach(({ activity }, i) => activity.update(agents[i], 0.1, 100));
    expect(agents.map((a) => a.intent)).toEqual(FOLK.map(({ id }) => { const { x, z } = feast().taken.get(id)!.about; return { type: 'FACE', target: { x, z } }; }));
    expect(new Set([1, 2, 3].flatMap(() => { runs.forEach(({ step }) => step(1)); return [agents.map((a) => (a.intent as { clip: string }).clip)]; }).map((all) => new Set(all).size))).toContain(2);
    for (let t = 0; t < 12; t++) for (const [i, { step }] of runs.entries()) { expect(step(1)).toBe('RUNNING'); clips.add((agents[i].intent as { clip: string }).clip); }
    const seats = FOLK.flatMap(({ id }) => villagerMobs[id].sits ?? []);
    expect([seats.length, new Set(seats).size, [...clips].sort()]).toEqual([4, 4, [DRINKS, RESTS].sort()]); // (the guests have the other four)
    for (const [i, { activity }] of runs.entries()) activity.abort(agents[i]);
    expect(FOLK.map(({ id }) => [villagerMobs[id].sits, aboutNow(id)])).toEqual(Array(6).fill([undefined, null]));
  });

  it('they run to it from far off, and whoever gets no nearer than a step or two is there', () => {
    callFeast();
    const agent = somebody(FOLK[0]);
    agent.position.x = -40;
    const { step } = run(agent);
    expect(agent.intent).toMatchObject({ speed: 'run' });
    step(0.1);
    const { at } = [...feast().taken.values()].at(-1)!;
    Object.assign(agent.position, { x: at.x + 1.5, z: at.z });
    agent.bb.movement.status = 'blocked';
    expect([step(1), !!villagerMobs.v0.sits]).toEqual(['RUNNING', true]);
  });

  it('it is no use where no way leads to, nor at a table that is gone, and then they find another place', () => {
    callFeast();
    const lost = somebody(FOLK[0]), { step } = run(lost);
    step(0.1);
    lost.bb.movement.status = 'blocked';
    const shut = feast().taken.get('v0');
    expect([step(1), lost.intent]).toEqual(['FAILURE', null]);
    expect(placeFor('v0')).not.toBe(shut);
    const agent = somebody(FOLK[1]), there = run(agent);
    there.step(0.1);
    arrives(agent);
    there.step(1);
    const { by } = feast().taken.get('v1')!;
    useGameStore.setState({ buildings: [FIRE, TAVERN, { ...FIRE, id: 'h1', type: 'hut', x: by!.x, z: by!.z }] });
    stepFeast(0.3);
    expect([there.step(1), villagerMobs.v1.sits]).toEqual(['FAILURE', undefined]);
    run(agent);
    expect(feast().taken.get('v1')!.by).not.toBe(by);
  });
});
