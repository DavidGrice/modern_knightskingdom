import { createElement, type ComponentProps } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { meshesOf } from '@/lib/meshesOf';
import { turned } from '@/lib/rig/clips';
import { BURDENS } from '@/lib/rig/stances';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import LoadoutGear from './LoadoutGear';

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
