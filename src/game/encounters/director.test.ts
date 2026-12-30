// An hour on the road: somebody is always about, something happens every now and then, and nobody comes out of thin air.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { combatState, damagePlayer, useEnemyStore } from '@/game/combat';
import { jousting } from '@/testing/joust';
import { fellThemAll, goTo, onTheWay, roadGoesOn, talk } from '@/testing/road';
import { game } from '@/testing/session';
import { mulberry32 } from '@/lib/rng';
import { raidActive } from '../directors/state';
import { playerState } from '../playerState';
import { raidHaul, resetRaidHaul } from '../plunder';
import { useGameStore } from '../store/gameStore';
import { runSessionResetHooks } from '../store/sessionHooks';
import { useLists } from '../tilt/now';
import { DECK } from './deck';
import { begin, inTheOpen, stepRoads } from './director';
import { useRoad } from './folk';
import type { Berth, Folk } from './types';
import { away, unseen } from './spots';
import { alongWay, lengthOf, waysIn } from './ways';

const road = () => useRoad.getState();
const foes = () => useEnemyStore.getState().enemies.filter((e) => e.mob.state !== 'dying');
const met = () => Object.values(game().road.met).reduce((sum, m) => sum + m.times, 0);
const MEETINGS = new Set(DECK.map((m) => m.id));

let at: Berth;
beforeEach(() => {
  runSessionResetHooks();
  const rnd = mulberry32(5);
  vi.spyOn(Math, 'random').mockImplementation(rnd);
  at = onTheWay({ gold: 100, bread: 3 });
});
afterEach(() => { vi.restoreAllMocks(); useLists.setState({ joust: null, isDressed: false }); });

/** a meeting begins here and now, and the player goes up to whoever speaks first, until they speak, or strike */
function upTo(id: string): Folk {
  roadGoesOn(0.1);
  expect(begin(DECK.find((m) => m.id === id)!)).toBe(true);
  const [f] = road().folk;
  goTo({ x: f.x + 3, z: f.z }, f);
  for (let i = 0; i < 60 && !talk() && !foes().length; i++) roadGoesOn(0.5);
  return f;
}
const gold = () => game().inventory.gold ?? 0;
/** the player strikes at somebody before them */
const strikes = (f: Folk) => { goTo(playerState, f); combatState.attackAt += 1000; roadGoesOn(0.5); };

/** the player walks up and down the longest way for so many seconds, talks to nobody longer than they must, and wins every fight */
function walks(seconds: number, each: () => void = () => {}): void {
  const way = [...waysIn(null)].sort((a, b) => lengthOf(b) - lengthOf(a))[0], long = lengthOf(way), DT = 0.05;
  for (let t = 0, s = 90; t < seconds; t += DT) {
    s = (s + 4 * DT) % (2 * long);
    const spot = alongWay(way, s < long ? s : 2 * long - s)!, sign = s < long ? 1 : -1;
    goTo(spot, { x: spot.x + sign * spot.along.x, z: spot.z + sign * spot.along.z });
    playerState.speed = 4;
    stepRoads(DT);
    each();
    talk()?.leave();
    if (foes().length) fellThemAll();
  }
}

describe('on the road', () => {
  it('nothing happens while the player jousts, and something does after that', () => {
    jousting();
    walks(900, () => { expect(game().panel).toBe('none'); });
    expect(met()).toBe(0);
    // ...nor where the lists are dressed for a feast day
    useLists.setState({ joust: null, isDressed: true });
    walks(600);
    expect(met()).toBe(0);
    useLists.setState({ isDressed: false });
    walks(600);
    expect(met()).toBeGreaterThan(0);
  });

  it('there is somebody about before long, who is going somewhere and says good day', () => {
    roadGoesOn(60);
    expect(road().folk.length).toBeGreaterThan(0);
    const [f] = road().folk, from = { x: f.x, z: f.z };
    expect(f.offers!.label).toContain(f.name);
    roadGoesOn(10);
    expect(Math.hypot(f.x - from.x, f.z - from.z)).toBeGreaterThan(5);
    f.offers!.take();
    expect([game().panel, talk()!.choices.length <= 3]).toEqual(['meeting', true]);
    const { x, z } = f;
    roadGoesOn(5);
    expect([f.x, f.z]).toEqual([x, z]); // (and stands still while one talks to them)
    talk()!.leave();
    roadGoesOn(5);
    expect([f.x, f.z]).not.toEqual([x, z]);
  });

  it('something happens every few minutes, never two things at once, and nobody turns up before one’s eyes', () => {
    const known = new Set<Folk>(), popped: string[] = [], times: number[] = [];
    let t = 0, seen = 0, most = 0;
    walks(3000, () => {
      t += 0.05;
      const { folk } = road();
      for (const f of folk) {
        if (known.has(f)) continue;
        known.add(f);
        if (away(f) < 20 || (away(f) < 30 && !unseen(null, f))) popped.push(`${f.name}, ${f.what}, at ${Math.round(away(f))} m`);
      }
      for (const f of known) if (!folk.includes(f)) known.delete(f);
      most = Math.max(most, folk.length);
      if (met() > seen) { seen = met(); times.push(Math.round(t)); }
    });
    expect(popped).toEqual([]);
    expect(times[0]).toBeGreaterThan(90);
    expect(times.length).toBeGreaterThan(4);
    expect(times.length).toBeLessThan(20);
    expect(most).toBeLessThan(9);
    expect(Object.keys(game().road.met).every((id) => MEETINGS.has(id))).toBe(true);
  }, 30000);

  it('nothing happens at home, indoors or while something larger is going on', () => {
    expect(inTheOpen({ interior: null }, null)).toBe(true);
    expect(inTheOpen({ interior: 'b1' }, null)).toBe(false);
    expect(inTheOpen({ interior: null }, 'dungeon')).toBe(false);
    // up in a castle of another world, where nobody can come to them, and down before it again
    playerState.y = playerState.groundY + 2.7;
    expect(inTheOpen({ interior: null }, 'template-01')).toBe(false);
    playerState.y = playerState.groundY;
    expect(inTheOpen({ interior: null }, 'template-01')).toBe(true);
    goTo({ x: 0, z: 10 });
    expect(inTheOpen({ interior: null }, null)).toBe(false);
    goTo(at);
    raidActive.current = true;
    roadGoesOn(400);
    raidActive.current = false;
    expect([road().folk.length, met()]).toEqual([0, 0]);
  });

  it('whoever was met there is gone once one is in another world, and in another game', () => {
    expect(begin(DECK.find((m) => m.id === 'strongbox')!)).toBe(true);
    expect([road().folk.length, road().things.length]).toEqual([1, 1]);
    roadGoesOn(0.1);
    useGameStore.setState({ destination: 'dungeon' });
    roadGoesOn(0.1);
    expect([road().folk, road().things]).toEqual([[], []]);
    useGameStore.setState({ destination: null });
    roadGoesOn(0.1);
    begin(DECK.find((m) => m.id === 'peddler')!);
    expect(road().folk.length).toBe(1);
    runSessionResetHooks();
    expect([road().folk, road().things]).toEqual([[], []]);
  });

  it('gives way to a raid: nobody comes up to the player any more, but whoever fights goes on', () => {
    const peddler = upTo('peddler');
    expect(peddler.offers).toBeDefined();
    raidActive.current = true;
    roadGoesOn(0.5);
    expect(peddler.offers).toBeUndefined();
    raidActive.current = false;
    runSessionResetHooks();
    goTo(at);
    upTo('highwayman');
    talk()!.choices.at(-1)!.act();
    raidActive.current = true;
    roadGoesOn(1);
    raidActive.current = false;
    expect(foes().length).toBeGreaterThan(0);
  });

  it('a meeting nobody answers is over some minutes later, and another comes', () => {
    roadGoesOn(0.1);
    begin(DECK.find((m) => m.id === 'strongbox')!);
    goTo({ x: at.x - at.along.x * 60, z: at.z - at.along.z * 60 }, { x: at.x - at.along.x * 90, z: at.z - at.along.z * 90 });
    const before = met();
    walks(1500);
    expect(met()).toBeGreaterThan(before + 1);
  }, 30000);

  it('nor does the next come sooner for a change of worlds', () => {
    upTo('peddler');
    talk()?.leave();
    useGameStore.setState({ destination: 'dungeon' });
    roadGoesOn(0.1);
    useGameStore.setState({ destination: null });
    const before = met();
    walks(120);
    expect(met()).toBe(before);
  });

  it('what a robber walks off with is in a save made meanwhile, and once in the ledger when they are out of sight', () => {
    upTo('highwayman');
    talk()!.choices[0].act();
    expect([gold(), game().plunder.gold ?? 0, game().toSave().plunder!.gold]).toEqual([80, 0, 20]);
    goTo({ x: 0, z: 0 });
    roadGoesOn(120);
    expect([game().plunder.gold, game().toSave().plunder!.gold]).toEqual([20, 20]);
  });

  it('...also in one made indoors, while a thief gets away outside', () => {
    upTo('cutpurse');
    const took = foes()[0].carried!.gold!;
    useGameStore.setState({ interior: 'keep' });
    useEnemyStore.getState().remove(foes()[0].id);
    roadGoesOn(5);
    expect([gold(), game().toSave().plunder!.gold]).toEqual([100 - took, took]);
    useGameStore.setState({ interior: null });
    roadGoesOn(1);
    expect([game().plunder.gold, game().toSave().plunder!.gold]).toEqual([took, took]);
  });

  it('a robber who was felled just before the player takes nothing any more', () => {
    upTo('highwayman');
    talk()!.choices.at(-1)!.act();
    fellThemAll();
    const left = gold();
    combatState.hp = 1;
    damagePlayer(500);
    expect([gold(), game().plunder.gold ?? 0]).toEqual([left, 0]);
  });

  it('nothing a robber has on him is counted twice when something else fells the player', () => {
    resetRaidHaul();
    const boss = upTo('highwayman');
    talk()!.choices[0].act();
    strikes(boss);
    expect(foes()[0].carried).toEqual({ gold: 20 });
    combatState.hp = 1;
    damagePlayer(500);
    // (what was paid, and as much again for having struck)
    expect([gold(), game().plunder.gold, foes()]).toEqual([60, 40, []]);
    expect(raidHaul.lost).toEqual({}); // (none of it was a raid's)
    expect(game().notifications.map((n) => n.text).join()).toContain('got away with 20 gold');
  });

  it('a knock-out in a fight there leaves nobody behind, and the purse lighter by what was asked', () => {
    upTo('highwayman');
    talk()!.choices.at(-1)!.act();
    expect(foes().length).toBeGreaterThan(0);
    combatState.hp = 1;
    damagePlayer(500);
    expect([foes(), road().folk, road().things]).toEqual([[], [], []]);
    expect(game().inventory.gold).toBe(80);
    expect(game().plunder.gold).toBe(20);
  });
});
