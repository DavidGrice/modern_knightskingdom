import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { useEnemyStore } from '@/game/combat';
import { worldEnv } from './env';
import { hideoutGuardDirector } from './directors/campGuards';
import { hideoutGuardAt, raidActive, raidCooldown, raidForce, raidLost, raidPlan, resetDirectors } from './directors/state';
import { raidDirector } from './directors/raidDirector';
import { HIDEOUT_AT } from './data/hideouts';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { sentrySpots } from './strongholds';
import { freshHideouts, grownHideouts } from './hideouts';
import { tickWaveDefense, type WaveDeps, type WaveEnemy } from './waveDefense';
import { settlementRaidState, tickSettlementRaid, type SettlementRaidTickStore } from './settlementRaid';
import { majorEventOn } from './majorEvents';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig } from './types';
import { gameClock } from './clock';

// G-16a's goldens, written and run on the unchanged base (main at 8bd3d4b) before the assault was built: what a band's
// camp, its growth, the two hold-the-plot fights and a home raid's start did then, which storming a camp must leave as
// it was wherever no assault is on. (F-19 changed one of them on purpose: a plot's raider is sent at the claimed flag,
// not brought up on a ring about the destination's origin; and the review's balance fix took a settlement raid's drain
// from 6 a second to 1.)

const HERO: CharacterConfig = { name: 'Golden', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const WOLVES = HIDEOUT_AT['template-03'];
const G = WOLVES.destination;
let notes: string[] = [];

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  game().newGame(HERO);
  notes = [];
  useGameStore.setState({ notify: (m: string) => { notes.push(m); }, nodes: [] } as never);
  useEnemyStore.setState({ enemies: [] });
  resetDirectors();
});
afterEach(() => {
  vi.restoreAllMocks();
  resetDirectors();
  worldEnv.night = 0;
  Object.assign(settlementRaidState, { active: false, destId: null, deadline: 0, plotHp: 120, source: null });
});

const bands = (wolves: number) => game().hideouts.map((h) => ({ ...h, strength: h.destination === G ? wolves : 0 }));
const tick = (timer = 0) => {
  const t = { current: timer };
  hideoutGuardDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, t, hideoutGuardAt);
  return t;
};
const homes = () => useEnemyStore.getState().enemies.map((e) => [e.kind, e.raid, e.world, +e.mob.homeX.toFixed(3), +e.mob.homeZ.toFixed(3)]);

describe("golden: a band's men at its camp", () => {
  it('a sentry a strength by its fire, as the player comes; one felled made up on the cooldown; the surplus gone at his next arrival', () => {
    const spots = sentrySpots(WOLVES, null).map((p) => [+p.x.toFixed(3), +p.z.toFixed(3)]);
    useGameStore.setState({ destination: G, hideouts: bands(1) });
    tick();
    expect(homes()).toEqual([['bandit', false, G, ...spots[0]]]);
    useGameStore.setState({ hideouts: bands(2) });
    const t = tick(0);
    expect(homes()).toEqual([['bandit', false, G, ...spots[0]], ['bandit', false, G, ...spots[1]]]);
    expect(t.current).toBeGreaterThanOrEqual(20);
    // one felled: nobody for the cooldown's first 19 ticks
    useEnemyStore.getState().enemies[0].mob.state = 'dying';
    const timer = { current: 20 };
    for (let s = 0; s < 19; s++) hideoutGuardDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, timer, hideoutGuardAt);
    expect(useEnemyStore.getState().enemies).toHaveLength(2);
    for (let s = 0; s < 3; s++) hideoutGuardDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, timer, hideoutGuardAt);
    expect(useEnemyStore.getState().enemies.filter((e) => e.mob.state !== 'dying')).toHaveLength(2);
    // away, the band down to 1, and back: the one its strength calls for
    useGameStore.setState({ destination: null });
    tick();
    useEnemyStore.setState({ enemies: useEnemyStore.getState().enemies.filter((e) => e.mob.state !== 'dying') });
    useGameStore.setState({ destination: G, hideouts: bands(1) });
    tick();
    expect(homes()).toEqual([['bandit', false, G, ...spots[0]]]);
  });
});

describe('golden: a band beaten, and its growth', () => {
  it('hideoutBeaten: a strength weaker and two days of rest, with its word', () => {
    worldEnv.dayCount = 10;
    useGameStore.setState({ hideouts: bands(2).map((h) => ({ ...h, scouted: h.destination === G })) });
    game().hideoutBeaten(G);
    const h = game().hideouts.find((x) => x.destination === G)!;
    expect([h.strength, h.lastGrowthDay, h.burntUntil]).toEqual([1, 12, 0]);
    expect(notes).toEqual(['The Reed Wolves are weaker now. They have lost men.']);
    game().hideoutBeaten(G);
    expect(notes.at(-1)).toBe('The Reed Wolves are beaten, for now.');
  });

  it('grows the two bands from nothing on the days it always did', () => {
    let hs = freshHideouts(0);
    const seen: string[] = [];
    for (let day = 1; day <= 24; day++) {
      hs = grownHideouts(hs, day);
      seen.push(hs.map((h) => h.strength).join(''));
    }
    expect(seen.join(' ')).toBe('00 10 11 11 22 22 33 33 44 44 55 55 55 55 55 55 55 55 55 55 55 55 55 55');
  });
});

describe('golden: the hold-the-plot fights', () => {
  const dice = (...values: number[]) => {
    const left = [...values];
    vi.spyOn(Math, 'random').mockImplementation(() => { if (!left.length) throw new Error('one Math.random too many'); return left.shift()!; });
  };
  const store = (list: WaveEnemy[] = []) => {
    const s = { list, calls: [] as unknown[][] };
    const deps: WaveDeps = {
      enemies: () => s.list,
      send: (kind, destId, c) => { s.calls.push(['send', kind, destId, c]); s.list = [...s.list, { world: destId, mob: { x: c.x + 25, z: c.z } }]; return true; },
      removeByWorld: (w) => { s.calls.push(['removeByWorld', w]); },
    };
    return { s, deps };
  };

  it("Defend the Plot's core: ten frames of the timer, the raiders sent and the drain", () => {
    const GROUND = 'challenge-3';
    const dest = WORLD_DESTINATION_BY_ID[GROUND];
    const claim = { x: dest.origin.x, z: dest.origin.z };
    const { s, deps } = store([{ world: GROUND, mob: { x: claim.x + 2, z: claim.z } }]);
    const run = { spawnTimer: 1 };
    const rec = { plotHp: 100, deadline: 99 };
    dice(0, 0.99);
    const out: string[] = [];
    for (let f = 0; f < 10; f++) out.push(tickWaveDefense(run, rec, GROUND, claim, 0.5, f, { kinds: ['skeleton', 'bandit'], maxLive: 3, intervalS: 2, drainPerSec: 4, proximityRadius: 7 }, deps));
    expect(out.every((o) => o === 'running')).toBe(true);
    expect(s.calls).toEqual([['send', 'skeleton', GROUND, claim], ['send', 'bandit', GROUND, claim]]);
    expect(run.spawnTimer).toBeCloseTo(0, 9); // the third held back by the live cap, its timer run out
    expect(rec.plotHp).toBeCloseTo(80, 9);
  });

  it("a settlement raid: its start, its first spawn 1.5 s on, and the drain", () => {
    const CAMP = 'template-04';
    const dest = WORLD_DESTINATION_BY_ID[CAMP];
    const claim = { x: dest.origin.x + 5, z: dest.origin.z - 5, groundY: 0 };
    Object.assign(settlementRaidState, { active: false, destId: null, deadline: 0, plotHp: 120, source: null });
    worldEnv.night = 0.9;
    vi.spyOn(gameClock, 'now').mockReturnValue(50_000);
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000 + 86_400_000);
    const calls: unknown[][] = [];
    const st = {
      destination: CAMP, allegiance: 100, war: { leans: {}, moved: [], helped: {} }, settlements: { [CAMP]: { since: 1_700_000_000_000, lastCollectedAt: 1_700_000_000_000 } },
      claimedWorlds: { [CAMP]: claim }, hideouts: [],
      notify: (text: unknown) => { calls.push(['notify', text]); },
      resolveSettlementRaid: (...a: unknown[]) => { calls.push(['resolve', ...a]); },
      hideoutBeaten: (d: unknown) => { calls.push(['beaten', d]); },
    } as unknown as SettlementRaidTickStore;
    const { s, deps } = store([{ world: CAMP, mob: { x: claim.x + 1, z: claim.z } }]);
    const run = { spawnTimer: 5, wasActive: false };
    dice(0);
    for (let f = 0; f < 5; f++) tickSettlementRaid(run, st, 0.5, 50_000, deps);
    expect(calls).toEqual([['notify', "Cedric the Bull's riders attack your settlement at the Siege Camp!"]]);
    expect(s.calls).toEqual([['send', 'bandit', CAMP, claim]]);
    expect(settlementRaidState.plotHp).toBeCloseTo(120 - 1 * 0.5 * 4, 9);
  });
});

describe("golden: a home raid's start", () => {
  it('with nothing else on, the forced roll sounds the horn: thirty seconds to the raiders, the event the raid', () => {
    vi.spyOn(Math, 'random').mockImplementation(() => 0.999);
    useGameStore.setState({
      buildings: [0, 1, 2, 3].map((i) => ({ id: 'w' + i, type: 'wall' as const, x: 30 + i * 4, z: 40, rot: 0, built: 1 })),
      unlocks: [...game().unlocks, 'mining'],
    } as never);
    worldEnv.time = 0.5;
    expect(majorEventOn()).toBeNull();
    raidForce.current = true;
    raidDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, raidCooldown, raidActive, raidLost);
    expect([raidPlan.incoming, majorEventOn()]).toEqual([30, 'raid']);
  });
});
