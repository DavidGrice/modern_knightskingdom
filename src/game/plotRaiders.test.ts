import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { stepEnemy } from './enemyAi/step';
import { speedOf } from './enemyAi/movement';
import { plotSpot, sendPlotRaider } from './plotRaiders';
import { tickWaveDefense } from './waveDefense';
import { getNavGrid } from './navgrid';
import { playerState } from './playerState';
import { mountGround, unmountGround, visitedValley } from './ground';
import { useGameStore } from './store/gameStore';
import { TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID, placeAt } from './data/worlds';
import { CLAIM_RADIUS } from './data/buildables';
import { mulberry32 } from '@/lib/rng';
import { plate } from '@/testing/ground';
import type { PlacedBuilding } from './types';

// F-19 · the raiders of Defend the Plot and of a settlement's raid come to the claimed flag: where one comes up, and how
// he makes for the flag (stepEnemy at a destination), keeps to it and drains it, and fights the player he meets there.

const TRIAL = 'challenge-3'; // a challenge ground: the circle about its origin
const RUINS = 'template-08'; // The Old Ruins: its valley, here 60 m of level ground round where one arrives, the flag near its south edge
const FLAGS: Record<string, { x: number; z: number }> = {
  [TRIAL]: { x: WORLD_DESTINATION_BY_ID[TRIAL].origin.x, z: WORLD_DESTINATION_BY_ID[TRIAL].origin.z },
  [RUINS]: placeAt(RUINS, 'plot'),
};
const FAR = { x: 0, z: 0, y: 0 };

const there = (g: string, buildings: PlacedBuilding[] = []) => {
  const { x, z } = g === RUINS ? TEMPLATE_ARRIVAL_SPAWN[RUINS] : FLAGS[g];
  mountGround(g, g === RUINS ? plate(x, 0, z, 30) : null);
  useGameStore.setState({ destination: g, buildings, buildMode: false, paused: false });
  const grid = getNavGrid(g);
  grid.recentre(FLAGS[g].x, FLAGS[g].z);
  grid.rebuild();
  return FLAGS[g];
};

beforeEach(() => {
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(781)); // the same places and headings every run
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  useEnemyStore.setState({ enemies: [] });
  Object.assign(playerState, FAR);
});
const wasPlayer = { ...playerState };
afterEach(() => {
  vi.restoreAllMocks();
  unmountGround();
  Object.assign(playerState, wasPlayer);
  useEnemyStore.setState({ enemies: [] });
  useGameStore.setState({ destination: null, buildings: [] });
});

const wall = (id: string, x: number, z: number, rot = 0): PlacedBuilding => ({ id, type: 'stonewall', x, z, y: 0, rot, built: 1, world: TRIAL } as PlacedBuilding);
/** a square of Castle Walls shut round the flag, so many of them on each side */
const shutIn = (many: number) => {
  const flag = FLAGS[TRIAL], out = many * 4 - 2;
  return Array.from({ length: many }, (_, i) => i * 8 - (many - 1) * 4).flatMap((d, i) => [
    wall(`n${i}`, flag.x + d, flag.z - out), wall(`s${i}`, flag.x + d, flag.z + out),
    wall(`w${i}`, flag.x - out, flag.z + d, 1), wall(`e${i}`, flag.x + out, flag.z + d, 1),
  ]);
};
const off = (p: { x: number; z: number }, f: { x: number; z: number }) => Math.hypot(p.x - f.x, p.z - f.z);

describe('where a raider comes up', () => {
  it('on a ring 20 to 30 m about the claimed flag, on ground the player can walk: a Trial\'s circle, a settlement\'s valley', () => {
    for (const g of [TRIAL, RUINS]) {
      const flag = there(g), dest = WORLD_DESTINATION_BY_ID[g], valley = visitedValley(g);
      expect(!!valley).toBe(g === RUINS);
      for (let i = 0; i < 200; i++) {
        const p = plotSpot(g, flag)!;
        expect(off(p, flag)).toBeGreaterThanOrEqual(valley ? 10 : 20); // (nearer, where the valley leaves no such place)
        expect(off(p, flag)).toBeLessThanOrEqual(30);
        const inClaim = Math.max(Math.abs(p.x - flag.x), Math.abs(p.z - flag.z)) <= CLAIM_RADIUS;
        expect(valley ? valley.holds(p.x, p.z) || inClaim : off(p, dest.origin) <= dest.radius).toBe(true);
      }
    }
  });

  it('never off the edge of the ground for a flag at it, nor within 12 m of the player', () => {
    there(TRIAL);
    const dest = WORLD_DESTINATION_BY_ID[TRIAL];
    const edge = { x: dest.origin.x + dest.radius - 1, z: dest.origin.z };
    for (let i = 0; i < 100; i++) expect(off(plotSpot(TRIAL, edge)!, dest.origin)).toBeLessThanOrEqual(dest.radius);
    Object.assign(playerState, { x: FLAGS[TRIAL].x + 22, z: FLAGS[TRIAL].z });
    for (let i = 0; i < 200; i++) expect(off(plotSpot(TRIAL, FLAGS[TRIAL])!, playerState)).toBeGreaterThanOrEqual(12);
  });

  it('never inside the walls the player has built round the flag, near or far out, nor inside a placed piece', () => {
    const flag = FLAGS[TRIAL];
    for (const many of [2, 4, 6]) {
      const out = many * 4 - 2;
      there(TRIAL, shutIn(many));
      const grid = getNavGrid(TRIAL);
      expect(grid.reachable(flag.x, flag.z - out - 4, flag.x, flag.z)).toBe(false); // shut out
      for (let i = 0; i < 100; i++) {
        const p = plotSpot(TRIAL, flag)!;
        expect([many, grid.isWalkable(p.x, p.z), Math.max(Math.abs(p.x - flag.x), Math.abs(p.z - flag.z)) > out]).toEqual([many, true, true]);
      }
    }
  });

  it('nowhere while the destination is not yet drawn: none is sent, and he is sent for again', () => {
    const flag = there(TRIAL);
    unmountGround();
    expect(sendPlotRaider('bandit', TRIAL, flag)).toBe(false);
    expect(useEnemyStore.getState().enemies).toEqual([]);
  });
});

const frame = (e: EnemyData) => ({
  data: e, group: { current: new THREE.Group() }, rigRef: { current: null }, scatter: { current: null },
  path: { current: { pts: [], i: 0, t: 0, tx: 0, tz: 0 } }, clip: '', setClip: () => {}, cue: { n: 0, held: false }, setCue: () => {},
  pace: { current: { x: e.mob.x, z: e.mob.z, v: 0 } }, setRidePace: () => {}, remove: () => {},
  enemyAtHome: false, speed: speedOf(e),
});
/** one raider of `kind` sent at the flag at `g`, no crossbow in his hands unless said, and his frames */
const sent = (g: string, kind: 'bandit' | 'skeleton' | 'mountedRaider' | 'royal', o: Partial<EnemyData> = {}) => {
  expect(sendPlotRaider(kind, g, FLAGS[g])).toBe(true);
  const e = useEnemyStore.getState().enemies.at(-1)!;
  Object.assign(e, { ranged: false, ...o });
  const f = frame(e);
  return { e, run: (secs: number, each = () => {}) => { for (let i = 0; i < secs * 20; i++) { stepEnemy(f as never, 0.05); each(); } } };
};

describe('a raider sent at the plot', () => {
  it('makes for the flag, the player nowhere near, and keeps to it: within the plot\'s reach, ambling, from then on', () => {
    for (const kind of ['bandit', 'skeleton', 'mountedRaider', 'royal'] as const) {
      const flag = there(TRIAL);
      const { e, run } = sent(TRIAL, kind);
      expect(off(e.mob, flag)).toBeGreaterThanOrEqual(20);
      let secs = 0;
      while (off(e.mob, flag) >= 7 && secs < 30) { run(1); secs++; }
      expect([kind, secs < 22]).toEqual([kind, true]); // a skeleton's shamble over 30 m is the longest
      run(3);
      let far = 0;
      const states = new Set<string>();
      run(60, () => { far = Math.max(far, off(e.mob, flag)); states.add(e.mob.state); });
      expect(far).toBeLessThan(5);
      expect([...states]).toEqual(['wander']); // never off again at a run from the edge of his amble, and back
    }
  });

  it('goes round a wall across his way', () => {
    const flag = FLAGS[TRIAL];
    there(TRIAL, [-8, 0, 8].map((d, i) => wall(`w${i}`, flag.x + d, flag.z + 14)));
    const { e, run } = sent(TRIAL, 'bandit');
    Object.assign(e.mob, { x: flag.x, z: flag.z + 24 });
    let wide = 0;
    run(25, () => { if (Math.abs(e.mob.z - flag.z - 14) < 1) wide = Math.max(wide, Math.abs(e.mob.x - flag.x)); });
    expect(wide).toBeGreaterThan(11.5); // past the end of the three, 12 m from their middle
    expect(off(e.mob, flag)).toBeLessThan(7);
  });

  it('breaks a wall that shuts him out, and comes to the flag through it', () => {
    const flag = there(TRIAL, shutIn(4)), { e, run } = sent(TRIAL, 'bandit');
    let secs = 0;
    while (off(e.mob, flag) >= 7 && secs < 180) { run(1); secs++; }
    expect(off(e.mob, flag)).toBeLessThan(7);
    expect(useGameStore.getState().buildings.some((b) => !b.built)).toBe(true);
  });

  it('drains the plot once he is there, and not on his way', () => {
    const flag = there(TRIAL);
    const { e, run } = sent(TRIAL, 'bandit');
    const rec = { plotHp: 100, deadline: 1e9 };
    const deps = { enemies: () => useEnemyStore.getState().enemies, removeByWorld: () => {}, send: () => true };
    const tick = () => tickWaveDefense({ spawnTimer: 99 }, rec, TRIAL, flag, 0.05, 0, { kinds: null, maxLive: 4, intervalS: 4, drainPerSec: 5, proximityRadius: 7 }, deps);
    run(3, tick); // 8 m nearer
    expect([rec.plotHp, off(e.mob, flag) > 7]).toEqual([100, true]);
    run(17, tick);
    expect(rec.plotHp).toBeLessThan(70);
  });

  it('passes the player 15 m off for the flag, turns on him within 10 m, and struck, from as far as any enemy does', () => {
    const flag = there(TRIAL);
    const seen = (from: number, hurt = false) => {
      useEnemyStore.setState({ enemies: [] });
      const { e, run } = sent(TRIAL, 'bandit');
      Object.assign(e.mob, { x: flag.x + 25, z: flag.z });
      Object.assign(playerState, { x: flag.x + 25 + from, z: flag.z }); // behind him, the flag before him
      if (hurt) e.hp = e.maxHp - 0.5;
      run(0.5);
      return e.mob.x > flag.x + 25 ? 'the player' : 'the flag';
    };
    expect([seen(15), seen(9), seen(15, true), seen(27, true)]).toEqual(['the flag', 'the player', 'the player', 'the flag']);
  });

  it('comes back to the flag when the player he went after is gone', () => {
    const flag = there(TRIAL);
    const { e, run } = sent(TRIAL, 'bandit');
    Object.assign(e.mob, { x: flag.x + 12, z: flag.z });
    Object.assign(playerState, { x: flag.x + 20, z: flag.z });
    run(1);
    expect(off(e.mob, flag)).toBeGreaterThan(12);
    Object.assign(playerState, FAR);
    run(12);
    expect(off(e.mob, flag)).toBeLessThan(7);
  });
});
