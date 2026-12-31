import { createElement, type ComponentProps } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { meshesOf } from '@/lib/meshesOf';
import { turned } from '@/lib/rig/clips';
import { standard, type Kind, type Plan } from '@/game/crafting/designs';
import type { Metal } from '@/game/crafting/materials';
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import { BURDENS } from '@/lib/rig/stances';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import LoadoutGear from './LoadoutGear';

vi.mock('@react-three/drei', () => { const strip = new THREE.Texture(); return { useTexture: () => strip }; });
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);
vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

let world: Mounted | null = null;
afterEach(async () => { await world?.unmount(); world = null; });

type Props = Omit<ComponentProps<typeof LoadoutGear>, 'rig'>;
const mount = async (props: Props, rig = bareRig()) => {
  await world?.unmount();
  world = await mountScene(createElement(LoadoutGear, { rig, ...props }));
  return rig;
};

/** the things hung on a joint or in a hand: the original's by their names, those laid of bricks as so many meshes */
const on = (joint: THREE.Object3D): (string | number)[] => {
  const names = joint.children.filter(({ name }) => !/^(joint|grip)_/.test(name)).flatMap(meshesOf).map(({ name }) => name);
  return names.some((name) => !name) ? [names.length] : names;
};
const hung = async (props: Props) => {
  const { joints: { head, body, hips }, grips: { left, right } } = await mount(props);
  return Object.fromEntries(Object.entries({ right, left, head, body, hips }).map(([where, joint]) => [where, on(joint)]).filter(([, things]) => things.length));
};
const FULL = { helmet: true, chestplate: 'forged', carrier: 'basket' } as const;
const WORN = { head: ['helmet', 'hood'], body: ['blued gilded'], hips: [1] };

describe('LoadoutGear', () => {
  it('hangs nothing until the rig is ready', async () => {
    world = await mountScene(createElement(LoadoutGear, { rig: null, loadout: 'sword_shield', gear: FULL }));
    expect(world.scene.children).toEqual([]);
  });

  it('a defender: the weapon of the loadout, a helmet, a plate and a carrier', async () => {
    expect(await hung({ loadout: 'sword_shield', gear: FULL })).toEqual({ right: ['sword'], left: ['lionshield'], ...WORN });
    expect(await hung({ loadout: 'halberd', gear: FULL })).toEqual({ right: ['halberd'], ...WORN });
    expect(await hung({ loadout: 'bow', gear: FULL })).toEqual({ right: ['crossbow', 'bolt'], ...WORN });
  });

  it("G-08 · a defender's tier is in the steel of the sword or the halberd it is of; none on the shield or a crossbow", async () => {
    expect(await hung({ loadout: 'sword_shield', tier: 'forged' })).toEqual({ right: ['blued sword'], left: ['lionshield'] });
    // (the last two rungs of a sword are the great sword)
    expect(await hung({ loadout: 'sword_shield', tier: 'crested' })).toEqual({ right: ['silver greatsword'], left: ['lionshield'] });
    expect(await hung({ loadout: 'halberd', tier: 'legendary' })).toEqual({ right: ['gold halberd'] });
    expect(await hung({ loadout: 'bow', tier: 'crested' })).toEqual({ right: ['crossbow', 'bolt'] });
  });

  it('a guard on his rounds has a torch at night in a hand that is free, held out before him, and its flame upright; none by day', async () => {
    const torchOf = (rig: ReturnType<typeof bareRig>) => rig.grips.left.getObjectByName('a torch in the hand');
    worldEnv.night = 1;
    expect(torchOf(await mount({ loadout: 'sword_shield', torch: true }))).toBeUndefined();
    expect(torchOf(await mount({ loadout: 'halberd' }))).toBeUndefined();
    const rig = bareRig(), carry = vi.spyOn(rig.animator, 'carry');
    await mount({ loadout: 'halberd', torch: true }, rig);
    expect(carry.mock.lastCall).toEqual([BURDENS.torch]);
    rig.joints.body.rotation.set(0.6, 1, 0.4);
    await world!.frames(2);
    rig.group.updateMatrixWorld(true);
    const flame = torchOf(rig)!.getObjectByName('shine')!.parent!;
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(flame.getWorldQuaternion(new THREE.Quaternion())).y).toBeCloseTo(1, 6);
    worldEnv.night = 0;
    await world!.frames(2);
    expect([torchOf(rig), carry.mock.lastCall]).toEqual([undefined, [null]]);
  });

  it('bare-handed with no loadout: an ordinary villager, or a defender not yet armed', async () => {
    expect(await hung({ gear: FULL })).toEqual(WORN);
    expect(await hung({})).toEqual({});
    expect(await hung({ gear: {} })).toEqual({});
  });

  it('each piece of armor on its own; a plate saved as `true` is iron', async () => {
    expect(await hung({ gear: { helmet: true } })).toEqual({ head: ['helmet', 'hood'] });
    const iron = await hung({ gear: { chestplate: 'iron' } });
    expect(await hung({ gear: { chestplate: true } })).toEqual(iron);
    expect(await hung({ gear: { chestplate: 'crested' } })).toEqual({ body: ['gold royal'] });
    expect(await hung({ gear: { carrier: 'cart' } })).toEqual({ hips: [3] });
  });

  it('is what he has himself, of whatever each piece was made', async () => {
    const his = (kind: Kind, plan: Plan, metal: Metal, at = 'v1', i = 0) => ({ ...standard(kind, plan), metal, id: `m${i}`, condition: 100, at });
    const all = { loadout: 'sword_shield', loadoutTier: 'forged', gear: { helmet: true, chestplate: 'forged' } } as const, armed = { ...all, tier: all.loadoutTier };
    useGameStore.setState({ villagers: ['v1', 'v2'].map((id) => ({ id, name: id, job: 'defender', ...all })), pieces: [
      his('sword', 'forged', 'gold', 'v1', 1), his('shield', 'base', 'black', 'v1', 2), his('helmet', 'base', 'silver', 'v1', 3), his('chestplate', 'forged', 'star', 'v1', 4), his('sword', 'forged', 'silver', 'v2', 5),
    ] });
    expect(await hung({ who: 'v1', ...armed })).toEqual({ right: ['gold sword'], left: ['black lionshield'], head: ['silver helmet', 'hood'], body: ['star gilded'] });
    // (somebody else has none of that, and nobody in particular has what the forge always makes)
    expect(await hung({ who: 'v2', ...armed })).toEqual({ right: ['silver sword'], left: ['lionshield'], head: ['helmet', 'hood'], body: ['blued gilded'] });
    expect(await hung(armed)).toMatchObject({ right: ['blued sword'], left: ['lionshield'] });
  });

  it('Tam: never a crossbow, never a carrier — whatever his record says', async () => {
    const tam = { crossbow: false, carrier: false }, { head, body } = WORN;
    expect(await hung({ ...tam, loadout: 'sword_shield', gear: FULL })).toEqual({ right: ['sword'], left: ['lionshield'], head, body });
    expect(await hung({ ...tam, loadout: 'halberd', gear: { carrier: 'cart' } })).toEqual({ right: ['halberd'] });
    expect(await hung({ ...tam, loadout: 'bow', gear: FULL })).toEqual({ head, body });
  });

  it('the arm with the shield is held out before him, and comes down when the shield is taken off', async () => {
    const rig = await mount({ loadout: 'sword_shield' });
    /** how far his left arm is from there */
    const off = (turn: THREE.Quaternion) => { rig.animator.update(0); return rig.joints.leftarm.quaternion.angleTo(turn); };
    expect(off(turned(BURDENS.lion.arm))).toBeLessThan(1e-3);
    await mount({ loadout: 'halberd' }, rig);
    expect(off(new THREE.Quaternion())).toBeLessThan(1e-3); // (as bareRig stands)
  });
});
