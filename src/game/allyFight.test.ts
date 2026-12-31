// Those who fight beside the player away from home: whom they go for, what they do to him, and what he does to them.
import { beforeEach, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { allyState, dismiss, enlist, type Fellow } from './allies';
import { stepAlly, type Bearing } from './allyFight';
import { useEnemyStore } from './combat';
import { attackClip, heldSwing, instantSwing, loadoutArms } from './combat/fightClips';
import { blowAtGuard } from './enemyAi/blows';
import { nearestGuard } from './enemyAi/targeting';
import type { FigureLook } from './types';

const RUINS = 'template-08', LOOK = {} as FigureLook;
const fellow = (more: Partial<Fellow> = {}): Fellow => ({ id: 'm1', name: 'Osric', world: RUINS, look: LOOK, loadout: 'sword_shield', health: 40, strike: 5, every: 1, post: { x: 9000, z: 9000 }, ...more });
const foe = (x: number, z: number, world: string | null = RUINS) => {
  useEnemyStore.getState().spawn('bandit', x, z, false, undefined, false, false, 1, false, world);
  return useEnemyStore.getState().enemies.at(-1)!;
};
const run = (who: Fellow, seconds: number) => {
  const ally = enlist(who), bearing: Bearing = { yaw: 0, swings: 0, drawn: null }, clip = attackClip(loadoutArms(who.loadout)), swing = (who.loadout === 'bow' ? heldSwing : instantSwing)(clip, who.every);
  const did = new Set<string>();
  for (let t = 0; t < seconds; t += 0.05) did.add(stepAlly(ally, who, bearing, swing, 0.05));
  return { ally, bearing, did: [...did] };
};

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playOnDemand').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [], villagers: [], destination: RUINS });
  useEnemyStore.setState({ enemies: [] });
  return () => { for (const id of Object.keys(allyState)) dismiss(id); useEnemyStore.setState({ enemies: [] }); vi.restoreAllMocks(); };
});

it('goes up to a foe whom he sees and strikes him down, and then goes back to his post', () => {
  const e = foe(9012, 9000), { ally, did } = run(fellow(), 25);
  expect(e.mob.state).toBe('dying');
  expect(did).toEqual(expect.arrayContaining(['runs', 'fights', 'walks', 'rests']));
  expect(Math.hypot(ally.x - 9000, ally.z - 9000)).toBeLessThan(1.5);
});

it('leaves alone whoever is too far off, or in another world', () => {
  const far = foe(9060, 9000), elsewhere = foe(9004, 9000, null), { did } = run(fellow(), 3);
  expect([far.hp, elsewhere.hp]).toEqual([far.maxHp, elsewhere.maxHp]);
  expect(did).toEqual(['rests']);
});

it('shoots from where he stands with a bow, and not before it is drawn', () => {
  const e = foe(9010, 9000), who = fellow({ loadout: 'bow', every: 1.6 });
  run(who, 0.1);
  expect(e.hp).toBe(e.maxHp);
  const { ally } = run(who, 4);
  expect(e.hp).toBeLessThan(e.maxHp);
  expect(ally.x).toBe(9000);
});

it('is gone for by the foes in his world, and only by those', () => {
  const ally = enlist(fellow());
  expect(nearestGuard(foe(9003, 9000), false)).toMatchObject({ target: ally, id: 'm1' });
  expect(nearestGuard(foe(9003, 9000, 'template-07'), false).target).toBeNull();
});

it('goes down under their blows: one of the player\'s people for a while and with a word, anybody else for good and without one', () => {
  const said = vi.spyOn(game(), 'notify');
  for (const [i, mine] of [true, false].entries()) {
    const who = fellow({ id: `x${i}`, health: 0.1 }), ally = enlist(who);
    if (mine) game().villagers.push({ id: who.id, name: 'Osric', job: 'defender', garrison: RUINS });
    blowAtGuard(foe(9001, 9000), game(), ally, who.id, false);
    expect(ally.state).toBe('downed');
    expect(Number.isFinite(ally.downedUntil)).toBe(mine);
  }
  expect(said.mock.calls.map(([words]) => words)).toEqual(['Osric is knocked down defending the Old Ruins!']);
});
