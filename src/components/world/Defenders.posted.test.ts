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
import { worldEnv } from '@/game/env';
import { layHomeGround } from '@/game/ground';
import { markFoes } from '@/game/markedFoes';
import { KEEP_SITE_ID, siteById, sitePost } from '@/game/sites/sites';
import { useGameStore } from '@/game/store/gameStore';
import type { Villager } from '@/game/types';
import { audio } from '@/lib/audio';
import { AT_THE_READY } from '@/lib/rig/stances';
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
const POST = (spot: Spot) => postOn('tower', standsAt(TOWER), spot)!;

let world: Mounted | null = null;
/** these guards at their posts */
async function onGuard(...villagers: Villager[]) {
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
      expect([hour, placeOf('Bran'), figure('Bran').userData.stance]).toEqual([hour, at(POST('blade')), null]);
      expect([hour, lookOf('Ada'), lookOf('Bran')]).toEqual([hour, near(ways(Math.PI / 2), 2), near(ways(Math.PI / 2), 2)]);
    }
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

  it('a blade goes down to him, over the ground from the moment they are off their post', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'sword_shield' }));
    const foe = await foeAt(9), { hp } = foe, up = POST('blade'), heights = new Set<number>();
    for (let f = 0; f < 120 && foe.hp === hp; f++) {
      await world!.frames(1);
      const { x, y, z } = placeOf('Ada');
      expect(y).toBe(Math.hypot(x - up.x, z - up.z) < 1 ? up.y : 0);
      expect(defenderState.g1.elevated).toBe(y > 0);
      heights.add(y);
    }
    expect([foe.hp < hp, heights.size]).toEqual([true, 2]);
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
    for (let f = 0; f < 240 && foe.hp === foe.maxHp; f++) {
      await world!.frames(1);
      if (defenderState.g1.elevated !== was) changes++;
      was = defenderState.g1.elevated;
    }
    expect([foe.hp < foe.maxHp, changes]).toEqual([true, 1]);
  });

  it('on the order to attack a crossbow leaves its post too, and is at the ready no more', async () => {
    await onGuard(guard('g1', 'Ada', { loadout: 'bow' }));
    await foeAt(24);
    defenderOrders.order = 'attack';
    await world!.frames(60);
    expect([placeOf('Ada').y, defenderState.g1.elevated, figure('Ada').userData.stance]).toEqual([0, false, null]);
  });
});
