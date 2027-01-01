// A guard posted up on a tower or a wall of the keep (data/posts.ts): where they stand, which way they look, and what they do
// about a foe from there.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameClock } from '@/game/clock';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { standsAt } from '@/game/data/buildables';
import { postOn, type Spot } from '@/game/data/posts';
import { defenderOrders, defenderState, registerDefender, resetDefenders } from '@/game/defenders';
import { dragonAir, dragonAirBlack, resetDragonAir } from '@/game/dragonAir';
import { worldEnv } from '@/game/env';
import { layHomeGround } from '@/game/ground';
import { markFoes } from '@/game/markedFoes';
import { navReachable, rebuildNav } from '@/game/navgrid';
import { playerState } from '@/game/playerState';
import { KEEP_SITE_ID, siteById, siteCovers, sitePost } from '@/game/sites/sites';
import { roomFor, topUnder } from '@/game/solidGeometry';
import { solidsIn } from '@/game/solids';
import { NO_GIFTS } from '@/game/mosaic/gifts';
import { useGameStore } from '@/game/store/gameStore';
import type { Villager } from '@/game/types';
import { setWaterworks } from '@/game/waterworks';
import { audio } from '@/lib/audio';
import { hashId, mulberry32 } from '@/lib/rng';
import { AT_THE_READY, HANDS_UP } from '@/lib/rig/stances';
import { ring } from '@/testing/foe';
import { block } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import Defenders from './Defenders';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('../character/LoadoutGear', () => ({ default: () => null }));

const HERO = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const TOWER = { id: 't1', type: 'tower', x: 20, z: 0, rot: 1, built: 1 } as const;
const guard = (id: string, name: string, more: Partial<Villager>) => (
  { id, name, job: 'defender', level: 1, world: null, stationId: TOWER.id, ...more } as Villager
);
const POST = (spot: Spot, nth = 0) => postOn('tower', standsAt(TOWER), spot, 0, nth)!;

let world: Mounted | null = null;
/** these guards at their posts */
async function onGuard(...villagers: Villager[]) {
  rebuildNav();
  useGameStore.setState({ villagers } as never);
  world = await mountScene(createElement(Defenders));
  await world.frames(1);
}
/** a foe `far` metres before the tower, who comes no nearer (nobody here moves him) */
async function foeAt(far: number) {
  const { x, z, yaw } = POST('bow');
  await world!.change(() => { useEnemyStore.getState().spawn('bandit', x - Math.sin(yaw) * far, z - Math.cos(yaw) * far); });
  return useEnemyStore.getState().enemies.at(-1)!;
}
/** the player has marked them a moment ago, and looked at them */
const marks = ({ id }: EnemyData) => {
  markFoes([{ id, far: 0 }], id);
  gameClock.advance(1);
};
const figure = (name: string) => world!.scene.getObjectByName(name)!;
/** where somebody is drawn, and which way they look (a unit vector on the ground) */
const placeOf = (name: string) => { const { x, y, z } = figure(name).getWorldPosition(new THREE.Vector3()); return { x, y, z }; };
const lookOf = (name: string) => {
  const { x, z } = figure(name).getWorldDirection(new THREE.Vector3());
  return { x, z };
};
const near = <T extends object>(what: T, digits = 6) => (
  Object.fromEntries(Object.entries(what).map(([k, v]) => [k, expect.closeTo(v as number, digits)]))
);
const ways = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const at = ({ x, y, z }: { x: number; y: number; z: number }) => near({ x, y, z });

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO as never);
  useGameStore.setState({ buildings: [TOWER], notify: () => {} } as never);
  resetDefenders(new Set());
  worldEnv.time = 0.95; // the night watch
});
afterEach(async () => {
  await world?.unmount();
  world = null;
  useEnemyStore.getState().clear();
  layHomeGround(null);
  vi.restoreAllMocks();
});

describe('with nothing to fight', () => {
  it('a crossbow is at the ready in the gap, a blade a step behind it, by night and by day', async () => {
    const ada = guard('g1', 'Ada', { loadout: 'bow' }), bran = guard('g2', 'Bran', { loadout: 'halberd' });
    for (const hour of [0.95, 0.5]) {
      await world?.unmount();
      worldEnv.time = hour;
      await onGuard(ada, bran);
      await world!.frames(90);
      expect([hour, placeOf('Ada'), figure('Ada').userData.stance]).toEqual([hour, at(POST('bow')), AT_THE_READY]);
      expect([hour, placeOf('Bran'), figure('Bran').userData.stance]).toEqual([hour, at(POST('blade', 1)), null]);
      expect([hour, lookOf('Ada'), lookOf('Bran')]).toEqual([hour, near(ways(Math.PI / 2), 2), near(ways(Math.PI / 2), 2)]);
    }
  });

  it('each of them has a place of his own, an arm\'s length and more from the next; and for whom there is no more room up there keeps watch at its foot', async () => {
    const names = ['Ada', 'Bran', 'Cole'];
    await onGuard(...names.map((name, i) => guard(`g${i}`, name, { loadout: 'bow' })));
    await world!.frames(90);
    const [ada, bran, cole] = names.map(placeOf);
    expect([ada, bran]).toEqual([at(POST('bow')), at(POST('bow', 1))]);
    expect(Math.hypot(ada.x - bran.x, ada.z - bran.z)).toBeGreaterThan(0.95);
    expect([cole.y < 0.5, Math.hypot(cole.x - TOWER.x, cole.z - TOWER.z) < 10]).toEqual([true, true]);
    // the first is called away: the next one steps over to his place, and there is room for the last one
    await world!.change(() => {
      useGameStore.setState(({ villagers }) => ({ villagers: villagers.map((v) => (v.name === 'Ada' ? { ...v, stationId: null } : v)) }));
    });
    await world!.frames(1500);
    expect([placeOf('Bran'), placeOf('Cole')]).toEqual([near(POST('bow'), 1), near(POST('bow', 1), 1)].map(({ x, y, z }) => ({ x, y, z })));
  });

  it('they look out over whichever wall of the keep they are on', async () => {
    useGameStore.setState({ buildings: [] });
    useGameStore.getState().foundKeep(0, 0, 0);
    const keep = useGameStore.getState().keep!, sides = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
    const parts = Object.fromEntries(Object.keys(sides).map((side) => [side, 'wall_crenel']));
    const built = Object.fromEntries(Object.keys(sides).map((side) => [side, 1]));
    useGameStore.setState({ keep: { ...keep, parts, built } });
    await onGuard(...Object.keys(sides).map((side) => guard(side, side, { loadout: 'bow', stationId: `keep:${side}` })));
    await world!.frames(90);
    const site = siteById(useGameStore.getState(), KEEP_SITE_ID)!;
    for (const [side, [x, z]] of Object.entries(sides)) {
      expect([side, placeOf(side), lookOf(side)]).toEqual([side, at(sitePost(site, side, 'bow')!), near({ x, z }, 2)]);
    }
  });
});

describe('with a foe before the tower', () => {
  it('a crossbow shoots him from up there', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    const foe = await foeAt(12), { hp } = foe;
    await world!.frames(60);
    expect([foe.hp < hp, placeOf('Ada')]).toEqual([true, at(POST('bow'))]);
  });

  it('a crossbow that does not reach him, or whose way to him something stands in, waits for him up there', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    const waits = async () => {
      await world!.frames(120);
      expect([placeOf('Ada'), defenderState.g1.elevated, figure('Ada').userData.stance]).toEqual([at(POST('bow')), true, AT_THE_READY]);
    };
    const far = await foeAt(19);
    await waits();
    expect(far.hp).toBe(8);
    await world!.change(() => { useEnemyStore.getState().clear(); });
    const behind = await foeAt(12), { x, z } = POST('bow');
    layHomeGround(block((x + behind.mob.x) / 2, (z + behind.mob.z) / 2, 3, 20, 9));
    await waits();
    expect(behind.hp).toBe(8);
  });

  it('turns to him as he goes round the tower', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    const foe = await foeAt(19), { x, z } = POST('bow');
    Object.assign(foe.mob, { x: x + 3, z: z - 19 });
    await world!.frames(120);
    const far = Math.hypot(3, 19);
    expect(lookOf('Ada')).toEqual(near({ x: 3 / far, z: -19 / far }, 2));
  });

  it('on the order to attack a crossbow stays up there as long as he is in reach, and shoots', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    defenderOrders.order = 'attack';
    const foe = await foeAt(12);
    foe.hp = 1e6;
    await world!.frames(120);
    expect([placeOf('Ada'), foe.hp < 1e6]).toEqual([at(POST('bow')), true]);
  });

  it('a crossbow on its way up goes on up to its post, and does not turn back as soon as it sees him', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    const foe = await foeAt(12), { climb } = defenderState.g1, seen: number[] = [];
    foe.hp = 1e6;
    climb!.gone = 0;
    for (let f = 0; f < 300 && climb!.gone < climb!.way.long; f++) {
      await world!.frames(1);
      seen.push(climb!.gone);
    }
    expect([seen.length < 300, seen.every((gone, i) => i === 0 || gone >= seen[i - 1])]).toEqual([true, true]);
  });

  it('nobody at the foot of the tower shoves whoever is up there off their post, or is shoved by them', async () => {
    const ada = guard('g1', 'Ada', { loadout: 'bow' }), bran = guard('g2', 'Bran', { loadout: 'sword_shield', stationId: undefined });
    await onGuard(ada, bran);
    const foe = await foeAt(2.5), foot = { x: foe.mob.x + 1, z: foe.mob.z };
    foe.hp = 1e6;
    Object.assign(defenderState.g2, foot);
    await world!.frames(60);
    expect([placeOf('Ada'), placeOf('Bran')]).toEqual([at(POST('bow')), at({ ...foot, y: 0 })]);
  });

  it('two crossbows up there stay where they are', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    Object.assign(registerDefender('g2', POST('bow').x + 1, POST('bow').y, POST('bow').z), { elevated: true });
    await world!.change(() => {
      useGameStore.setState(({ villagers }) => ({ villagers: [...villagers, guard('g2', 'Bran', { loadout: 'bow' })] }));
    });
    await foeAt(12);
    await world!.frames(30);
    expect(placeOf('Ada')).toEqual(at(POST('bow')));
  });

  it('a blade climbs down to him, and up again once he is beaten: never through the air, or by leaps', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'sword_shield' }));
    const foe = await foeAt(9), { hp } = foe, up = POST('blade');
    let was = placeOf('Ada'), hands = 0;
    /** a frame of hers, on the way between the ground and her post */
    const goesOn = async () => {
      await world!.frames(1);
      const now = placeOf('Ada'), { elevated } = defenderState.g1;
      expect(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z)).toBeLessThan(0.2);
      expect(elevated).toBe(was.y > 1); // to the raiders, by where a frame begins
      // whoever is higher than a step up is on the platform, or at the back of the tower with their hands on it
      const climbs = now.y > 0.01 && now.y < up.y - 0.01;
      if (climbs) {
        expect(figure('Ada').userData.stance).toBe(HANDS_UP);
        hands++;
      }
      was = now;
      return now;
    };
    for (let f = 0; f < 600 && foe.hp === hp; f++) await goesOn();
    expect([foe.hp < hp, was.y, figure('Ada').userData.stance]).toEqual([true, 0, null]);
    expect(hands).toBeGreaterThan(20);
    await world!.change(() => { useEnemyStore.getState().clear(); });
    for (let f = 0; f < 900 && !defenderState.g1.elevated; f++) await goesOn();
    for (let f = 0; f < 120; f++) await goesOn();
    expect(was).toEqual(at(up));
  });

  it('a crossbow shoots at a dragon that is over the homestead, with no raider about; a blade does not', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }), guard('g2', 'Bran', { loadout: 'halberd' }));
    for (const dragon of [dragonAir, dragonAirBlack]) {
      const hits: string[] = [];
      Object.assign(dragon, { hostile: true, x: 5, y: 16, z: 6, hit: (whose: string) => { hits.push(whose); } });
      await world!.frames(150);
      resetDragonAir();
      expect([...new Set(hits)]).toEqual(["Ada's arrow"]);
      const from = placeOf('Ada'), far = Math.hypot(5 - from.x, 6 - from.z);
      expect(lookOf('Ada')).toEqual(near({ x: (5 - from.x) / far, z: (6 - from.z) / far }, 1));
      expect(from).toEqual(at(POST('bow')));
    }
  });

  it('and shoots faster at it with the Dragon in the great hall', async () => {
    const shots = async (dragonShotTimes: number) => {
      resetDefenders(new Set());
      useGameStore.setState({ gifts: { ...NO_GIFTS, dragonShotTimes } });
      await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
      let hits = 0;
      Object.assign(dragonAir, { hostile: true, x: 5, y: 16, z: 6, hit: () => { hits++; } });
      await world!.frames(1200);
      resetDragonAir();
      await world!.unmount();
      world = null;
      return hits;
    };
    const plain = await shots(1);
    expect(plain).toBeGreaterThan(8);
    // (15 and 19 of them)
    expect((await shots(1.25)) / plain).toBeGreaterThan(1.2);
  });

  it('of those the player has marked a crossbow up there takes only one whom it reaches', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    const near = await foeAt(12), marked = await foeAt(19);
    marks(marked);
    await world!.frames(60);
    expect([near.hp < near.maxHp, placeOf('Ada')]).toEqual([true, at(POST('bow'))]);
  });

  it('a blade that has gone down to one does not turn round for a marked one on the other side of the tower', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'sword_shield' }));
    const foe = await foeAt(15), marked = await foeAt(-29);
    marks(marked);
    let changes = 0, was = defenderState.g1.elevated;
    for (let f = 0; f < 900 && foe.hp === foe.maxHp; f++) {
      await world!.frames(1);
      if (defenderState.g1.elevated !== was) changes++;
      was = defenderState.g1.elevated;
    }
    expect([foe.hp < foe.maxHp, changes]).toEqual([true, 1]);
  });

  it('on the order to attack a crossbow leaves its post too, and is at the ready no more', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    await foeAt(60);
    defenderOrders.order = 'attack';
    await world!.frames(180);
    expect([placeOf('Ada').y, defenderState.g1.elevated, figure('Ada').userData.stance]).toEqual([0, false, null]);
  });

  it.each([0, 90, 180, 270])('a blade goes for one at the edge of what he sees, on whichever side (%i degrees), though his way down leads off', async (turn) => {
    await onGuard(guard('g1', 'Ada', { loadout: 'sword_shield' }));
    const { x, z } = POST('blade'), a = (turn * Math.PI) / 180, foe = await foeAt(1), { hp } = foe;
    Object.assign(foe.mob, { x: x + Math.cos(a) * 21.8, z: z + Math.sin(a) * 21.8 });
    for (let s = 0; s < 40 && foe.hp === hp; s++) await world!.frames(30);
    expect(foe.hp).toBeLessThan(hp);
  });

  it('a crossbow off its post goes for one who is out of sight from there, and up to it if he is not', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    const foe = await foeAt(1), { hp } = foe, { x, z } = POST('bow');
    /** Ada `from` metres to the one side of her post, on the ground, and the foe `to` metres from it: a while later */
    const later = async (from: number, to: number) => {
      Object.assign(foe.mob, { x: x + to, z });
      Object.assign(defenderState.g1, { x: x + from, y: 0, z, climb: null, lift: 0 });
      for (let s = 0; s < 40 && foe.hp === hp; s++) await world!.frames(30);
      return [foe.hp < hp, defenderState.g1.elevated];
    };
    expect(await later(3, -18)).toEqual([false, true]);
    expect(await later(-20, -38)).toEqual([true, false]);
  });
});

it('a crossbow on its way up climbs on, and shoots at the dragon from up there', async () => {
  await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
  const { climb } = defenderState.g1, hits: string[] = [];
  climb!.gone = 2;
  Object.assign(dragonAir, { hostile: true, x: 5, y: 16, z: 6, hit: (whose: string) => { hits.push(whose); } });
  let shotFrom = -1;
  for (let f = 0; f < 600 && shotFrom < 0; f++) {
    await world!.frames(1);
    if (hits.length) shotFrom = placeOf('Ada').y;
  }
  resetDragonAir();
  expect([shotFrom, defenderState.g1.climb!.gone]).toEqual([expect.closeTo(POST('bow').y, 6), climb!.way.long]);
});

describe('with a raider up on the wall', () => {
  /** Bran up on the castle's east wall, and Ada at its foot in the bailey; and a raider up there, or at the height of its top */
  async function onTheWall(x: number, z: number, ladderSocketId?: string) {
    useGameStore.setState({ buildings: [] });
    useGameStore.getState().foundKeep(0, 0, 0);
    useGameStore.setState((st) => ({ keep: { ...st.keep!, parts: { e: 'wall_crenel' }, built: { e: 1 } } }) as never);
    const post = sitePost(siteById(useGameStore.getState(), KEEP_SITE_ID)!, 'e', 'blade')!;
    await onGuard(guard('g1', 'Ada', { loadout: 'halberd', stationId: undefined }), guard('g2', 'Bran', { loadout: 'halberd', stationId: 'keep:e' }));
    await world!.change(() => { useEnemyStore.getState().spawn('bandit', post.x + x, post.z + z); });
    const foe = useEnemyStore.getState().enemies.at(-1)!;
    Object.assign(foe.mob, { elevated: true, postY: post.y, standY: post.y, ladderSocketId });
    foe.hp = 1e6;
    return { foe, post };
  }

  it('no blade reaches him from its foot', async () => {
    const { foe, post } = await onTheWall(0, 0);
    delete defenderState.g2;
    await world!.change(() => { useGameStore.setState(({ villagers }) => ({ villagers: villagers.slice(0, 1) })); });
    Object.assign(defenderState.g1, { x: post.x - 1.2, z: post.z, y: 0 });
    await world!.frames(120);
    expect([foe.hp, placeOf('Ada').y]).toEqual([1e6, 0]);
  });

  it('who comes for him from the ground climbs up to him, and strikes him there', async () => {
    const { foe, post } = await onTheWall(0, 0, 'e');
    await world!.change(() => { useGameStore.setState(({ villagers }) => ({ villagers: villagers.slice(0, 1) })); });
    delete defenderState.g2;
    Object.assign(defenderState.g1, { x: post.x - 4, z: post.z, y: 0 });
    for (let f = 0; f < 900 && foe.hp === 1e6; f++) await world!.frames(1);
    expect([foe.hp < 1e6, placeOf('Ada').y]).toEqual([true, expect.closeTo(post.y, 6)]);
  });

  it('a crossbow at its foot that cannot see him goes up there too', async () => {
    const { foe, post } = await onTheWall(0, 0, 'e');
    await world!.change(() => { useGameStore.setState({ villagers: [guard('g1', 'Ada', { loadout: 'bow', stationId: undefined })] }); });
    delete defenderState.g2;
    // (right at its foot: the walk is between them)
    Object.assign(defenderState.g1, { x: post.x - 1.4, z: post.z, y: 0 });
    for (let f = 0; f < 900 && foe.hp === 1e6; f++) await world!.frames(1);
    expect(foe.hp).toBeLessThan(1e6);
  });

  it.each(['attack', 'scout', 'patrol'] as const)('a crossbow with a post of its own stays up there as well, and shoots, on the order to %s', async (order) => {
    const { foe, post } = await onTheWall(0, 0, 'e');
    // (so far off that on patrol he is not in sight from there)
    useGameStore.setState({ buildings: [{ ...TOWER, x: 0, z: 40 }] } as never);
    await world!.change(() => { useGameStore.setState({ villagers: [guard('g1', 'Ada', { loadout: 'bow' })] }); });
    delete defenderState.g2;
    await world!.frames(1);
    defenderOrders.order = order;
    Object.assign(defenderState.g1, { x: post.x - 1.4, z: post.z, y: 0, climb: null });
    let turns = 0, was = false;
    for (let f = 0; f < 30 * 20; f++) {
      await world!.frames(1);
      const { climb } = defenderState.g1;
      if (!!climb !== was) turns++;
      was = !!climb;
    }
    const { climb } = defenderState.g1;
    expect([turns, climb?.gone === climb?.way.long, foe.hp < 1e6]).toEqual([1, true, true]);
  });

  it('whoever is up there takes him before one at its foot, however near that one is', async () => {
    const { foe, post } = await onTheWall(0, 3, 'e');
    await world!.change(() => {
      useGameStore.setState(({ villagers }) => ({ villagers: villagers.slice(1) }));
      useEnemyStore.getState().spawn('bandit', post.x + 1.5, post.z);
    });
    const below = useEnemyStore.getState().enemies.at(-1)!;
    await world!.frames(120);
    expect([foe.hp < 1e6, below.hp === below.maxHp, placeOf('Bran').y]).toEqual([true, true, expect.closeTo(post.y, 6)]);
  });

  it('whoever is up there goes along it to him, and not over its edge', async () => {
    const { foe, post } = await onTheWall(0, 3, 'e');
    await world!.frames(90);
    expect(foe.hp).toBeLessThan(1e6);
    Object.assign(foe.mob, { x: post.x + 5, z: post.z });
    for (let f = 0; f < 90; f++) {
      await world!.frames(1);
      const { x, y, z } = placeOf('Bran');
      expect(y).toBeCloseTo(post.y, 6);
      expect(topUnder(solidsIn(null), x, z, 0, y + 0.3)).toBeGreaterThan(y - 0.3);
    }
  });
});

describe('with a gate shut between them and where they go', () => {
  const BED = { id: 'b1', type: 'bed', x: 40, z: 0, rot: 0, built: 1 } as const;
  /** a castle at (40, 0) with its gatehouse shut, and in its bailey a bed, and Ada by it */
  async function shutIn(more: Partial<Villager> = {}) {
    useGameStore.setState({ buildings: [BED] } as never);
    useGameStore.getState().foundKeep(40, 0, 0);
    const parts = Object.fromEntries([...['nw', 'ne', 'se', 'sw'].map((c) => [c, 'corner_block']), ...['e', 's', 'w'].map((s) => [s, 'wall_crenel']), ['n', 'gatehouse']]);
    useGameStore.setState((st) => ({
      keep: { ...st.keep!, parts, built: Object.fromEntries(Object.keys(parts).map((s) => [s, 1])), gateOpen: { n: false } },
    }) as never);
    await onGuard(guard('g1', 'Ada', { loadout: 'halberd', stationId: undefined, ...more }));
    Object.assign(defenderState.g1, { x: 40, z: 3 });
  }
  const isIn = () => siteCovers(siteById(useGameStore.getState(), KEEP_SITE_ID)!, placeOf('Ada').x, placeOf('Ada').z);

  it('they are let out to their rounds, and to a raider', async () => {
    await shutIn();
    expect(navReachable(40, 3, 40, -20)).toBe(false);
    await world!.frames(60 * 25);
    expect(isIn()).toBe(false);
    Object.assign(defenderState.g1, { x: 40, z: 3 });
    const foe = await foeAt(1), { hp } = foe;
    Object.assign(foe.mob, { x: 40, z: 13 });
    for (let s = 0; s < 40 && foe.hp === hp; s++) await world!.frames(30);
    expect(foe.hp).toBeLessThan(hp);
  });

  it('they go round to him by a far gate, and do not lose heart as it leads away from him', async () => {
    useGameStore.setState({ buildings: ring('palisade', 40, 0, 12, { gate: true }), gateOpen: { gate: true } });
    await onGuard(guard('g1', 'Ada', { loadout: 'halberd', stationId: undefined }));
    Object.assign(defenderState.g1, { x: 40, z: -9 });
    const foe = await foeAt(1), { hp } = foe;
    Object.assign(foe.mob, { x: 40, z: -16 }); // (outside of the north wall, and the gate is in the south one)
    for (let s = 0; s < 60 && foe.hp === hp; s++) await world!.frames(30);
    expect(foe.hp).toBeLessThan(hp);
  });

  it('they do not walk on the spot while they wait to be let through', async () => {
    await shutIn();
    defenderOrders.order = 'follow';
    Object.assign(playerState, { x: 40, z: -20 });
    const seen: string[] = [];
    let was = placeOf('Ada');
    for (let f = 0, slow = 0; f < 30 * 5; f++) {
      await world!.frames(1);
      const now = placeOf('Ada');
      // (a tenth of her pace: she is up against something, and is pushed aside along it at most)
      slow = Math.hypot(now.x - was.x, now.z - was.z) < 0.1 * (3.4 / 30) ? slow + 1 : 0;
      was = now;
      if (slow > 15) seen.push(figure('Ada').userData.clip);
    }
    expect([seen.length > 10, [...new Set(seen)]]).toEqual([true, ['anim_r_restpose']]);
  });

  /** how far Ada is from her bed after so many seconds of the day, and all that she does for eight more */
  async function atRest(seconds: number) {
    worldEnv.time = 0.5;
    await world!.frames(60 * seconds);
    const clips = new Set<string>();
    for (let f = 0; f < 60 * 8; f++) {
      await world!.frames(1);
      clips.add(figure('Ada').userData.clip);
    }
    return { off: Math.hypot(placeOf('Ada').x - BED.x, placeOf('Ada').z - BED.z), clips: [...clips] };
  }

  it('they lie down by their bed, and do not walk on the spot there', async () => {
    await shutIn();
    expect(await atRest(8)).toEqual({ off: expect.any(Number), clips: ['anim_r_restpose'] });
    expect(Math.hypot(placeOf('Ada').x - BED.x, placeOf('Ada').z - BED.z)).toBeLessThan(1.5);
  });

  it('they lie down where they are, if there is no way to their bed over the water', async () => {
    useGameStore.setState({ buildings: [BED] } as never);
    setWaterworks([{ id: 'w', x: BED.x, z: BED.z, halfX: 4, halfZ: 4 } as never]);
    await onGuard(guard('g1', 'Ada', { loadout: 'halberd', stationId: undefined }));
    Object.assign(defenderState.g1, { x: 40, z: 9 });
    const { off, clips } = await atRest(22);
    setWaterworks([]);
    expect([off > 4, clips]).toEqual([true, ['anim_r_restpose']]);
  });

  it('they find their bed however long something held them up before, on another errand', async () => {
    useGameStore.setState({ buildings: [BED, { ...TOWER, x: 40, z: 20 }] } as never);
    await onGuard(guard('g1', 'Ada', { loadout: 'halberd', stationId: undefined }));
    // where she would stand by the player whom she follows, a tower stands: she comes no nearer than to its foot
    const h = hashId('g1');
    defenderOrders.order = 'follow';
    Object.assign(playerState, { x: 40 - Math.cos(h) * 2.6, z: 20 - Math.sin(h) * 2.6 });
    Object.assign(defenderState.g1, { x: 40, z: 12 });
    await world!.frames(30 * 20);
    expect(Math.hypot(placeOf('Ada').x - 40, placeOf('Ada').z - 20)).toBeLessThan(4);
    defenderOrders.order = 'patrol';
    expect((await atRest(12)).off).toBeLessThan(1.5);
  });

  it('they rest beside their place, if something was built over it', async () => {
    useGameStore.setState({ buildings: [] } as never);
    await onGuard(guard('g1', 'Ada', { loadout: 'halberd', stationId: undefined }));
    const { postX: x, postZ: z } = defenderState.g1;
    useGameStore.setState({ buildings: [{ id: 's', type: 'storehouse', x, z, rot: 0, built: 1 }] } as never);
    rebuildNav();
    Object.assign(defenderState.g1, { x: x + 9, z });
    worldEnv.time = 0.5;
    for (let f = 0; f < 30 * 20; f++) {
      await world!.frames(1);
      const at = placeOf('Ada');
      expect([f, roomFor(solidsIn(null), [], at.x, at.z, { r: 0.2, low: 0.6, high: 1.7 })]).toEqual([f, true]);
    }
    expect([Math.hypot(placeOf('Ada').x - x, placeOf('Ada').z - z) < 6, figure('Ada').userData.clip]).toEqual([true, 'anim_r_restpose']);
  });

  it('they are let into a house where there is hardly room beside the bed, and find rest there', async () => {
    useGameStore.setState({ buildings: [BED, ...ring('palisade', BED.x, BED.z, 2)] } as never);
    await onGuard(guard('g1', 'Ada', { loadout: 'halberd', stationId: undefined }));
    // (when they look for a way anew is left to chance)
    for (const chance of [1, 4, 8, 13]) {
      vi.spyOn(Math, 'random').mockImplementation(mulberry32(chance));
      Object.assign(defenderState.g1, { x: 40, z: 9 });
      const { off, clips } = await atRest(13);
      expect([chance, off < 1.5, clips]).toEqual([chance, true, ['anim_r_restpose']]);
    }
  });
});
