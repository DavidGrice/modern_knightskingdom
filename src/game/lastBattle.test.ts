import { beforeEach, describe, expect, it, vi } from 'vitest';
import { battle } from './battleGoal';
import { cedricJailbreakAllowed } from './cedricSiege';
import { useEnemyStore } from './combat';
import { ENDINGS } from './data/endings';
import { QUESTS } from './data/quests';
import { placeAt } from './data/worlds';
import { worldEnv } from './env';
import { mountGround } from './ground';
import { runKnockOutHooks } from './knockOutHooks';
import { battleAct, battleTargets, BATTLE_WORLD, lastBattle, musterFor, tellTheEnd, tickLastBattle, useSoldiers } from './lastBattle';
import { plate } from '@/testing/ground';
import { useGameStore } from './store/gameStore';
import { isSummoned, LOOKS_EVERY } from './summons';
import { isOutlawed, leanOf, pressedFor, ridersOn, type Side } from './war';

vi.mock('./plotRaiders', async () => {
  const { useEnemyStore: foes } = await import('./combat');
  return { plotSpot: () => ({ x: 0, z: 0 }), sendPlotRaider: (kind: never, world: string) => { foes.getState().spawn(kind, 0, 0, false, undefined, false, false, 1, false, world); return true; } };
});
const walkable = vi.hoisted(() => ({ at: (_x: number, _z: number): boolean => true }));
vi.mock('./strongholdSiege', async (real) => ({ ...await real<object>(), bakeWalkable: () => (x: number, z: number) => walkable.at(x, z) }));

const game = () => useGameStore.getState(), foes = () => useEnemyStore.getState().enemies;
const { x, z } = placeAt(BATTLE_WORLD, 'redPennant');
const fell = () => { for (const e of foes()) e.mob.state = 'dying'; };
const start = (alliance: 'leo' | 'cedric' | null) => {
  useGameStore.setState({ alliance, destination: BATTLE_WORLD, completedQuests: QUESTS.slice(0, -1).map(({ id }) => id), war: { ...game().war, castle: 18 } });
  battleAct();
};
/** the whole of it, in which everybody who comes falls at once: who led them */
function fight(): string[] {
  const led: string[] = [];
  for (let i = 0; i < 400 && lastBattle.on; i++) {
    tickLastBattle(0.5);
    const id = lastBattle.on?.leader, one = foes().find((e) => e.id === id);
    if (one && one.mob.state !== 'dying') led.push(one.who?.name ?? one.kind);
    fell();
  }
  return led;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.runAllTimers();
  useGameStore.setState({ ceremony: null });
  game().newGame({ name: 'Test', hairSwatch: 5, torsoSwatch: 1, legsSwatch: 2 } as never);
  useEnemyStore.getState().clear();
  worldEnv.dayCount = 20;
  mountGround(BATTLE_WORLD, plate(x, 0, z, 160));
});

describe('the last battle', () => {
  it('can be begun at the banner once the castle is taken', () => {
    useGameStore.setState({ destination: BATTLE_WORLD });
    expect(battleTargets(game())).toEqual([]);
    useGameStore.setState({ completedQuests: QUESTS.slice(0, -1).map(({ id }) => id) });
    expect(battleTargets(game()).map(({ t }) => t.label)).toEqual(['Sound the horn for the last battle, for your own house']);
  });

  it('has more soldiers the more places hold with the player, and the guards of the homestead who are well', () => {
    useGameStore.setState({ alliance: 'leo', villagers: [
      { id: 'a', name: 'Anna', job: 'defender' }, { id: 'b', name: 'Bram', job: 'defender', hurtUntil: 30 }, { id: 'c', name: 'Cole', job: 'farmer' },
    ] });
    const names = musterFor(game(), { x, z }).map(({ name }) => name);
    expect(names.filter((name) => name === 'Royal Knight')).toHaveLength(6);
    expect(names.filter((name) => name !== 'Royal Knight')).toEqual(['Anna']);
  });

  it('has nobody stand where something else does, and no two in one spot', () => {
    useGameStore.setState({ alliance: 'leo' });
    walkable.at = (px) => px < x - 5 || px > x + 1;
    try {
      const posts = musterFor(game(), { x, z }).map(({ post }) => post);
      expect(posts.length).toBeGreaterThan(3);
      for (const post of posts) expect(walkable.at(post.x, post.z)).toBe(true);
      expect(new Set(posts.map((post) => `${post.x} ${post.z}`)).size).toBe(posts.length);
    } finally { walkable.at = () => true; }
  });

  it('is not lost by being made a Marshal in the middle of it: the King waits until it is over', () => {
    start(null);
    game().beginCeremony('Marshal');
    vi.advanceTimersByTime(2000);
    expect([game().ceremony, game().destination, isSummoned(), !!lastBattle.on]).toEqual([null, BATTLE_WORLD, true, true]);
    fight();
    expect(game().war.ending).toMatchObject({ as: 'own' });
    tellTheEnd(game());
    expect(game().panel).toBe('none'); // (first the one, then the other)
    vi.advanceTimersByTime(LOOKS_EVERY);
    expect([game().ceremony, isSummoned()]).toEqual([{ rank: 'Marshal' }, false]);
  });

  it.each([
    ['leo', 'crown', ['cedric']], ['cedric', 'bull', ["Sir Roland, the King's champion"]], [null, 'own', ['cedric', "Sir Roland, the King's champion"]],
  ] as const)('is won for whoever the player serves: %s', (alliance, as, leaders) => {
    start(alliance);
    expect(useSoldiers.getState().all.length).toBeGreaterThan(3);
    expect(battle.now).toMatchObject({ title: 'The last battle', have: 0 });
    expect(fight()).toEqual(leaders);
    expect(game().war.ending).toMatchObject({ as, day: 20 });
    expect(game().completedQuests).toHaveLength(QUESTS.length);
    expect(game().defeatedCedric).toBe(as !== 'bull');
    expect([useSoldiers.getState().all, battle.now]).toEqual([[], null]);
    expect(leanOf(game().war, 'template-07')).toBe({ crown: 100, bull: -100, own: 0 }[as]);
    expect(game().chronicle.some(({ kind }) => kind === 'warWon')).toBe(true);
    // ...and neither house comes for them any more
    expect([pressedFor({ ...game(), allegiance: 80 }), isOutlawed(game()), ridersOn(game(), 21), cedricJailbreakAllowed({ ...game(), dayCount: 99 })]).toEqual([0, false, null, false]);
  });

  it('is told once, when nothing else is going on, and can be read again', () => {
    start(null);
    fight();
    vi.runAllTimers(); // (a new rank has its ceremony first)
    tellTheEnd(game());
    expect(game().panel).toBe('epilogue');
    game().readEpilogue();
    game().setPanel('none');
    tellTheEnd(game());
    expect(game().panel).toBe('none');
  });

  it('gives Cedric back to his men if it is lost after he fell', () => {
    start(null);
    for (let i = 0; i < 400 && lastBattle.on?.leaders.length !== 1; i++) { tickLastBattle(0.5); fell(); }
    game().markCedricDefeated();
    runKnockOutHooks();
    expect([game().defeatedCedric, game().war.ending]).toEqual([false, undefined]);
  });

  it('can be lost, and tried again', () => {
    start('leo');
    for (let i = 0; i < 20; i++) tickLastBattle(0.5);
    expect(foes().length).toBeGreaterThan(3);
    runKnockOutHooks();
    expect([lastBattle.on, game().war.ending, foes().length]).toEqual([null, undefined, 0]);
    battleAct();
    useGameStore.setState({ destination: null });
    tickLastBattle(0.5);
    expect(lastBattle.on).toBeNull();
  });

  it('has an ending for each side, told in a few lines', () => {
    for (const { tale, title } of Object.values(ENDINGS)) {
      expect(tale.length).toBeLessThanOrEqual(4);
      expect(title).toMatch(/^[A-Z]/);
    }
    expect((['leo', 'cedric', 'own'] satisfies Side[]).length).toBe(Object.keys(ENDINGS).length);
  });
});
