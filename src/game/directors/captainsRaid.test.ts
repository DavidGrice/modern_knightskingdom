import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listen } from '@/testing/voices';
import { audio } from '@/lib/audio';
import { ATTACK_DMG, combatState, damagePlayer, foeCalled, foeName, resolveEnemyKill, useEnemyStore, type KillCause } from '@/game/combat';
import { freshHideouts, hideoutOf } from '@/game/hideouts';
import { worldEnv } from '@/game/env';
import { defenderMaxHp, registerDefender } from '@/game/defenders';
import { difficultyState } from '@/game/difficulty';
import { balanceDefender } from '@/game/garrisonBalance';
import { captainOf } from '@/game/captains';
import { asCaptain } from '@/game/combat/captain';
import { isBeaten } from '@/game/combat/knockdown';
import { bind } from '@/game/prisoners/bind';
import { batterKeep } from '@/game/enemyAi/blows';
import { fleesAt, speedOf } from '@/game/enemyAi/movement';
import { ladderPull } from '@/game/enemyAi/climb';
import { gotAway } from '@/game/plunder';
import { NO_GIFTS } from '@/game/mosaic/gifts';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import { raiderLadderState } from '@/game/raiderLadder';
import { useSubtitle } from '@/game/subtitles';
import { WORLD_HALF } from '@/game/data/world';
import { foe } from '@/testing/foe';
import type { BandCaptain, CharacterConfig, Hideout, PlacedBuilding } from '@/game/types';
import { raidDirector } from './raidDirector';
import { raidActive, raidCooldown, raidForce, raidLost, raidPlan } from './state';

// The captain of an outlaw band in the raid they lead, from the horn to its end, whichever way it ends (the rules they
// rise and fall by: game/captains.test.ts).

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const RIVER = 'template-03';
const game = () => useGameStore.getState();
const raiders = () => useEnemyStore.getState().enemies.filter((e) => e.raid);
const captain = () => raiders().find((e) => e.kind === 'captain')!;
const band = () => hideoutOf(game().hideouts, RIVER)!;
let notes: string[] = [];

const tick = () => raidDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, raidCooldown, raidActive, raidLost);
/** the river's band alone, at a strength, led by the first of its captains unless it says by whom */
const bandOf = (strength: number, o: Partial<Hideout> = {}): Hideout[] => freshHideouts(0).map((h) => (
  h.destination === RIVER ? { ...h, strength, lastGrowthDay: 1e6, ...o } : { ...h, strength: 0, lastGrowthDay: 1e6 }));
/** a raid of theirs on the established homestead, from the horn to where they come up the road */
function raid(hideouts = bandOf(3), o: object = {}): void {
  const walls: PlacedBuilding[] = [0, 1, 2, 3].map((i) => ({ id: 'w' + i, type: 'wall', x: 30 + i * 4, z: 30, rot: 0, built: 1 }));
  useGameStore.setState({ buildings: walls, unlocks: [...game().unlocks, 'mining'], hideouts, ...o } as never);
  raidCooldown.current = 0;
  raidForce.current = true;
  do tick(); while (raidPlan.incoming > 0);
}
/** every raider gone: driven off, or as many as have not fallen */
const over = () => { useEnemyStore.getState().clear(); tick(); };
const fells = (cause: KillCause = { by: 'melee' }) => {
  const c = captain();
  resolveEnemyKill(c, cause);
  useEnemyStore.getState().remove(c.id);
};

beforeEach(() => {
  vi.spyOn(Math, 'random').mockImplementation(() => 0.999); // no ram, no ladder, no Armory drop
  listen();
  for (const heard of ['play', 'playOnDemand', 'playAt'] as const) vi.spyOn(audio, heard).mockImplementation((() => null) as never);
  game().newGame(HERO);
  notes = [];
  useGameStore.setState({ notify: (text: string) => { notes.push(text); } } as never);
  useSubtitle.setState({ line: null });
  Object.assign(worldEnv, { dayCount: 20, time: 0.71 });
  Object.assign(playerState, { x: 0, y: 0, z: 0 });
  Object.assign(difficultyState, { tier: 0, difficultyMult: 1 });
  combatState.iframeUntil = 0;
});
afterEach(() => { vi.restoreAllMocks(); });

describe('a raid of a band', () => {
  it('has its captain at the head of it, under a name, with a face and arms of their own, and one of its kind only', () => {
    raid();
    expect(raiders().map((e) => e.kind)).toEqual(['captain', 'bandit', 'bandit']);
    expect(captain()).toMatchObject({ leads: RIVER, hp: 14, maxHp: 14, who: { name: 'Captain Ulf Longtooth', arms: { weapon: 'axe', shield: false } } });
    expect([foeName(captain()), foeCalled(captain())]).toEqual(['Captain Ulf Longtooth', 'Captain Ulf Longtooth']);
    expect(captain().thief).toBeFalsy();
    expect(raidPlan.captain).toEqual({ n: 0 });
    expect(notes.at(-1)).toBe('Captain Ulf Longtooth leads a band of outlaws against your homestead!');
    expect([captain().mountAsset, captain().who!.crest]).toEqual([undefined, undefined]);
  });

  it('is led on horseback, and under the lion of the player\'s own shield, by a captain who has beaten him', () => {
    raid();
    damagePlayer(999);
    tick();
    expect(band().captain).toMatchObject({ rank: 2, deed: 'felled', tookShield: true });
    combatState.iframeUntil = 0;
    raid(game().hideouts.map((h) => ({ ...h, strength: h.destination === RIVER ? 3 : 0 })));
    expect(captain()).toMatchObject({ mountAsset: 'l7339212', who: { name: 'High Captain Ulf Longtooth', crest: 'lion', arms: { weapon: 'axe', shield: true } } });
    expect(speedOf(captain())).toBeGreaterThan(1.8 * speedOf(raiders()[1]));
    expect(notes.at(-1)).toMatch(/^High Captain Ulf Longtooth is back on horseback, under the lion of your own shield, and leads /);
  });

  it('comes with more men, and a captain who takes and deals more, the higher they have risen', () => {
    raid(bandOf(3, { captain: { n: 0, rank: 5, deed: 'won', day: 12 } }));
    expect(raiders()).toHaveLength(5); // two more than the first time
    expect(captain().maxHp).toBe(Math.round(14 * 1.8));
    expect(ATTACK_DMG.captain * captain().scale).toBeCloseTo(2 * 1.32, 9);
    expect(raiders().slice(1).map((e) => e.maxHp)).toEqual([8, 8, 8, 8]);
    expect(notes.at(-1)).toBe('Warlord Ulf Longtooth is back, and leads a band of outlaws against your homestead!');
  });

  it('says something to the player who is at home, and nothing to one who is away', () => {
    raid();
    expect(useSubtitle.getState().line).toEqual({ speaker: 'Captain Ulf Longtooth', text: expect.stringMatching(/\w\.$/) });
    over();
    useSubtitle.setState({ line: null });
    raid(bandOf(3), { destination: 'template-08' });
    expect([captain().kind, useSubtitle.getState().line]).toEqual(['captain', null]);
  });

  it('is none of Gilbert\'s, whose own raid has no captain in it', () => {
    raid(bandOf(0));
    expect([raiders()[0].kind, raidPlan.captain]).toEqual(['gilbert', null]);
    over();
    expect(band().captain).toBeUndefined();
  });
});

describe('a captain who has just broken out of the player\'s jail', () => {
  it('runs for the road, and is not at the head of the raid that comes meanwhile: his men come under Gilbert', () => {
    useGameStore.setState({ hideouts: bandOf(3) });
    const { spawn } = useEnemyStore.getState();
    spawn('captain', 0, 40, true, undefined, false, false, 1, false, null);
    const out = asCaptain(useEnemyStore.getState().enemies[0], captainOf(band())!, RIVER);
    Object.assign(out, { escaped: { id: 1 } }).mob.fleeing = true;
    raid();
    expect([raiders().map((e) => e.kind), raidPlan.captain]).toEqual([['captain', 'gilbert', 'bandit', 'bandit'], null]);
    // (and the raid is over with its own men, wherever he is by then)
    for (const e of raiders()) if (e !== out) useEnemyStore.getState().remove(e.id);
    tick();
    expect([raidActive.current, useEnemyStore.getState().enemies]).toEqual([false, [out]]);
    useEnemyStore.getState().clear();
    raid(bandOf(3));
    expect(captain().leads).toBe(RIVER);
  });
});

describe('the captain falls', () => {
  it('to the player: another leads the band from now on, and it is a man weaker for the captain and one for the raid', () => {
    raid(bandOf(4, { scouted: true }));
    fells();
    expect(band()).toMatchObject({ strength: 3, captain: { n: 1, rank: 1 }, fallen: [{ n: 0, rank: 1, day: 20 }] });
    expect(notes.at(-1)).toBe('The Reed Wolves have lost their captain. They are weaker now, and somebody else will lead them. A Halberd was left behind, and is in your Armory now.');
    over();
    expect(band()).toMatchObject({ strength: 2, captain: { n: 1, rank: 1 } });
    expect(band().captain).not.toHaveProperty('deed');
    expect(notes.filter((n) => /will be back/.test(n))).toEqual([]);
    raid(game().hideouts);
    expect(foeName(captain())).toBe('Captain Edith Adder');
  });

  it('to one of the player\'s defenders just as well', () => {
    raid();
    fells({ by: 'defender', villager: { id: 'v1', name: 'Ada' } });
    expect(band().captain).toEqual({ n: 1, rank: 1 });
  });

  it('and those who are left win all the same: the next captain has done nothing for it', () => {
    raid();
    fells();
    damagePlayer(999);
    tick();
    expect(band().captain).toEqual({ n: 1, rank: 1 });
  });

  it('with the last man the band had: it says that they are beaten', () => {
    raid(bandOf(1));
    fells();
    expect(band().strength).toBe(0);
    expect(notes.at(-1)).toBe('The outlaws have lost their captain. They are beaten, for now. A Halberd was left behind, and is in your Armory now.');
  });
});

describe('the captain is still on their feet as the raid ends', () => {
  const becomes = (): BandCaptain | undefined => { tick(); return band().captain; };

  it('having got away: a rank higher, and the player reads what they are called now', () => {
    raid();
    over();
    expect(band()).toMatchObject({ strength: 2, captain: { n: 0, rank: 2, deed: 'escaped', day: 20 } });
    expect(notes.at(-1)).toBe('Captain Ulf Longtooth got away. They call him High Captain now, and he will be back.');
    expect(raidPlan.captain).toBeNull();
    tick();
    expect(band().captain!.rank).toBe(2); // once
  });

  it('with the player\'s goods gone with a thief of theirs', () => {
    raid();
    gotAway(game(), { wood: 5 });
    useEnemyStore.getState().clear();
    expect(becomes()).toMatchObject({ rank: 2, deed: 'robbed' });
  });

  it('with the player struck down at home: remembered as that, whether the raid was lost by it or a garrison held', () => {
    raid();
    damagePlayer(999);
    expect(raidLost.current).toBe(true);
    expect(becomes()).toMatchObject({ rank: 2, deed: 'felled' });
    // once more, with four good defenders
    raid(bandOf(3));
    const guards = [0, 1, 2, 3].map((i) => ({ ...balanceDefender('base', 3), id: 'd' + i, name: 'Guard ' + i }));
    useGameStore.setState({ villagers: guards });
    guards.forEach((v, i) => { const ds = registerDefender(v.id, i * 2, 0, 20); ds.maxHp = ds.hp = defenderMaxHp(v); });
    combatState.iframeUntil = 0;
    damagePlayer(999);
    expect(raidLost.current).toBe(false);
    expect(becomes()).toMatchObject({ rank: 2, deed: 'felled' });
  });

  it('with the raid won while the player fell somewhere else: they have won, but did not strike the player down', () => {
    raid(bandOf(3), { destination: 'template-08' });
    damagePlayer(999);
    expect(becomes()).toMatchObject({ rank: 2, deed: 'won' });
  });

  it('but only as one who got away, if they ran before the player fell: that was the work of others', () => {
    raid();
    captain().mob.fleeing = true;
    damagePlayer(999);
    expect(raidLost.current).toBe(true); // two bandits fought on, and nobody defended the homestead
    expect(becomes()).toMatchObject({ rank: 2, deed: 'escaped' });
    raid(bandOf(3));
    useEnemyStore.getState().remove(captain().id);
    combatState.iframeUntil = 0;
    damagePlayer(999);
    expect(becomes()).toMatchObject({ rank: 2, deed: 'escaped' });
  });

  it('and the report of a raid the player fell out of says what became of them', () => {
    const report = (before: () => void) => {
      raid();
      before();
      combatState.iframeUntil = 0;
      damagePlayer(999);
      const said = game().raidReport!.captain;
      tick();
      return said;
    };
    expect(report(() => {})).toBe('Captain Ulf Longtooth struck you down');
    expect(report(fells)).toBe('Captain Ulf Longtooth has fallen');
    expect(report(() => { captain().mob.fleeing = true; gotAway(game(), { wood: 5 }); })).toBe('Captain Ulf Longtooth got away with your goods');
  });

  it('with a beaten raid behind them: who only has a running captain left to deal with may leave, or fall, and has won', () => {
    const chase = (o: object = {}) => {
      raid(bandOf(3));
      for (const e of raiders()) if (e.kind !== 'captain') useEnemyStore.getState().remove(e.id);
      Object.assign(captain().mob, { approaching: false, fleeing: true });
      notes = [];
      useGameStore.setState(o);
    };
    chase({ destination: 'template-08' });
    tick();
    expect([raidActive.current, raiders().length, notes]).toEqual([true, 1, []]); // nobody lost anything: they run on
    over();
    expect(notes[0]).toMatch(/^The raid is beaten back!/);
    expect(band()).toMatchObject({ strength: 2, captain: { rank: 2, deed: 'escaped' } });
    chase({ destination: null });
    damagePlayer(999);
    expect(game().raidReport).toMatchObject({ outcome: 'held', razed: [], ruined: [] });
    expect(becomes()).toMatchObject({ rank: 2, deed: 'escaped' });
  });

  it('is settled in the save, which is told there is something to keep', () => {
    raid();
    useGameStore.setState({ dirty: false });
    game().captainReturns(RIVER, 0, 'escaped');
    expect(game().dirty).toBe(true);
    const was = game().hideouts;
    game().captainReturns(RIVER, 7, 'won'); // somebody who does not lead them any more
    game().captainReturns('template-01', 0, 'won'); // nor is there a band there
    expect(game().hideouts).toBe(was);
  });
});

describe('a raid with a prisoner taken in it', () => {
  /** the player's last blow at him, with a jail for him, and the rope */
  const bound = () => {
    useGameStore.setState({ buildings: [...game().buildings, { id: 'cell', type: 'oc6094-2', x: 60, z: 60, rot: 0, built: 1 }] });
    Object.assign(captain().mob, { x: 0, z: 2 });
    fellsOnly(captain());
    bind();
  };
  const fellsOnly = (e: ReturnType<typeof captain>) => { e.hp = 0; resolveEnemyKill(e, { by: 'melee' }); };

  it('has him run off with the player struck down, and the report says so', () => {
    raid();
    bound();
    expect(game().prisoners).toMatchObject([{ name: 'Captain Ulf Longtooth' }]);
    damagePlayer(999);
    expect([game().prisoners, game().raidReport!.captain]).toEqual([[], 'Captain Ulf Longtooth got away']);
    expect(band().fallen ?? []).toEqual([]);
  });

  it('is not lost behind the back of a player who goes on a journey with the last of them beaten', () => {
    raid(bandOf(3));
    useGameStore.setState({ buildings: [...game().buildings, { id: 'cell', type: 'oc6094-2', x: 60, z: 60, rot: 0, built: 1 }] });
    for (const e of raiders()) if (e.kind !== 'captain') useEnemyStore.getState().remove(e.id);
    captain().mob.approaching = false;
    fellsOnly(captain());
    expect(isBeaten(captain())).toBe(true);
    notes = [];
    useGameStore.setState({ destination: 'template-08' });
    tick();
    expect([raidActive.current, raiders().length, notes]).toEqual([true, 1, []]);
  });
});

describe('the captain, badly hurt', () => {
  const hurt = (o: Parameters<typeof foe>[2] = {}, m: Parameters<typeof foe>[3] = {}) => (
    foe(5, 5, { kind: 'captain', raid: true, leads: RIVER, hp: 14, maxHp: 25, who: { name: 'Chieftain Ulf Longtooth', look: HERO, arms: { weapon: 'axe', shield: false } }, ...o }, m));

  it('runs for the road at a quarter of their health, and the player is told not to let them', () => {
    const c = hurt({ hp: 7 });
    c.frames(2);
    expect(c.mob.fleeing).toBeFalsy();
    c.data.hp = 6;
    c.frames(2);
    expect(c.mob.fleeing).toBe(true);
    expect(notes.at(-1)).toBe('Chieftain Ulf Longtooth is badly hurt and runs for the road. Do not let that one get away!');
  });

  it('is gone only at the end of the road, not at 44 m from the player as another is: whoever goes after them can catch up', () => {
    const c = hurt({ hp: 5 }, { fleeing: true });
    const farthest = { z: 0 };
    const seconds = c.until(100, () => { farthest.z = Math.max(farthest.z, c.mob.z); return false; });
    expect(farthest.z).toBeGreaterThan(WORLD_HALF - 4.2);
    expect(seconds).toBeGreaterThan(50);
    expect(seconds).toBeLessThan(90);
  });

  it('...and so it is with somebody out of the player\'s jail, of whatever kind', () => {
    const c = hurt({ hp: 5, leads: undefined, escaped: {} as never }, { fleeing: true });
    let far = 0;
    c.until(60, () => { far = Math.max(far, c.mob.z); return false; });
    expect(far).toBeGreaterThan(WORLD_HALF - 30);
  });

  it('runs sooner if a coward, and a coward or a rider runs faster: than the player walks, but not than he runs', () => {
    const coward = hurt({ hp: 12, way: 'coward' }), rider = hurt({ mountAsset: 'l7339212' });
    coward.frames(2);
    expect(coward.mob.fleeing).toBe(true);
    expect([hurt(), coward, rider].map((c) => fleesAt(c.data))).toEqual([3, 5, 6]);
    const { x, z } = coward.mob;
    coward.frames(32); // a second
    expect(Math.hypot(coward.mob.x - x, coward.mob.z - z)).toBeCloseTo(5, 0);
  });

  it('but who cannot get there is gone after a minute and a half: a raid does not wait for ever', () => {
    const c = hurt({ hp: 5 }, { fleeing: true, ranFor: 89 });
    expect(c.until(5, () => false)).toBeCloseTo(1, 0);
  });

  it('knocks down a wall under a name of their own', () => {
    const told = vi.fn();
    batterKeep(hurt().data, { damageBuilding: told, gifts: NO_GIFTS } as never, { buildingId: 'w0' } as never);
    expect(told).toHaveBeenCalledWith('w0', 12, 'was knocked down by Chieftain Ulf Longtooth', true);
  });

  it('leaves the siege ladder to those who follow', () => {
    const was = { ...raiderLadderState };
    Object.assign(raiderLadderState, { active: true, planted: true, wrecked: false, climbers: [], baseX: 5, baseZ: 6, baseYaw: 0 });
    expect([hurt().data, foe(5, 5, { raid: true }).data].map((e) => ladderPull(e, true).eligible)).toEqual([false, true]);
    Object.assign(raiderLadderState, was);
  });
});
