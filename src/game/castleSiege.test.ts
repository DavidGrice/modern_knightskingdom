import { beforeEach, describe, expect, it, vi } from 'vitest';
import { battle } from './battleGoal';
import { castleStandsOpen, tendCastle } from './castleGates';
import { castleAct, castleTargets, castleWords, endCastleSiege, raiseCastleCamp, tickCastleSiege } from './castleSiege';
import { castleSiege, DOOR } from './castleState';
import { gameClock } from './clock';
import { useEnemyStore } from './combat';
import { CASTLE_AT } from './data/castles';
import { CEDRIC_WORLD } from './data/world';
import { QUESTS } from './data/quests';
import { worldEnv } from './env';
import { strikeGates } from './gateBlows';
import { mountGround } from './ground';
import { runKnockOutHooks } from './knockOutHooks';
import { plate } from '@/testing/ground';
import { useGameStore } from './store/gameStore';
import { holderOf } from './war';

vi.mock('./plotRaiders', async () => {
  const { useEnemyStore: foes } = await import('./combat');
  const at = { x: 0, z: 0 };
  return { plotSpot: () => at, sendPlotRaider: (kind: never, world: string) => { foes.getState().spawn(kind, 0, 0, false, undefined, false, false, 1, false, world); return true; } };
});
const taken = vi.hoisted(() => ({ at: [] as { x: number; z: number }[] }));
vi.mock('./strongholdSiege', async (real) => ({ ...await real<object>(), bakeWalkable: () => (px: number, pz: number) => !taken.at.some((one) => Math.hypot(one.x - px, one.z - pz) < 1) }));

const game = () => useGameStore.getState(), foes = () => useEnemyStore.getState().enemies;
const { x, z } = CASTLE_AT[CEDRIC_WORLD];
const upTo = (id: string) => QUESTS.slice(0, QUESTS.findIndex((quest) => quest.id === id)).map((quest) => quest.id);
/** everybody who is on their feet there falls */
const fell = () => { for (const e of foes()) e.mob.state = 'dying'; };
/** those within come out and fall, until their keeper is there */
const clearTheCourt = () => { for (let t = 0; t < 200 && castleSiege.on?.stage !== 'keeper'; t++) { tickCastleSiege(0.5); if (castleSiege.on?.stage === 'court') fell(); } };

beforeEach(() => {
  game().newGame({ name: 'Test', hairSwatch: 5, torsoSwatch: 1, legsSwatch: 2 } as never);
  useEnemyStore.getState().clear();
  worldEnv.dayCount = 20;
  mountGround(CEDRIC_WORLD, plate(x, 0, z, 120));
  useGameStore.setState({ alliance: 'leo', destination: CEDRIC_WORLD, completedQuests: upTo('bulls_castle') });
});

describe('the siege of the Rival Castle', () => {
  it('begins when the story asks for it, with a ram before the gate', () => {
    useGameStore.setState({ completedQuests: upTo('five_banners') });
    expect([castleTargets(game()), raiseCastleCamp()]).toEqual([[], false]);
    useGameStore.setState({ completedQuests: upTo('bulls_castle') });
    expect(castleTargets(game()).map(({ t }) => t.id)).toEqual(['castle:raise']);
    castleAct('castle:raise');
    expect(castleSiege.on?.stage).toBe('camp');
    expect(game().buildings.filter(({ siegeOf }) => siegeOf === CEDRIC_WORLD).map(({ type }) => type)).toEqual(['warcart']);
    expect(castleWords(CEDRIC_WORLD)).toMatchObject({ share: 1 });
  });

  // (where it was found first it stayed for good, however long ago what had been in its way was gone)
  it('looks anew for where its camp can stand, once what stood in the way has gone on', () => {
    let now = 5_000_000;
    vi.spyOn(gameClock, 'now').mockImplementation(() => now);
    const at = () => { const [{ x: mx, z: mz }] = castleTargets(game()); return { x: mx, z: mz }; };
    const first = at();
    taken.at = [first];
    now += 2000;
    const second = at();
    expect(Math.hypot(second.x - first.x, second.z - first.z)).toBeGreaterThan(3);
    taken.at = [];
    expect(at()).toEqual(second); // (not at every glance)
    now += 2000;
    expect(at()).toEqual(first);
    vi.restoreAllMocks();
  });

  it('finds the castle shut, whoever has let the player in before', () => {
    for (const alliance of ['leo', 'cedric'] as const) {
      useGameStore.setState({ alliance, defeatedCedric: true });
      tendCastle(null, 0, 0);
      expect(castleStandsOpen(CEDRIC_WORLD)).toBe(false);
    }
  });

  it('goes from the gate to those within, to the one who keeps it, and then it is the player’s', () => {
    useGameStore.setState({ defeatedCedric: true });
    raiseCastleCamp();
    expect(strikeGates(CEDRIC_WORLD, x + 60, z, 18)).toBe(false);
    expect(strikeGates(null, x, z, 18)).toBe(false);
    for (let i = 0; i < DOOR / 12; i++) expect(strikeGates(CEDRIC_WORLD, x, z, 12)).toBe(true);
    tickCastleSiege(0.1);
    expect(castleSiege.on?.stage).toBe('court');
    clearTheCourt();
    expect(castleSiege.on?.stage).toBe('keeper');
    expect(battle.now?.words).toContain('Gilbert the Bad');
    fell();
    tickCastleSiege(0.1);
    expect(castleSiege.on).toBeNull();
    expect([game().war.castle, holderOf(CEDRIC_WORLD, game())]).toEqual([20, 'you']);
    expect(game().completedQuests).toContain('bulls_castle');
    expect(game().buildings.some(({ siegeOf }) => siegeOf)).toBe(false);
    expect(game().defeatedCedric).toBe(false); // (his men have got him out)
    expect(castleStandsOpen(CEDRIC_WORLD)).toBe(true);
    expect(castleTargets(game()).map(({ t }) => t.id)).toEqual(['castle:gold']);
  });

  it('has King Leo’s knights in it for a knight of Cedric’s', () => {
    useGameStore.setState({ alliance: 'cedric' });
    raiseCastleCamp();
    castleSiege.door = { left: 0, day: 20 };
    clearTheCourt();
    expect(foes().some(({ kind }) => kind === 'bandit')).toBe(false);
    expect(foes().at(-1)?.who).toMatchObject({ name: 'Sir Baldwin the Tall', crest: 'lion' });
  });

  it('can be gone on with on the same day, and has the gate repaired by the next', () => {
    raiseCastleCamp();
    strikeGates(CEDRIC_WORLD, x, z, 100);
    runKnockOutHooks();
    expect([castleSiege.on, foes().length]).toEqual([null, 0]);
    raiseCastleCamp();
    expect(castleWords(CEDRIC_WORLD)!.share).toBeCloseTo(140 / DOOR);
    endCastleSiege('abandoned');
    worldEnv.dayCount = 21;
    raiseCastleCamp();
    expect(castleWords(CEDRIC_WORLD)!.share).toBe(1);
  });

  it('is over when the player leaves', () => {
    raiseCastleCamp();
    useGameStore.setState({ destination: null });
    tickCastleSiege(0.1);
    expect([castleSiege.on, battle.now]).toEqual([null, null]);
  });
});
