import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { combatState, damagePlayer, useEnemyStore } from '@/game/combat';
import { worldEnv } from '@/game/env';
import { playerState } from '@/game/playerState';
import { rollDay } from '@/game/dayRollover';
import { raiderLadderState } from '@/game/raiderLadder';
import { raiderRamState } from '@/game/raiderRam';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, Hideout, PlacedBuilding, SaveGame } from '@/game/types';
import { CARAVAN_ROUTES, caravanRiskQuote, effectiveCaravanRisk } from './data/caravan';
import { CAMPAIGN, CAMPAIGN_BEATS } from './data/campaign';
import { HIDEOUTS, HIDEOUT_AT, hideoutSpot } from './data/hideouts';
import { NPC_BY_ID, poisForDestination } from './data/npcs';
import { QUESTS } from './data/quests';
import { validateGameData } from './data/validate';
import { CEDRIC_CAMP } from './data/world';
import { TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID } from './data/worlds';
import { hideoutScoutDirector } from './directors/hideoutScout';
import { raidDirector } from './directors/raidDirector';
import { raidAdded, raidChance, raidDue } from './directors/raidTiming';
import { settleRaid } from './directors/raidSettle';
import { raidActive, raidCooldown, raidForce, raidLost, raidPlan } from './directors/state';
import { arenaState } from './arena';
import { FRESH_MOSAIC } from './mosaic/mosaic';
import { dungeonState } from './dungeon';
import {
  HIDEOUT_SIGHT, MAX_STRENGTH, burntOut, falconFinds, freshHideouts, grownHideouts, hideoutPressure, isHidden, knownBand, pressureShare,
  raidersAdded, raidingBand, siegeSure, strengthWords, weakenedHideouts,
} from './hideouts';
import {
  settlementRaidCooldownMs, settlementRaidMaxLive, settlementRaidSource, settlementRaidState, startSettlementRaid,
  tickSettlementRaid,
} from './settlementRaid';
import type { WaveDeps } from './waveDefense';
import { eventOf } from '@/components/hud/eventWords';
import RaidReportPanel from '@/components/hud/RaidReportPanel';
import TravelPanel from '@/components/hud/TravelPanel';
import { gameClock } from './clock';
import { yawTo } from './facing';

// G-15a · the outlaw bands' hideouts. (With both at nothing everything is as it was: hideouts.golden.test.ts.)

// a server render reads a store's initial state: the panels here read the store as it stands (as TravelPanel.test.ts's)
vi.mock('@/game/store/gameStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/game/store/gameStore')>();
  const store = real.useGameStore;
  return { ...real, useGameStore: Object.assign((select: (s: ReturnType<typeof store.getState>) => unknown) => select(store.getState()), store) };
});

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const RIVER = 'template-03', KEEP = 'template-06', CAMP = 'template-04', RUINS = 'template-08';
const game = () => useGameStore.getState();
/** the two bands at these strengths, due to grow whenever their gap is up from day 0 */
const at = (river: number, keep: number, o: Partial<Hideout> = {}): Hideout[] =>
  freshHideouts(0).map((h) => ({ ...h, strength: h.destination === RIVER ? river : keep, ...o }));
const strengths = () => game().hideouts.map((h) => h.strength);
let notes: string[] = [];
const listen = () => { notes = []; useGameStore.setState({ notify: (text: string) => { notes.push(text); } } as never); };
const begin = () => { game().newGame(HERO); listen(); };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  vi.spyOn(audio, 'playOnDemand').mockImplementation((() => undefined) as never);
  begin();
  combatState.iframeUntil = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  worldEnv.night = 0;
  Object.assign(settlementRaidState, { active: false, destId: null, source: null });
});

describe('a band grows', () => {
  /** the days a site takes from nothing to full strength, from each of forty beginnings */
  const toFull = (i: number) => [...Array(40).keys()].map((from) => {
    let h = freshHideouts(from);
    for (let day = from + 1; ; day++) {
      h = grownHideouts(h, day);
      if (h[i].strength === MAX_STRENGTH) return day - from;
    }
  });

  it('to full strength in some eleven days, at either site, and no further', () => {
    for (const i of [0, 1]) {
      const days = toFull(i);
      const mean = days.reduce((a, d) => a + d, 0) / days.length;
      expect(mean).toBeGreaterThan(10);
      expect(mean).toBeLessThan(12);
      expect(Math.min(...days)).toBeGreaterThanOrEqual(10);
      expect(Math.max(...days)).toBeLessThanOrEqual(15);
    }
    const full = at(5, 5);
    expect(grownHideouts(full, 400)).toBe(full);
  });

  it('never twice for one day, one strength at the most however many have gone, and the same for the same day', () => {
    const was = at(1, 1);
    const once = grownHideouts(was, 300);
    expect(once.map((h) => [h.strength, h.lastGrowthDay])).toEqual([[2, 300], [2, 300]]);
    expect(grownHideouts(once, 300)).toBe(once);
    expect(grownHideouts(was, 300)).toEqual(once);
    expect(grownHideouts(once, 301)).toBe(once); // two days at the least
  });

  it('not while it is burnt out; after, from nothing, as any other', () => {
    let h = burntOut(at(4, 0, { lastGrowthDay: 20 }), RIVER, 26);
    expect(h[0]).toMatchObject({ strength: 0, burntUntil: 26, lastGrowthDay: 20 });
    for (let day = 21; day <= 27; day++) h = grownHideouts(h, day);
    expect(h[0].strength).toBe(0);
    h = grownHideouts(grownHideouts(h, 28), 29);
    expect(h[0].strength).toBe(1);
    expect(h[1].strength).toBeGreaterThan(1); // the other went on growing
  });

  it('a site the save has no row for begins there and then', () => {
    expect(grownHideouts([], 12)).toEqual(freshHideouts(12));
  });

  it('by nothing but the day: no roll of the dice', () => {
    vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('a roll of the dice'); });
    let h = freshHideouts(0);
    for (let day = 1; day < 60; day++) { h = grownHideouts(h, day); falconFinds(h, day); raidingBand(h, day); }
    expect(h.map((r) => r.strength)).toEqual([5, 5]);
  });
});

describe('the days turn', () => {
  /** two bands due to grow at the next day's turn */
  const due = () => { worldEnv.dayCount = 30; useGameStore.setState({ hideouts: at(1, 1) }); };

  it('by the clock, by a bed and by a knock-out, and each grows them once', () => {
    due();
    rollDay();
    expect(strengths()).toEqual([2, 2]);
    expect(game().dirty).toBe(true);

    due();
    worldEnv.time = 0.9;
    game().sleep();
    expect([strengths(), worldEnv.dayCount, game().hideouts[0].lastGrowthDay]).toEqual([[2, 2], 31, 31]);
    game().sleep(); // the same morning: no new day
    expect(strengths()).toEqual([2, 2]);

    due();
    worldEnv.time = 0.8;
    damagePlayer(9999);
    expect([strengths(), worldEnv.dayCount]).toEqual([[2, 2], 31]);
  });

  it('away from home, in the build view and behind a panel too', () => {
    for (const o of [{ destination: 'template-01' }, { buildMode: true }, { panel: 'inventory' }]) {
      begin();
      due();
      useGameStore.setState(o as never);
      rollDay();
      expect(strengths()).toEqual([2, 2]);
    }
  });

  it('once a day still after a second game and a load in the same tab, and not at all with no game begun', () => {
    begin();
    game().loadFromSave(JSON.parse(JSON.stringify(game().toSave())) as SaveGame);
    const { turnHideouts } = game();
    const turn = vi.fn();
    useGameStore.setState({ turnHideouts: turn } as never);
    worldEnv.dayCount = 6;
    rollDay();
    expect(turn.mock.calls).toEqual([[7]]);
    useGameStore.setState({ character: null });
    rollDay();
    expect(turn).toHaveBeenCalledTimes(1);
    useGameStore.setState({ turnHideouts });
  });

  it('are told of twice: as a band not yet found is strong enough to be felt, and as one can bring a ram', () => {
    worldEnv.dayCount = 0;
    for (let day = 1; day <= 20; day++) rollDay();
    expect(strengths()).toEqual([5, 5]);
    expect([...notes].sort()).toEqual([
      'The outlaws near the River Landing are strong enough now to bring a ram to your gate.',
      'The outlaws near the Sister Keep are strong enough now to bring a ram to your gate.',
      'Travelers say that outlaws are gathering near the River Landing. The longer you leave them alone, the more often they will raid you.',
      'Travelers say that outlaws are gathering near the Sister Keep. The longer you leave them alone, the more often they will raid you.',
    ]);
    begin();
    worldEnv.dayCount = 0;
    useGameStore.setState({ hideouts: at(1, 1, { scouted: true }) });
    for (let day = 1; day <= 20; day++) rollDay();
    expect([...notes].sort()).toEqual([
      'The Broken Lances are strong enough now to bring a ram to your gate.',
      'The Reed Wolves are strong enough now to bring a ram to your gate.',
    ]);
  });
});

describe('the record', () => {
  it('a fresh game, and a New Game Plus, begin with both bands at nothing', () => {
    worldEnv.dayCount = 40;
    useGameStore.setState({ hideouts: at(5, 5, { scouted: true }) });
    begin();
    expect(game().hideouts).toEqual(freshHideouts(0));
    useGameStore.setState({ hideouts: at(5, 5, { scouted: true }) });
    game().startNewGamePlus(HERO, { xp: {}, mosaic: FRESH_MOSAIC } as never);
    expect(game().hideouts).toEqual(freshHideouts(0));
  });

  it('a save 200 days old from before them: both at nothing, counted from that day — and nothing is changed on it', () => {
    worldEnv.dayCount = 200;
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    delete save.hideouts;
    begin();
    game().loadFromSave(save);
    listen();
    expect(game().hideouts).toEqual(freshHideouts(200));
    expect(hideoutPressure(game().hideouts)).toBe(1);
    rollDay();
    expect([worldEnv.dayCount, strengths()]).toEqual([201, [0, 0]]);
    for (let d = 0; d < 2; d++) rollDay();
    expect(strengths()).toEqual([1, 1]);
  });

  it('is saved and loaded as it stands', () => {
    const hideouts: Hideout[] = [
      { destination: RIVER, strength: 3, scouted: true, burntUntil: 0, lastGrowthDay: 12 },
      { destination: KEEP, strength: 0, scouted: false, burntUntil: 19, lastGrowthDay: 9 },
    ];
    useGameStore.setState({ hideouts });
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    begin();
    game().loadFromSave(save);
    expect(game().hideouts).toEqual(hideouts);
  });

  it("a list not the sites' own — a site since moved or gone — breaks nothing, and is made theirs as the day turns", () => {
    worldEnv.dayCount = 20;
    const gone: Hideout = { destination: 'template-07', strength: 5, scouted: true, burntUntil: 0, lastGrowthDay: 10 };
    const rows: Hideout[] = [{ destination: RIVER, strength: 0, scouted: false, burntUntil: 0, lastGrowthDay: 20 }, gone];
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    save.hideouts = rows;
    begin();
    game().loadFromSave(save);
    listen();
    expect(game().hideouts).toEqual(rows);
    // its raid comes, named by no one, and is beaten off — with no word of a band it has no name for
    vi.spyOn(Math, 'random').mockImplementation(() => 0.999);
    establish();
    horn(); arrive();
    expect(raidPlan.source).toEqual({ house: null, band: 'template-07' });
    beaten();
    expect(knownBand({ house: null, band: 'template-07' }, game().hideouts)).toBeNull();
    useGameStore.setState({ hideouts: [rows[0], { ...gone, scouted: false }] });
    game().scoutHideout('template-07', 'falcon');
    expect(game().hideouts[1].scouted).toBe(false);
    expect(notes.filter((n) => /Reed|Lances|undefined|travel map/.test(n))).toEqual([]);
    rollDay();
    expect(game().hideouts.map((h) => [h.destination, h.strength])).toEqual([[RIVER, 0], [KEEP, 0]]);
  });
});

describe('the pressure', () => {
  it('is 1 with no band of any strength, and one number by their strengths together', () => {
    expect(hideoutPressure(freshHideouts(0))).toBe(1);
    expect(hideoutPressure([])).toBe(1);
    expect(hideoutPressure(at(3, 1))).toBeCloseTo(1.6, 9);
    expect(hideoutPressure(at(5, 5))).toBeCloseTo(2.5, 9);
    expect([at(0, 0), at(5, 0), at(5, 5)].map((h) => pressureShare(hideoutPressure(h)))).toEqual([0, 0.5, 1]);
  });

  it('brings raids oftener, hour by hour, and every raid that would have come still does', () => {
    const top = hideoutPressure(at(5, 5));
    let more = 0;
    for (let day = 0; day < 60; day++) {
      for (let hour = 0; hour < 24; hour++) {
        const was = raidDue(day, hour), is = raidDue(day, hour, top);
        if (was) expect(is).toBe(true);
        if (is) expect(raidAdded(day, hour, top)).toBe(!was); // the outlaws' own: those that would not have come
        expect(raidAdded(day, hour, 1)).toBe(false);
        if (is && !was) more++;
      }
    }
    expect(more).toBeGreaterThan(40);
    expect(raidChance(18, top)).toBeCloseTo(2.5 * raidChance(18), 9);
  });

  it("adds a raider, then two, to a band's raid; and a band of strength 4 is sure of its ram", () => {
    expect([at(0, 0), at(2, 1), at(2, 2), at(5, 2), at(4, 4), at(5, 5)].map((h) => raidersAdded(hideoutPressure(h)))).toEqual([0, 0, 1, 1, 2, 2]);
    expect([at(3, 3), at(4, 0), at(0, 5)].map(siegeSure)).toEqual([false, true, true]);
  });

  it("a raid is either band's, by their strengths, and the same one all that day", () => {
    expect(raidingBand(freshHideouts(0), 3)).toBeNull();
    expect(raidingBand(at(0, 2), 3)).toBe(KEEP);
    const days = [...Array(400).keys()].map((d) => raidingBand(at(3, 1), d));
    expect(days).toEqual([...Array(400).keys()].map((d) => raidingBand(at(3, 1), d)));
    const river = days.filter((b) => b === RIVER).length;
    expect(river).toBeGreaterThan(260);
    expect(river).toBeLessThan(340);
  });
});

/** the homestead established, with a finished wall-walk for a ladder */
const establish = (o: object = {}) => useGameStore.setState({
  buildings: [0, 1, 2, 3].map((i): PlacedBuilding => ({ id: 'w' + i, type: 'wall', x: 30 + i * 4, z: 30, rot: 0, built: 1 })),
  unlocks: [...game().unlocks, 'mining'], keep: { x: 0, z: 0, parts: { nw: 'corner_turret' }, built: { nw: 1 } }, ...o,
} as never);
const tick = () => raidDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, raidCooldown, raidActive, raidLost);
const horn = () => { raidCooldown.current = 0; raidForce.current = true; tick(); };
const arrive = () => { while (raidPlan.incoming > 0) tick(); };
const raiders = () => useEnemyStore.getState().enemies.filter((e) => e.raid).map((e) => e.kind);
const beaten = () => { useEnemyStore.getState().clear(); tick(); };
/** the clock at a day and an hour no raid would come in but for the outlaws (`added`), or at one that would anyway */
function atHour(added: boolean): void {
  for (let day = 0; ; day++) {
    for (let hour = 0; hour < 24; hour++) {
      if (!raidDue(day, hour, 2.5) || raidDue(day, hour) === added) continue;
      Object.assign(worldEnv, { dayCount: day, time: (hour + 0.5) / 24 });
      return;
    }
  }
}
/** a raid set out by the hour's own odds, and come */
const come = (added: boolean) => { atHour(added); raidCooldown.current = 0; tick(); expect(raidPlan.incoming).toBeGreaterThan(0); arrive(); };

describe('a raid on the homestead', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockImplementation(() => 0.999); // no ram, no ladder, no Cedric of the dice's own
    establish();
  });

  it('with both bands at full strength: a captain and four, the ram and the ladder, where the dice would bring neither', () => {
    horn(); arrive();
    expect([raiders(), raiderRamState.active, raiderLadderState.active, raidPlan.source]).toEqual([['gilbert', 'bandit', 'bandit'], false, false, { house: null, band: null }]);
    begin();
    establish({ hideouts: at(5, 5) });
    horn(); arrive();
    expect([raiders().length, raiders()[0], raiderRamState.active, raiderLadderState.active]).toEqual([5, 'captain', true, true]);
    expect([RIVER, KEEP]).toContain(raidPlan.source!.band);
  });

  it('brings no ladder where there is no wall-walk', () => {
    establish({ hideouts: at(5, 5), keep: null });
    horn(); arrive();
    expect([raiderRamState.active, raiderLadderState.active]).toEqual([true, false]);
  });

  it("sworn to Cedric: the raids the outlaws add are theirs; those that would have come are the crown's still, as they were", () => {
    establish({ hideouts: at(5, 5), alliance: 'cedric' });
    come(false);
    expect([raiders(), raidPlan.source, raiderRamState.active]).toEqual([['royal', 'royal', 'royal'], { house: 'leo', band: null }, false]);
    beaten();
    expect(strengths()).toEqual([5, 5]); // a house's raid beaten off costs the bands nothing
    expect(notes).toContain('The raid is beaten back! The knights left 4 Planks, 4 Stone and 2 Iron Ore behind for you.');
    come(true);
    // under one of its own, not Gilbert, who is Cedric's: no word of him, nor his voice
    expect([raiders()[0], raiders().includes('gilbert'), raiders().length, raidPlan.source!.house]).toEqual(['captain', false, 5, null]);
    expect(raidPlan.source!.band).not.toBeNull();
    expect(notes.at(-1)).toMatch(/^Captain \w+ \w+ leads a band of outlaws against your homestead!$/);
    expect(notes.filter((n) => /Gilbert/.test(n))).toEqual([]);
    expect(vi.mocked(audio.playVoice).mock.calls.map((c) => c[0])).not.toContain('greeting_gilbert');
    beaten();
    expect(strengths().reduce((a, s) => a + s, 0)).toBe(9); // a band's raid beaten off, as anyone's
    // and named, once found
    begin();
    establish({ hideouts: at(5, 5, { scouted: true }), alliance: 'cedric' });
    come(true);
    expect(notes.at(-1)).toMatch(/^Captain \w+ \w+ leads the (Reed Wolves|Broken Lances) against your homestead!$/);
  });

  it("whose raid it is follows the oath he has as it comes: the crown's knights for none who has left Cedric since the horn, and for one sworn to him since, a band's raid is the band's", () => {
    // turned from Cedric in the warning (storySlice's betrayCedric: no oath): Gilbert's bandits, as on main — no knights
    establish({ alliance: 'cedric' });
    horn();
    expect(raidPlan.source).toEqual({ house: 'leo', band: null });
    useGameStore.setState({ alliance: null });
    arrive();
    expect([raiders()[0], raiders().includes('royal'), raidPlan.source]).toEqual(['gilbert', false, { house: null, band: null }]);
    expect(notes.filter((n) => /crown calls you/.test(n))).toEqual([]);
    // sworn to him in it, with a band about: the band's still, under its captain
    begin();
    establish({ hideouts: at(3, 0) });
    horn();
    expect(raidPlan.source).toEqual({ house: null, band: RIVER });
    useGameStore.setState({ alliance: 'cedric' });
    arrive();
    expect([raiders()[0], raiders().includes('gilbert'), raidPlan.source]).toEqual(['captain', false, { house: null, band: RIVER }]);
  });

  it('with Cedric at large: those the outlaws add are never his', () => {
    vi.mocked(Math.random).mockImplementation(() => 0.1);
    establish({ hideouts: at(5, 5), completedQuests: ['knights_arms'] });
    come(true);
    expect(raiders()[0]).toBe('captain');
    beaten();
    come(false);
    expect([raiders()[0], raidPlan.source]).toEqual(['cedric', { house: 'cedric', band: null }]);
  });

  it('Cedric taken, or sworn to, between the horn and the raid does not lead it', () => {
    // CHANGED (own check): sworn to him, with no band about, it is the crown's knights who come, as on main
    for (const [o, leader] of [[{ defeatedCedric: true }, 'gilbert'], [{ alliance: 'cedric' }, 'royal']] as const) {
      begin();
      vi.mocked(Math.random).mockImplementation(() => 0.1);
      establish({ completedQuests: ['knights_arms'] });
      horn();
      expect(raidPlan.source!.house).toBe('cedric');
      useGameStore.setState(o as never);
      arrive();
      expect(raiders()[0]).toBe(leader);
    }
  });

  it("is named by the horn, the banner and its leader once the band's hideout is found, and not before", () => {
    const banner = () => eventOf(game())!.title;
    establish({ hideouts: at(3, 0) });
    horn();
    expect(notes[0]).toMatch(/^The horn sounds! Raiders are coming from /);
    expect(banner()).toBe('Raiders on the road');
    arrive();
    expect(notes.at(-1)).toBe('Captain Ulf Longtooth leads a band of outlaws against your homestead!');
    begin();
    establish({ hideouts: at(3, 0, { scouted: true }) });
    horn();
    expect(notes[0]).toMatch(/^The horn sounds! The Reed Wolves are coming from /);
    expect(banner()).toBe('The Reed Wolves on the road');
    arrive();
    expect(notes.at(-1)).toBe('Captain Ulf Longtooth leads the Reed Wolves against your homestead!');
    begin();
    establish({ hideouts: at(3, 0, { scouted: true }), destination: RUINS });
    horn();
    expect(notes[0]).toMatch(/^Word from home: the Reed Wolves are on the road to the homestead\. /);
  });

  it('beaten off costs the band that sent it a strength, and says so; it is some days before it grows again', () => {
    worldEnv.dayCount = 50;
    establish({ hideouts: at(0, 3, { scouted: true, lastGrowthDay: 49 }) });
    horn(); arrive();
    beaten();
    expect(game().hideouts[1]).toMatchObject({ strength: 2, lastGrowthDay: 52 });
    expect(notes).toContain('The raid is beaten back! The bandits left 4 Planks, 4 Stone and 2 Iron Ore behind for you.');
    expect(notes).toContain('The Broken Lances are weaker now. They have lost men.');
    tick();
    expect(strengths()).toEqual([0, 2]); // once
    expect(raidPlan.source).toBeNull();
    for (let d = 0; d < 3; d++) rollDay();
    expect(strengths()[1]).toBe(2);
    expect(weakenedHideouts(at(0, 0), RIVER, 9)).toEqual(at(0, 0));
  });

  it('lost costs it nothing, knocked out or settled away; and the report names whose men they were', () => {
    establish({ hideouts: at(0, 3, { lastGrowthDay: 1e6 }) });
    horn(); arrive();
    damagePlayer(9999);
    expect(game().raidReport).toMatchObject({ outcome: 'lost', from: 'a band of outlaws whose hideout you have not found' });
    tick();
    expect(strengths()).toEqual([0, 3]);
    expect(renderToStaticMarkup(createElement(RaidReportPanel))).toContain('A band of outlaws whose hideout you have not found');

    begin();
    establish({ hideouts: at(0, 3, { scouted: true }), destination: RUINS });
    horn(); arrive();
    settleRaid(game(), true);
    tick();
    expect([game().raidReport!.outcome, game().raidReport!.from, strengths()]).toEqual(['lost', 'the Broken Lances', [0, 3]]);

    for (const [o, from] of [[{ alliance: 'cedric' }, "the crown's knights"], [{}, 'Gilbert the Bad and his bandits']] as const) {
      begin();
      establish(o);
      horn(); arrive();
      damagePlayer(9999);
      expect(game().raidReport!.from).toBe(from);
    }
  });

  it('its source goes with the session', () => {
    establish({ hideouts: at(5, 5) });
    horn();
    expect(raidPlan.source).not.toBeNull();
    begin();
    expect(raidPlan.source).toBeNull();
  });
});

/** `days` of the raid director at 1 Hz on a 12-minute day from day 0, both bands held at `strength`, each raid beaten
 *  back a minute after it comes: whose raids set out */
function season(days: number, strength: number, o: object): Record<string, number> {
  begin();
  establish({ ...o, hideouts: at(strength, strength) });
  Object.assign(worldEnv, { dayLength: 720, dayCount: 0, time: 0 });
  const sent: Record<string, number> = {};
  let clearAt = -1;
  for (let t = 0; t < days * 720; t++) {
    const was = raidPlan.incoming;
    tick();
    if (!was && raidPlan.incoming > 0) {
      const { house, band } = raidPlan.source!;
      const whose = house ?? (band ? 'bands' : 'gilbert');
      sent[whose] = (sent[whose] ?? 0) + 1;
      clearAt = t + raidPlan.incoming + 60;
    }
    if (t === clearAt) useEnemyStore.getState().clear();
    const next = (worldEnv.time + 1 / 720) % 1;
    if (next < worldEnv.time) { rollDay(); useGameStore.setState({ hideouts: at(strength, strength) }); }
    worldEnv.time = next;
  }
  return sent;
}

describe('three hundred days of raids, at the pressure\'s top and with none', () => {
  it("come at most about once a day (OD-06), and the houses' own no oftener than they did", () => {
    vi.spyOn(Math, 'random').mockImplementation(() => 0.5);
    const total = (s: Record<string, number>) => Object.values(s).reduce((a, n) => a + n, 0);
    const none = season(300, 0, { alliance: 'cedric' }), top = season(300, 5, { alliance: 'cedric' });
    expect(none).toEqual({ leo: total(none) });
    expect(total(none) / 300).toBeGreaterThan(0.3);
    expect(total(top)).toBeGreaterThan(1.2 * total(none));
    expect(total(top) / 300).toBeLessThan(0.67); // a day and a half between any two
    expect(top.leo).toBeLessThanOrEqual(none.leo);
    expect(top.bands).toBeGreaterThan(top.leo);
  });
});

describe('a raid on a settlement', () => {
  let sent: string[] = [];
  const deps: WaveDeps = { enemies: () => [], send: (kind) => { sent.push(kind); return true; }, removeByWorld: () => {} };
  /** standing at his settlement after dusk, its last raid `ago` (a day, if not said) */
  function settled(allegiance: number, hideouts: Hideout[], ago = 24 * 3_600_000): void {
    begin();
    sent = [];
    worldEnv.night = 0.9;
    const then = Date.now() - ago;
    Object.assign(settlementRaidState, { active: false, destId: null, source: null });
    useGameStore.setState({
      allegiance, hideouts, destination: CAMP, settlements: { [CAMP]: { since: then, lastCollectedAt: then } }, claimedWorlds: { [CAMP]: { x: 1905, z: 995, groundY: 0 } },
    });
  }
  const frame = (run = { spawnTimer: 5, wasActive: false }, d = deps) => { tickSettlementRaid(run, game(), 0.1, gameClock.now(), d); return run; };
  const waves = (run: { spawnTimer: number; wasActive: boolean }) => { for (let i = 0; i < 24; i++) { run.spawnTimer = 0; run.wasActive = true; frame(run); } };

  it("falls on a neutral player's too, while the outlaws have any strength", () => {
    settled(0, at(0, 0));
    frame();
    expect(settlementRaidState.active).toBe(false);
    settled(0, at(2, 0));
    frame();
    expect([settlementRaidState.active, settlementRaidState.source, notes]).toEqual([true, { house: null, band: RIVER }, ['Outlaws attack your settlement at the Siege Camp!']]);
    settled(0, at(2, 0, { scouted: true }));
    frame();
    expect(notes).toEqual(['The Reed Wolves attack your settlement at the Siege Camp!']);
  });

  it("is the outlaws' while they press harder than the standing does, and the house's while they do not — either house's man", () => {
    expect(settlementRaidSource(50, at(0, 0), 1)).toEqual({ house: 'cedric', band: null });
    expect(settlementRaidSource(-50, at(0, 0), 1)).toEqual({ house: 'leo', band: null });
    expect(settlementRaidSource(0, at(0, 0), 1)).toBeNull();
    for (const a of [50, -50]) { // pressed 0.44 by the house
      expect(settlementRaidSource(a, at(4, 0), 1)!.house).not.toBeNull(); // 0.4 by the outlaws
      expect(settlementRaidSource(a, at(5, 0), 1)).toEqual({ house: null, band: RIVER }); // 0.5
    }
    // sworn to the full, the house presses at its top, which the outlaws' can only equal: the house's, however strong
    // the bands (they still come oftener at home, and rob the roads)
    for (const a of [100, -100]) expect(settlementRaidSource(a, at(5, 5), 1)!.house).not.toBeNull();
  });

  it("sends bandits and mounted raiders to its end, whatever the player's standing does meanwhile", () => {
    for (const standing of [0, 100, -100]) {
      settled(0, at(5, 5));
      const run = frame();
      useGameStore.setState({ allegiance: standing });
      waves(run);
      expect(new Set(sent)).toEqual(new Set(['bandit', 'mountedRaider']));
    }
    // and a house's goes on as its own (base: none came once he stood unsworn)
    settled(-100, at(0, 0));
    const run = frame();
    useGameStore.setState({ allegiance: 0 });
    waves(run);
    expect(new Set(sent)).toEqual(new Set(['royal', 'mountedRaider']));
  });

  it('comes as soon, and as many, as the higher pressure has it', () => {
    const top = hideoutPressure(at(5, 5)), half = hideoutPressure(at(5, 0));
    expect(settlementRaidCooldownMs(0, top)).toBe(6 * 60_000);
    expect(settlementRaidCooldownMs(0, half)).toBe(10.5 * 60_000);
    expect(settlementRaidCooldownMs(100, half)).toBe(6 * 60_000);
    expect([settlementRaidMaxLive(0, top), settlementRaidMaxLive(0, half), settlementRaidMaxLive(-100, half)]).toEqual([5, 4, 5]);
    settled(0, at(5, 5), 7 * 60_000);
    frame();
    expect(settlementRaidState.active).toBe(true);
    settled(0, at(1, 0), 7 * 60_000);
    frame();
    expect(settlementRaidState.active).toBe(false);
  });

  it('keeps as many on the ground as the outlaws\' pressure has it', () => {
    settled(0, at(5, 5));
    const run = frame();
    const four = { ...deps, enemies: () => Array.from({ length: 4 }, () => ({ world: CAMP, mob: { x: 0, z: 0 } })) };
    run.spawnTimer = 0; run.wasActive = true;
    tickSettlementRaid(run, game(), 0.1, gameClock.now(), four);
    expect(sent).toHaveLength(1); // a fifth
  });

  /** a raider there as the frame finds him: cut down, or struck till he broke, or neither */
  const raider = (mob: { state?: string; fleeing?: boolean }, world = CAMP): WaveDeps => ({ ...deps, enemies: () => [{ world, mob: { x: 0, z: 0, ...mob } }] });

  it("held costs the band a strength if it was fought — a raider felled, or beaten off — and nothing merely outlasted (F-19)", () => {
    for (const [d, left] of [
      [raider({ state: 'dying' }), 2], [raider({ state: 'chase', fleeing: true }), 2],
      [raider({ state: 'wander' }), 3], [raider({ state: 'dying' }, 'template-09'), 3], [deps, 3],
    ] as const) {
      settled(0, at(3, 0));
      const run = frame();
      frame(run, d); // once, early in the raid: he is gone by its end
      settlementRaidState.deadline = 0;
      frame(run);
      expect([settlementRaidState.active, strengths()]).toEqual([false, [left, 0]]);
    }
    // and the next raid is fought or not on its own account
    startSettlementRaid(CAMP);
    expect(settlementRaidState.fought).toBe(false);
  });

  it("lost, or a house's held, costs the bands nothing, fought or not", () => {
    settled(0, at(3, 0));
    let run = frame();
    frame(run, raider({ state: 'dying' }));
    useGameStore.setState({ destination: null });
    frame(run);
    expect([settlementRaidState.active, strengths()]).toEqual([false, [3, 0]]);

    settled(100, at(3, 0));
    run = frame();
    expect(settlementRaidState.source).toEqual({ house: 'cedric', band: null });
    frame(run, raider({ state: 'dying' }));
    settlementRaidState.deadline = 0;
    frame(run);
    expect(strengths()).toEqual([3, 0]);
  });
});

describe('the caravan roads', () => {
  const key = 'template-04|template-08';
  const dispatched = (hideouts: Hideout[]) => {
    begin();
    const now = Date.now();
    useGameStore.setState({
      hideouts, settlements: { [CAMP]: { since: now, lastCollectedAt: now }, [RUINS]: { since: now, lastCollectedAt: now } },
      villagers: [{ id: 'v1', name: 'v1', job: 'merchant', world: CAMP, gear: { carrier: 'cart' } }], inventory: { stone: 20 },
    } as never);
    game().dispatchCaravan(CAMP, RUINS, 'stone', 10, false);
    return game().caravans[key];
  };

  it('are riskier for the outlaws, under the same ceiling, and the quote says why', () => {
    const top = hideoutPressure(at(5, 5));
    expect(effectiveCaravanRisk(0.1, 0, top)).toBeCloseTo(0.35, 9);
    expect(effectiveCaravanRisk(0.1, 100, top)).toBeCloseTo(0.5, 9);
    expect(effectiveCaravanRisk(0.85, 100, top)).toBe(0.9);
    expect(caravanRiskQuote(0.1, 0, 1)).toBe('10% chance of a robbery if you do not insure it');
    expect(caravanRiskQuote(0.1, 0, top)).toBe('35% chance of a robbery if you do not insure it, higher than usual because of outlaws');
  });

  it('a run is rolled at the risk it was quoted, whatever has changed while it was out', () => {
    const { riskPct } = CARAVAN_ROUTES[key];
    for (const [out, home] of [[at(5, 5), at(0, 0)], [at(0, 0), at(5, 5)]]) {
      const quoted = effectiveCaravanRisk(riskPct, 0, hideoutPressure(out));
      for (const [roll, robbed] of [[quoted - 0.001, true], [quoted + 0.001, false]] as const) {
        const run = dispatched(out);
        expect(run.risk).toBe(quoted);
        useGameStore.setState({ caravans: { [key]: { ...run, departedAt: 0 } }, hideouts: home, allegiance: 100 });
        vi.spyOn(Math, 'random').mockReturnValue(roll);
        game().collectCaravan(CAMP, RUINS);
        expect(notes.some((n) => n.startsWith('Bandits robbed the caravan'))).toBe(robbed);
      }
    }
  });

  it("a run from a save before the risk went with it is rolled at today's", () => {
    const { risk: _, ...run } = dispatched(at(0, 0));
    useGameStore.setState({ caravans: { [key]: { ...run, departedAt: 0 } }, hideouts: at(5, 5) });
    vi.spyOn(Math, 'random').mockReturnValue(0.34);
    game().collectCaravan(CAMP, RUINS);
    expect(notes.some((n) => n.startsWith('Bandits robbed the caravan'))).toBe(true);
  });
});

describe('a hideout found', () => {
  const stand = (x: number, z: number) => { Object.assign(playerState, { x, z }); hideoutScoutDirector(game()); };

  it('by coming near it, at its destination', () => {
    const spot = hideoutSpot(HIDEOUT_AT[RIVER]);
    useGameStore.setState({ hideouts: at(2, 2), destination: RIVER });
    stand(spot.x - HIDEOUT_SIGHT - 1, spot.z);
    expect(game().hideouts[0].scouted).toBe(false);
    useGameStore.setState({ destination: KEEP }); // the same point of the world, at the other's
    stand(spot.x, spot.z);
    expect(game().hideouts.map((h) => h.scouted)).toEqual([false, false]);
    useGameStore.setState({ destination: RIVER });
    stand(spot.x - HIDEOUT_SIGHT + 1, spot.z);
    stand(spot.x, spot.z);
    expect(game().hideouts.map((h) => h.scouted)).toEqual([true, false]);
    expect(notes).toEqual(['You see fresh tracks. The Reed Wolves have their hideout here. It is on your travel map now.']);
  });

  it('not while there is no one there; and once found it stays found', () => {
    const spot = hideoutSpot(HIDEOUT_AT[KEEP]);
    useGameStore.setState({ hideouts: at(0, 0), destination: KEEP });
    stand(spot.x, spot.z);
    expect(game().hideouts[1].scouted).toBe(false);
    useGameStore.setState({ hideouts: at(0, 1) });
    stand(spot.x, spot.z);
    game().hideoutBeaten(KEEP);
    expect(game().hideouts[1]).toMatchObject({ strength: 0, scouted: true });
    expect(notes.at(-1)).toBe('The Broken Lances are beaten, for now.');
  });

  it('is hidden until then, as long as there is anybody there', () => {
    expect([RIVER, KEEP, CAMP, null].map((place) => isHidden(at(1, 0), place))).toEqual([true, false, false, false]);
    expect(isHidden(at(4, 4, { scouted: true }), RIVER)).toBe(false);
  });

  it('by a tamed falcon, one day in five or so, and by no wild one', () => {
    const days = [...Array(500).keys()].filter((d) => falconFinds(at(1, 0), d) === RIVER).length;
    expect(days).toBeGreaterThan(70);
    expect(days).toBeLessThan(130);
    expect(falconFinds(at(0, 0), 3)).toBeNull();
    const day = [...Array(100).keys()].find((d) => falconFinds(at(5, 5), d + 1) === RIVER)!;
    for (const falconTamed of [false, true]) {
      begin();
      worldEnv.dayCount = day;
      useGameStore.setState({ hideouts: at(5, 5), falconTamed });
      rollDay();
      expect(game().hideouts[0].scouted).toBe(falconTamed);
    }
    expect(notes).toEqual(['Your falcon found the hideout of the Reed Wolves at the River Landing. It is on your travel map now.']);
  });

  it("by an informant's word (G-19), and G-16a's fire leaves nothing there for its days", () => {
    worldEnv.dayCount = 30;
    useGameStore.setState({ hideouts: at(4, 4) });
    game().scoutHideout(KEEP, 'informant');
    expect(game().hideouts.map((h) => h.scouted)).toEqual([false, true]);
    expect(knownBand({ house: null, band: KEEP }, game().hideouts)).toBe('the Broken Lances');
    expect(knownBand({ house: null, band: RIVER }, game().hideouts)).toBeNull();
    game().burnHideout(KEEP, 6);
    expect(game().hideouts[1]).toMatchObject({ strength: 0, burntUntil: 36, scouted: true });
    for (let d = 0; d < 7; d++) rollDay();
    expect(game().hideouts[1].strength).toBe(0);
  });
});

describe('the travel map', () => {
  const render = () => renderToStaticMarkup(createElement(TravelPanel));
  const kinds = (dest: string, quests: string[] = [], hideouts: Hideout[] = []) =>
    poisForDestination(dest, quests, hideouts).map((p) => `${p.kind}:${p.id}`);

  it("has the places that had none: Cedric's camp, the crypt, the arena, and Richard's post at each ground", () => {
    expect([kinds('template-05'), kinds('dungeon'), kinds('arena')]).toEqual([[], [], []]);
    const known = ['knights_arms'];
    expect([kinds('template-05', known), kinds('dungeon', known), kinds('arena', known)]).toEqual([['place:cedric_camp'], ['place:sealed_crypt'], ['place:endless_arena']]);
    for (const [ground, script] of Object.entries(CAMPAIGN)) {
      const [p] = poisForDestination(ground, []);
      const { origin } = WORLD_DESTINATION_BY_ID[ground];
      expect([p.kind, p.title, p.x, p.z]).toEqual(['place', `where ${script.name} is played`, origin.x + script.cast.richard.x, origin.z + script.cast.richard.z]);
      // his face on its dot, as on his own at the Tourney Grounds once met — not an icon
      expect([p.portrait, p.icon]).toEqual([NPC_BY_ID.richard.portrait, undefined]);
    }
  });

  it('a journey straight to somebody ends before him, the two of them looking at each other', () => {
    const quests = QUESTS.map((q) => q.id);
    const campaign = Object.fromEntries(Object.entries(CAMPAIGN_BEATS).map(([ground, beats]) => [ground, beats.length]));
    const met = Object.keys(WORLD_DESTINATION_BY_ID).filter((id) => id !== 'dungeon' && id !== 'arena').flatMap((id) => poisForDestination(id, quests));
    expect(met.length).toBeGreaterThan(14); // the court, the settlers, Cedric, and Richard at his six grounds
    for (const who of met) {
      begin();
      useGameStore.setState({ completedQuests: quests, campaign });
      game().travelTo(who.world, who.id);
      const at = playerState.pendingTeleport!;
      expect(Math.hypot(at.x - who.x, at.z - who.z), who.name).toBeCloseTo(2.4);
      expect(Math.cos(at.yaw! - yawTo(at, who)), who.name).toBeCloseTo(1);
      expect(Math.cos(who.yaw - yawTo(who, at)), who.name).toBeCloseTo(1);
    }
  });

  it('a waypoint to one lands before it and marks it found; locked, unrevealed or sealed, it is refused as the pin is', () => {
    const land = () => playerState.pendingTeleport as { x: number; z: number } | null;
    game().travelTo('template-05', 'cedric_camp'); // not revealed: the pin's own landing, and nothing given away
    expect([game().destination, game().discoveredPois, land()!.z]).toEqual(['template-05', [], TEMPLATE_ARRIVAL_SPAWN['template-05'].z]);
    begin();
    useGameStore.setState({ completedQuests: ['knights_arms'] });
    game().travelTo('template-05', 'cedric_camp');
    expect([game().destination, game().discoveredPois, land()!.z]).toEqual(['template-05', ['cedric_camp'], CEDRIC_CAMP.z - 2.4]);

    begin();
    game().travelTo('challenge-2', 'challenge-2_richard');
    expect([game().destination, game().discoveredPois]).toEqual([null, []]);
    useGameStore.setState({ campaign: { 'challenge-1': CAMPAIGN_BEATS['challenge-1'].length } });
    game().travelTo('challenge-2', 'challenge-2_richard');
    expect([game().destination, game().discoveredPois]).toEqual(['challenge-2', ['challenge-2_richard']]);

    dungeonState.layout = null;
    for (const [id, poi] of [['dungeon', 'sealed_crypt'], ['arena', 'endless_arena']]) {
      begin();
      game().travelTo(id, poi);
      game().travelTo(id);
      expect(game().destination).toBeNull();
      useGameStore.setState({ completedQuests: ['knights_arms'] });
      game().travelTo(id, poi);
      expect(game().destination).toBe(id);
      expect(id === 'dungeon' ? !!dungeonState.layout : arenaState.active).toBe(true); // by its own door
    }
    begin();
  });

  it('shows no waypoint on a locked ground, nor to the crypt and the arena from away', () => {
    const dots = (markup: string, pin: string) => markup.slice(markup.indexOf(`title="${pin}"`)).split('class="tm-pin-main"')[0].match(/tm-poi-dot/g)?.length ?? 0;
    useGameStore.setState({ completedQuests: ['knights_arms'] });
    const home = render();
    expect(['Challenge Ground I', 'Challenge Ground II', 'Sealed Crypt', 'Endless Arena'].map((p) => dots(home, p))).toEqual([1, 0, 1, 1]);
    useGameStore.setState({ destination: 'template-01' });
    const away = render();
    expect(['Sealed Crypt', 'Endless Arena'].map((p) => dots(away, p))).toEqual([0, 0]);
    // nor on the locked ground's own card
    useGameStore.setState({ destination: 'challenge-3' });
    expect(render()).not.toContain('tm-poi-btn');
  });

  it("a save's residents found before are found still", () => {
    const save = { ...(JSON.parse(JSON.stringify(game().toSave())) as SaveGame), discoveredPois: ['wyeth', 'king'] };
    game().loadFromSave(save);
    expect(game().discoveredPois).toEqual(['wyeth', 'king']);
    useGameStore.setState({ destination: RIVER });
    expect(render()).toContain('Waypoint to Wyeth');
  });

  it('a hideout, once found, has its dot and its line — who, how strong, and what it does — and is no waypoint', () => {
    const shown = (strength: number, scouted: boolean) => {
      begin();
      useGameStore.setState({ destination: RIVER, hideouts: at(strength, 0, { scouted }) });
      return render();
    };
    expect(shown(3, false)).not.toMatch(/Reed Wolves|tm-detail-hideout|tm-poi-dot found hideout/);
    const strong = shown(3, true);
    expect(strong).toContain('The Reed Wolves, outlaws: a strong band');
    expect(strong).toContain('tm-poi-dot found hideout');
    expect(strong).toContain(strengthWords(3).effect);
    expect(strong).not.toMatch(/ a ram/);
    expect(shown(4, true)).toContain('they bring a ram');
    expect(shown(0, true)).toContain('beaten');
    // travelTo takes it for no place to go: the pin's own landing
    begin();
    useGameStore.setState({ hideouts: at(3, 0, { scouted: true }) });
    game().travelTo(RIVER, 'reed_wolves');
    expect([game().discoveredPois, notes.at(-1)]).toEqual([[], 'You travel to the River Landing.']);
  });
});

describe('the sites', () => {
  /** what the data's own check says with `o` in place of the first site's own */
  const wrong = (o: Partial<(typeof HIDEOUTS)[0]>) => {
    const was = { ...HIDEOUTS[0] };
    Object.assign(HIDEOUTS[0], o);
    try { return validateGameData().join('\n'); } finally { Object.assign(HIDEOUTS[0], was); }
  };

  it('are sound, two of them, for two bands', () => {
    expect(validateGameData()).toEqual([]);
    expect(new Set(HIDEOUTS.map((h) => h.band)).size).toBe(2);
    expect(HIDEOUTS.map((h) => Object.values(hideoutSpot(h)).map(Math.round))).toEqual([[1595, 1025], [2444, 1072]]);
  });

  it("may not lie in Cedric's world, where a settlement can be, at a challenge ground, at each other's, or on top of anyone", () => {
    expect(wrong({ destination: 'template-05' })).toContain("Cedric's world");
    for (const d of [CAMP, 'template-07', RUINS]) expect(wrong({ destination: d })).toContain('where a settlement can be founded');
    for (const d of ['challenge-1', 'template-09', 'dungeon', 'nowhere']) expect(wrong({ destination: d })).toContain("not one of the eight roads' destinations");
    expect(wrong({ destination: KEEP })).toContain('shares its destination');
    const onTop = wrong({ x: 900, z: -300 }); // between the road at the River Landing and the river
    for (const who of ['the arrival', 'Wyeth', "the hall of Anglers' Circle"]) expect(onTop).toContain(`lies on top of ${who}`);
  });
});
