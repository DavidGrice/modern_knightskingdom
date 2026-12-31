import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameClock } from '@/game/clock';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { knockClips } from '@/game/combat/knockdown';
import { MODELS } from '@/game/data/dressing';
import { KIND_FIGURE, type EnemyKind } from '@/game/data/enemies';
import { worldEnv } from '@/game/env';
import { markFoes } from '@/game/markedFoes';
import { SADDLE_Y } from '@/lib/horses';
import { meshesOf } from '@/lib/meshesOf';
import { AT_THE_READY } from '@/lib/rig/stances';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import EnemyFigure from './EnemyFigure';

vi.mock('@react-three/drei', () => { const strip = new THREE.Texture(); return { useTexture: () => strip }; });
vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('../world/RiggedProp', async () => {
  const { createElement: make, useLayoutEffect } = await import('react');
  return {
    default: ({ assetId, onReady }: { assetId: string; onReady?: (rig: unknown) => void }) => {
      useLayoutEffect(() => onReady?.({ parts: assetId }), [assetId]);
      return make('object3D', { name: assetId });
    },
  };
});
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);

let world: Mounted | null = null;
afterEach(async () => { await world?.unmount(); world = null; useEnemyStore.getState().clear(); });

/** one of his kind, with a rig to put things on */
async function foe(kind: EnemyKind, more: Partial<EnemyData> = {}, clip = 'anim_r_restpose') {
  await world?.unmount();
  useEnemyStore.getState().spawn(kind, 0, 0);
  const data = Object.assign(useEnemyStore.getState().enemies.at(-1)!, { ranged: false }, more), rig = bareRig(), onHorse = vi.fn();
  world = await mountScene(createElement(EnemyFigure, { data, clip, cue: { n: 0, held: false }, ridePace: 0, climbs: false, rig, onReady: () => {}, onHorse }));
  return { data, rig, onHorse };
}
const names = (grip: THREE.Object3D) => meshesOf(grip).map(({ name }) => name);
const arms = async (kind: EnemyKind, more?: Partial<EnemyData>) => {
  const { rig: { grips: { left, right } } } = await foe(kind, more);
  return [names(right).join(' and ') || '-', names(left).join(' and ') || '-'];
};

describe("what a foe has in his hands, the right and the left", () => {
  it("Cedric's own have the bull on their shields, the crown's knights the lion; each fights with what his kind has in the original", async () => {
    const kinds: EnemyKind[] = ['bandit', 'gilbert', 'cedric', 'storm', 'royal', 'mountedRaider', 'shieldedElite', 'siegeCrew', 'skeleton'];
    const seen: Record<string, string[]> = {};
    for (const kind of kinds) seen[kind] = await arms(kind);
    seen['bandit with a crossbow'] = await arms('bandit', { ranged: true });
    expect(seen).toEqual({
      bandit: ['halberd', 'bullshield'],
      'bandit with a crossbow': ['crossbow and bolt', '-'],
      gilbert: ['axe', 'bullshield'],
      cedric: ['greatsword', 'bullshield'],
      storm: ['-', '-'],
      royal: ['sword', 'lionshield'],
      mountedRaider: ['spear', 'bullshield'],
      shieldedElite: ['axe', 'bullshield'],
      siegeCrew: ['sword', 'bullshield'],
      skeleton: ['sword', 'bullshield'],
    });
  });

  it("a caster has a light in the hand, and nothing in the other", async () => {
    const { rig: { grips: { left, right } } } = await foe('caster');
    const lights: THREE.Object3D[] = [];
    right.traverse((o) => { if (o.name === 'shine') lights.push(o); });
    expect([lights.length, left.children.length]).toEqual([1, 0]);
  });
});

it('a crossbowman carries a torch at night, and nobody else does: not up on a battlement, nor once he is beaten', async () => {
  const torch = async (...of: Parameters<typeof foe>) => !!(await foe(...of)).rig.grips.left.getObjectByName('a torch in the hand');
  worldEnv.night = 1;
  const { data: { mob } } = await foe('bandit', { ranged: true });
  expect([
    await torch('bandit', { ranged: true }), await torch('bandit'), await torch('skeleton'), await torch('caster'),
    await torch('bandit', { ranged: true, mob: { ...mob, postSocket: 's1' } }), await torch('bandit', { ranged: true, mob: { ...mob, state: 'dying' } }),
  ]).toEqual([true, false, false, false, false, false]);
  worldEnv.night = 0;
  await world!.frames(1);
  expect(await torch('bandit', { ranged: true })).toBe(false);
});

it('who is posted on a battlement has his crossbow at the ready, until he is knocked down', async () => {
  const stance = () => world!.scene.getObjectByName(KIND_FIGURE.bandit.name)!.userData.stance;
  const { data: { mob } } = await foe('bandit', { ranged: true }), posted = { ranged: true, mob: { ...mob, postSocket: 's1' } };
  expect(stance()).toBeNull();
  await foe('bandit', posted);
  expect(stance()).toBe(AT_THE_READY);
  await foe('bandit', posted, knockClips(false)[0]);
  expect(stance()).toBeNull();
});

it('whom the player has marked is drawn however far off he is, for as long as he shines', async () => {
  const { data } = await foe('bandit'), { lodExempt } = world!.scene.getObjectByName(KIND_FIGURE.bandit.name)!.userData;
  const seen = [lodExempt()];
  markFoes([{ id: data.id, far: 0 }], null);
  for (const seconds of [1, 20]) {
    gameClock.advance(seconds);
    seen.push(lodExempt());
  }
  expect(seen).toEqual([false, true, false]);
});

it('a rider is in the saddle of his horse, which is handed over once it is there; nobody else has one', async () => {
  const { data, onHorse } = await foe('mountedRaider', { mountAsset: 'l7339232' }), heightOf = (name: string) => {
    const at = world!.scene.getObjectByName(name);
    return at && at.getWorldPosition(new THREE.Vector3()).y;
  };
  expect([heightOf('l7339232'), heightOf(KIND_FIGURE[data.kind].name)]).toEqual([0, SADDLE_Y]);
  expect(onHorse.mock.calls).toEqual([[{ parts: 'l7339232' }]]);
  const onFoot = await foe('bandit');
  expect([heightOf('l7339232'), heightOf(KIND_FIGURE.bandit.name), onFoot.onHorse.mock.calls]).toEqual([undefined, 0, []]);
});

it("a thief's load is on his back from the first thing he takes", async () => {
  const { data, rig: { joints: { body } } } = await foe('bandit', { thief: true });
  const load = () => { const [sack] = body.children.filter(({ name }) => !name.startsWith('joint_')); return sack; };
  await world!.frames(1);
  expect(load().visible).toBe(false);
  data.carried = { wood: 2 };
  await world!.frames(1);
  expect([load().visible, load().position.z < -0.3]).toEqual([true, true]);
});

it("a thief's load, a barrel or a crate, lies against his back and clear of the ground", async () => {
  const seen = new Set<string>();
  for (let i = 0; i < 2; i++) {
    const { rig: { group, joints: { body } } } = await foe('bandit', { thief: true, carried: { wood: 2 } });
    group.updateMatrixWorld(true);
    const [sack] = body.children.filter(({ name }) => !name.startsWith('joint_'));
    const thing = Object.values(MODELS).find(({ model }) => sack.getObjectByName(model))!, [w, h, d] = thing.size;
    seen.add(thing.model);
    // the model as large as it is, where he carries it
    const box = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, h, d / 2));
    const onHim = box.clone().applyMatrix4(sack.matrix), { y } = body.getWorldPosition(new THREE.Vector3());
    // (his torso's back is 0.175 m behind the joint)
    expect([onHim.max.z < -0.175, onHim.max.z > -0.2]).toEqual([true, true]);
    expect(onHim.min.y + y).toBeGreaterThan(0.2);
    expect(Math.abs(onHim.max.x + onHim.min.x)).toBeLessThan(0.01);
  }
  expect([...seen].sort()).toEqual([MODELS.barrel.model, MODELS.crate.model].sort());
});
