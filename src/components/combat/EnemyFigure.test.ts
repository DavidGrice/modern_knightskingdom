import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { KIND_FIGURE, type EnemyKind } from '@/game/data/enemies';
import { SADDLE_Y } from '@/lib/horses';
import { meshesOf } from '@/lib/meshesOf';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import EnemyFigure from './EnemyFigure';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('../world/PropModel', async () => (await import('@/testing/scene')).props);
vi.mock('../world/RiggedProp', async () => {
  const { createElement: make, useLayoutEffect } = await import('react');
  return {
    default: ({ assetId, onReady }: { assetId: string; onReady?: (rig: unknown) => void }) => {
      useLayoutEffect(() => onReady?.({ parts: assetId }), [assetId]);
      return make('object3D', { name: assetId });
    },
    fireProp: () => {},
  };
});
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);

let world: Mounted | null = null;
afterEach(async () => { await world?.unmount(); world = null; useEnemyStore.getState().clear(); });

/** one of his kind, with a rig to put things on */
async function foe(kind: EnemyKind, more: Partial<EnemyData> = {}) {
  await world?.unmount();
  useEnemyStore.getState().spawn(kind, 0, 0);
  const data = Object.assign(useEnemyStore.getState().enemies.at(-1)!, { ranged: false }, more), rig = bareRig(), onHorse = vi.fn();
  world = await mountScene(createElement(EnemyFigure, { data, clip: 'anim_r_restpose', cue: { n: 0, held: false }, ridePace: 0, rig, onReady: () => {}, onHorse }));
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
    right.traverse((o) => { if ((o as THREE.PointLight).isPointLight) lights.push(o); });
    expect([lights.length, left.children.length]).toEqual([1, 0]);
  });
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
