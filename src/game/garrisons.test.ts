// The settlements while the player is elsewhere: who holds one, what becomes of one that nobody holds, and how it is won back.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { KEPT, ravenWords, unread } from './data/ravens';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { rollDay } from './dayRollover';
import { difficultyState } from './difficulty';
import { worldEnv } from './env';
import { attackerOn, CALM, guardFighter, newDay } from './garrisonDays';
import { garrisonOf, garrisonMost, holdsFor, isFree } from './garrisons';
import { playerState } from './playerState';
import { settlementRaidState, settlementSiege, tickSettlementRaid, type SettlementRaidRun } from './settlementRaid';
import { useGameStore } from './store/gameStore';
import type { Settlement, Villager } from './types';
import type { WaveDeps, WaveEnemy } from './waveDefense';

const RUINS = 'template-08', THREAT = { tier: 0, difficultyMult: 1 };
const knight = (i: number, more: Partial<Villager> = {}): Villager => ({ id: `g${i}`, name: `Osric ${i}`, job: 'defender', level: 4, loadout: 'sword_shield', gear: { helmet: true, chestplate: 'crested' }, ...more });
const MOST = garrisonMost(RUINS, undefined);
const settled = (more: Partial<Settlement> = {}): Record<string, Settlement> => ({ [RUINS]: { since: 0, lastCollectedAt: 1000, raidedOn: 0, ...more } });
/** the first day from `from` on which somebody comes */
const nextAttack = (from: number) => { for (let day = from; ; day++) if (attackerOn(game(), RUINS, day)) return day; };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [], villagers: [], chronicle: [], allegiance: 100, settlements: settled() });
  Object.assign(worldEnv, { time: 0.5, dayCount: 9 });
  Object.assign(difficultyState, THREAT);
  return () => { vi.restoreAllMocks(); Object.assign(worldEnv, { time: 0.5, dayCount: 0 }); };
});

describe('an attack', () => {
  it('comes by the day, never within a few days of the last, and never on one that is not free', () => {
    const days = Array.from({ length: 200 }, (_, day) => !!attackerOn(game(), RUINS, day));
    expect(days.slice(0, CALM)).toEqual(Array(CALM).fill(false));
    // (with a house at its most set against the player, about every third day)
    expect(days.filter(Boolean).length).toBeGreaterThan(45);
    expect(days.filter(Boolean).length).toBeLessThan(95);
    for (const taken of [{ siege: { day: 3, at: 0, house: null, band: null } }, { lost: { day: 3, at: 0, house: null, band: null } }]) {
      useGameStore.setState({ settlements: settled(taken) });
      expect(Array.from({ length: 50 }, (_, day) => attackerOn(game(), RUINS, day)).some(Boolean)).toBe(false);
    }
  });

  it('comes from nobody when nobody is against the player', () => {
    useGameStore.setState({ allegiance: 0 });
    expect(Array.from({ length: 100 }, (_, day) => attackerOn(game(), RUINS, day)).some(Boolean)).toBe(false);
  });

  it('counts from the day on which a save from before is first looked at', () => {
    useGameStore.setState({ settlements: settled({ raidedOn: undefined }) });
    expect(newDay(game(), 40, 0, THREAT)).toMatchObject({ settlements: settled({ raidedOn: 40 }), ravens: [] });
  });

  it('leaves alone the one where the player is', () => {
    useGameStore.setState({ destination: RUINS });
    expect(newDay(game(), nextAttack(5), 0, THREAT)).toBeNull();
  });
});

describe('the guards of a settlement', () => {
  const day = () => nextAttack(5);

  it('beat them back if they are good enough, and learn from it', () => {
    useGameStore.setState({ villagers: [1, 2, 3, 4].map((i) => knight(i, { garrison: RUINS })) });
    expect(newDay(game(), day(), 0, THREAT)).toMatchObject({ held: [RUINS], fallen: [], ravens: [{ kind: 'held', world: RUINS }] });
    worldEnv.dayCount = day() - 1;
    rollDay();
    expect(isFree(game().settlements[RUINS])).toBe(true);
    expect(game().villagers.every(({ xp }) => xp === 15)).toBe(true);
    expect(game().chronicle.at(-1)).toMatchObject({ kind: 'settlementWon', name: 'the Old Ruins' });
  });

  it('are fewer than are needed: raiders surround it, and after two days it is lost and the guards come home wounded', () => {
    useGameStore.setState({ villagers: [knight(1, { garrison: RUINS, level: 1, loadout: undefined, gear: undefined })] });
    worldEnv.dayCount = day() - 1;
    rollDay();
    const began = worldEnv.dayCount;
    expect(game().settlements[RUINS].siege).toMatchObject({ day: began, house: 'cedric' });
    expect(game().villagers[0].hurtUntil).toBe(began + 2);
    rollDay();
    expect(game().settlements[RUINS]).toMatchObject({ siege: { day: began } });
    rollDay();
    expect(worldEnv.dayCount - began).toBe(holdsFor(RUINS, game().settlements[RUINS]));
    expect(game().settlements[RUINS]).toMatchObject({ lost: { house: 'cedric' } });
    expect(game().settlements[RUINS].siege).toBeUndefined();
    expect(game().villagers[0].garrison).toBeUndefined();
    const came = () => game().ravens.filter(({ world }) => world === RUINS).map(({ kind }) => kind);
    expect(came()).toEqual(['besieged', 'lastDay', 'fallen']);
    expect(game().chronicle.at(-1)).toMatchObject({ kind: 'settlementFallen' });
    rollDay();
    expect(came()).toHaveLength(3);
  });

  it('fight with half their health while they are wounded', () => {
    const fit = guardFighter(knight(1), game(), 5), hurt = guardFighter(knight(1, { hurtUntil: 6 }), game(), 5);
    expect(hurt.hp).toBe(fit.hp / 2);
    expect(guardFighter(knight(1, { hurtUntil: 6 }), game(), 6).hp).toBe(fit.hp);
  });

  it('are sent there one by one, no more than there is room for, and none through a siege', () => {
    useGameStore.setState({ villagers: Array.from({ length: MOST + 1 }, (_, i) => knight(i, { stationId: 'tower' })) });
    for (const { id } of game().villagers) game().postGuard(id, RUINS);
    expect(garrisonOf(game().villagers, RUINS)).toHaveLength(MOST);
    expect(game().villagers[0].stationId).toBeNull();
    expect(game().villagers.at(-1)).toMatchObject({ stationId: 'tower' });
    useGameStore.setState({ settlements: settled({ siege: { day: 9, at: 0, house: 'cedric', band: null } }) });
    game().postGuard('g0', null);
    expect(garrisonOf(game().villagers, RUINS)).toHaveLength(MOST);
    useGameStore.setState({ settlements: settled() });
    game().postGuard('g0', null);
    expect(garrisonOf(game().villagers, RUINS)).toHaveLength(MOST - 1);
    game().assignJob('g1', 'miner');
    expect(game().villagers[1].garrison).toBeUndefined();
  });
});

describe('the player comes', () => {
  const claim = { x: WORLD_DESTINATION_BY_ID[RUINS].origin.x, z: WORLD_DESTINATION_BY_ID[RUINS].origin.z, groundY: 0 };
  const there = (more: Partial<Settlement>) => {
    useGameStore.setState({ destination: RUINS, claimedWorlds: { [RUINS]: claim }, settlements: settled({ lastCollectedAt: 1000, ...more }) });
    Object.assign(playerState, { x: claim.x + 5, z: claim.z });
  };

  /** fights until it is over: whoever comes is struck down at once, or nobody is and they are all at the flag */
  function fight(wins: boolean) {
    let foes: WaveEnemy[] = [], next = 1;
    const notes: string[] = [], notify = vi.spyOn(game(), 'notify').mockImplementation((text) => { notes.push(text); }), run: SettlementRaidRun = { spawnTimer: 5, wasActive: false };
    const deps: WaveDeps = { enemies: () => foes, removeByWorld: () => { foes = []; }, send: (_, world, { x, z }) => { foes = [...foes, { id: next++, world, mob: { x, z, state: wins ? 'dying' : 'chase' } }]; return true; } };
    tickSettlementRaid(run, game(), 0.1, 1000, deps);
    expect(settlementRaidState.active).toBe(true);
    const { toBeat } = settlementSiege;
    for (let i = 0; settlementRaidState.active; i++) {
      if (i > 5000) throw new Error('it never ends');
      if (wins) foes = foes.slice(-1);
      tickSettlementRaid(run, game(), 0.5, 1000, deps);
    }
    notify.mockRestore();
    return { toBeat, came: next - 1, notes };
  }

  it.each([['siege', 'settlementWon'], ['lost', 'settlementRetaken']] as const)('drives them off (%s), and it is free and pays on from where it was', (how, told) => {
    vi.spyOn(Date, 'now').mockReturnValue(50_000);
    there({ [how]: { day: 8, at: 20_000, house: 'cedric', band: null } });
    game().collectSettlementYield(RUINS);
    expect(game().settlements[RUINS].lastCollectedAt).toBe(1000);
    const { toBeat, came, notes } = fight(true);
    expect(came).toBe(toBeat);
    expect(notes[0]).toContain(`Beat ${toBeat} of them`);
    expect(game().settlements[RUINS]).toMatchObject({ lastCollectedAt: 31_000, raidedOn: 9 });
    expect(isFree(game().settlements[RUINS])).toBe(true);
    expect(game().chronicle.at(-1)).toMatchObject({ kind: told });
  });

  it('is beaten himself: they are still there, and it can be tried again', () => {
    there({ siege: { day: 8, at: 20_000, house: 'cedric', band: null } });
    fight(false);
    expect(game().settlements[RUINS].siege).toBeDefined();
    expect(game().chronicle).toEqual([]);
  });
});

describe('the ravens', () => {
  it('are kept, the last ones, and counted until they are read', () => {
    for (let i = 0; i < KEPT + 3; i++) game().sendRaven({ kind: 'settler', world: RUINS, name: `Wat ${i}` });
    expect(game().ravens).toHaveLength(KEPT);
    expect(ravenWords(game().ravens[0])).toBe('Wat 3 has come to live at the Old Ruins. Give them a job in the roster.');
    expect(unread(game().ravens)).toBe(KEPT);
    game().readRavens();
    expect(unread(game().ravens)).toBe(0);
  });

  it('tell once of a caravan that has arrived', () => {
    useGameStore.setState({ settlements: {}, caravans: { road: { from: RUINS, to: 'template-07', item: 'wood', amount: 1, insured: true, departedAt: 0, etaMs: 1 } } });
    rollDay();
    rollDay();
    expect(game().ravens.map(({ kind }) => kind)).toEqual(['caravan']);
  });
});
