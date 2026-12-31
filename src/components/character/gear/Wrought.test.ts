// A weapon as it was made, in a hand or in a window: its own shape, with every jewel that is in it.
import { createElement as h, useState } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { standard, type Design } from '@/game/crafting/designs';
import { OF_STONE, type Jewel } from '@/game/crafting/jewels';
import { BLADE_LIGHTS } from '@/game/data/lights';
import { frameOf, middleOf } from '@/lib/rig/blades';
import { surgeAt, temperNow, temperOf } from '@/lib/rig/quenched';
import { ELEMENTS } from '@/lib/rig/tempers';
import { mountScene, type Mounted } from '@/testing/scene';
import Wrought from './Wrought';

const lacking = new Set<string>(), drawn = () => {};
/** what the weapon's own file waits for */
let comes = Promise.resolve();
/** ...and what a jewel does */
let slow = Promise.resolve();
vi.mock('@/lib/rig/moulds', async () => {
  const { moulds } = await import('@/testing/scene');
  return { ...moulds, loadMould: async (made: { mould: string }) => { await comes; return moulds.loadMould(made); } };
});
vi.mock('@/lib/rig/seats', () => ({
  loadSet: async ({ mould, seat, cut, colour }: Record<string, string>) => {
    await slow;
    if (lacking.has(colour)) throw new Error('no such file');
    return Object.assign(new THREE.Mesh(), { name: `${cut} ${colour} in ${mould} ${seat}` });
  },
}));
vi.mock('@/lib/rig/blades', async (original) => ({
  ...(await original<object>()),
  loadBlade: async (mould: string) => {
    await comes;
    return Object.fromEntries(['face', 'air', 'motes'].map((part) => [part, Object.assign(new THREE.BufferGeometry(), { name: `${part} of a ${mould}` })]));
  },
}));
vi.mock('@/components/world/Shine', () => ({ default: ({ position, ...userData }: { position: [number, number, number] }) => h('object3D', { name: 'shine', position, userData }) }));
vi.mock('./Bow', () => ({ default: ({ element }: { element?: string }) => h('mesh', { name: 'bow', userData: { element } }) }));

const RUBY: Jewel = { stone: 'ruby', cut: 'clear' }, DIAMOND: Jewel = { stone: 'diamond', cut: 'perfect' };
const ROYAL: Design = { ...standard('sword', 'legendary'), jewels: [RUBY, DIAMOND] };
let world: Mounted | null = null;
afterEach(async () => { await world?.unmount(); world = null; lacking.clear(); comes = Promise.resolve(); vi.restoreAllMocks(); });
const shown = () => {
  const names: string[] = [];
  world!.scene.traverse((o) => { if (o instanceof THREE.Mesh) names.push(o.name); });
  return names.sort();
};
const show = async (design: Design) => {
  world = await mountScene(h(Wrought, { design, mesh: { onAfterRender: drawn } }));
  await world.frames(2);
  return shown();
};

describe('a weapon with jewels in it', () => {
  it('shows each in its own seat, cut as it is and in its colour', async () => {
    expect(await show(ROYAL)).toEqual([
      `clear ${OF_STONE.ruby.colour} in greatsword 0`, 'gold greatsword', `perfect ${OF_STONE.diamond.colour} in greatsword 1`,
    ]);
    // what is told the weapon, how it is drawn, is told them all
    world!.scene.traverse((o) => { if (o instanceof THREE.Mesh) expect(o.onAfterRender).toBe(drawn); });
  });

  it('shows them in a longbow and a crossbow too', async () => {
    expect(await show({ ...standard('longbow', 'base'), jewels: [RUBY] })).toEqual(['bow', `clear ${OF_STONE.ruby.colour} in bow 0`]);
    await world!.unmount();
    expect(await show({ ...standard('crossbow', 'base'), jewels: [RUBY] })).toEqual(['bolt', `clear ${OF_STONE.ruby.colour} in crossbow 0`, 'crossbow']);
  });

  it('shows them as they are now when somebody sets others into it', async () => {
    let make: (design: Design) => void = () => {};
    function Bench() {
      const [design, set] = useState(ROYAL);
      make = set;
      return h(Wrought, { design });
    }
    world = await mountScene(h(Bench));
    await world.frames(2);
    const became = async (jewels: Jewel[], plan: Design['plan'] = 'legendary') => {
      await world!.change(() => make({ ...ROYAL, plan, metal: 'gold', jewels }));
      await world!.frames(2);
      return shown().filter((name) => name.includes(' in '));
    };
    const { ruby, diamond } = OF_STONE;
    expect(await became([{ ...RUBY, cut: 'flawed' }, DIAMOND])).toEqual([`flawed ${ruby.colour} in greatsword 0`, `perfect ${diamond.colour} in greatsword 1`]);
    expect((await became([{ ...DIAMOND, cut: 'flawed' }, DIAMOND]))[0]).toBe(`flawed ${diamond.colour} in greatsword 0`);
    expect(await became([DIAMOND, DIAMOND])).toEqual([`perfect ${diamond.colour} in greatsword 0`, `perfect ${diamond.colour} in greatsword 1`]);
    expect(await became([DIAMOND])).toEqual([`perfect ${diamond.colour} in greatsword 0`]);
    // (of another drawing it has other seats, and is not seen with those of the one before)
    let come = () => {};
    slow = new Promise((done) => { come = done; });
    expect(await became([DIAMOND], 'base')).toEqual([]);
    come();
    await world.frames(2);
    expect(shown().filter((name) => name.includes(' in '))).toEqual([`perfect ${diamond.colour} in sword 0`]);
    // two in one go: the first does not come after the second, however long it takes
    slow = new Promise((done) => { come = done; });
    await world.change(() => make({ ...ROYAL, jewels: [RUBY] }));
    slow = Promise.resolve();
    expect(await became([DIAMOND])).toEqual([`perfect ${diamond.colour} in greatsword 0`]);
    come();
    await world.frames(2);
    expect(shown().filter((name) => name.includes(' in '))).toEqual([`perfect ${diamond.colour} in greatsword 0`]);
  });

  it('never shows them without the weapon, however long that takes, or if it does not come at all', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let come = () => {}, fail = () => {};
    comes = new Promise((done) => { come = done; });
    expect(await show(ROYAL)).toEqual([]);
    come();
    await world!.frames(2);
    expect(shown()).toHaveLength(3);
    await world!.unmount();
    comes = new Promise((_, no) => { fail = () => no(new Error('no connection')); });
    expect(await show(ROYAL)).toEqual([]);
    fail();
    await world!.frames(2);
    expect(shown()).toEqual([]);
  });

  it('is there without them when their file is not', async () => {
    lacking.add(OF_STONE.ruby.colour);
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await show(ROYAL)).toEqual(['gold greatsword', `perfect ${OF_STONE.diamond.colour} in greatsword 1`]);
    expect(said).toHaveBeenCalledWith('no clear ruby for a greatsword:', expect.any(Error));
  });
});

describe('a blade with an element in it', () => {
  /** what is drawn over the weapon, and with what */
  const over = () => {
    const all: THREE.Mesh[] = [];
    world!.scene.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry.name) all.push(o); });
    return all;
  };
  const lights = () => world!.scene.getObjectsByProperty('name', 'shine').map(({ userData }) => userData.light);

  it('has it drawn over the metal, in the air round it and flying off it, each thing with its own', async () => {
    for (const element of ELEMENTS) {
      await show({ ...standard('halberd', 'base'), element });
      const { face, air, motes } = temperOf(element);
      expect(over().map(({ geometry, material }) => [geometry.name, material])).toEqual([['face of a halberd', face], ['air of a halberd', air], ['motes of a halberd', motes]]);
      for (const it of over()) expect([it.onAfterRender, it.castShadow]).toEqual([drawn, false]);
      await world!.unmount();
    }
  });

  it('shines with its colour from the middle of the blade, whatever else is in the weapon; without one it does not shine', async () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    await show(ROYAL);
    expect([lights(), over()]).toEqual([[], []]);
    await world!.unmount();
    for (const element of ELEMENTS) {
      await show({ ...ROYAL, element });
      expect(lights()).toEqual([BLADE_LIGHTS[element]]);
      expect(world!.scene.getObjectByName('shine')!.position.toArray()).toEqual(middleOf('greatsword'));
      expect(shown()).toContain('gold greatsword');
      const { share } = world!.scene.getObjectByName('shine')!.userData;
      vi.spyOn(performance, 'now').mockReturnValue(4321);
      // (that of lightning goes as the lightning on the blade does)
      expect(share?.()).toBe(element === 'lightning' ? surgeAt(temperNow()) : undefined);
      vi.restoreAllMocks();
      await world!.unmount();
    }
    vi.unstubAllGlobals();
  });

  it('has it in the head of the bolt that is on a crossbow, and in none when there is no bolt; a bow has it in its arrow', async () => {
    const crossbow = { ...standard('crossbow', 'base'), element: 'frost' } as const, { face, air, motes } = temperOf('frost');
    await show(crossbow);
    expect(over().map(({ geometry, material }) => [geometry.name, material])).toEqual([['face of a bolt', face], ['air of a bolt', air], ['motes of a bolt', motes]]);
    expect(lights()).toEqual([BLADE_LIGHTS.frost]);
    // (the light comes from the head of it, and that lies ahead of the hand)
    const at = world!.scene.getObjectByName('shine')!.getWorldPosition(new THREE.Vector3());
    expect(at.toArray()).toEqual(frameOf('bolt').position!.toArray().map((n) => expect.closeTo(n, 6)));
    await world!.unmount();
    world = await mountScene(h(Wrought, { design: crossbow, loaded: false }));
    await world.frames(2);
    expect([over(), lights()]).toEqual([[], []]);
    await world.unmount();
    await show({ ...standard('longbow', 'base'), element: 'frost' });
    expect([world!.scene.getObjectByName('bow')!.userData.element, over()]).toEqual(['frost', []]);
  });

  it('shines in the colour of what is in it, and throws no shadow; light the furthest, and the dark only takes light away', () => {
    expect(ELEMENTS.map((element) => [element, BLADE_LIGHTS[element].colour])).toEqual([['flame', '#ff3a1a'], ['frost', '#9fdcff'], ['lightning', '#4aa8ff'], ['venom', '#4dff3a'], ['light', '#fff3c8'], ['dark', '#000']]);
    for (const element of ELEMENTS) {
      const { bright, reach, dark = 0, shadows } = BLADE_LIGHTS[element];
      expect([bright > 1, dark > 0.5, reach > 7, shadows], element).toEqual([element !== 'dark', element === 'dark', element === 'light', false]);
    }
  });

  it('of another drawing has another blade, and is never seen with that of the one before', async () => {
    let make: (design: Design) => void = () => {};
    function Bench() {
      const [design, set] = useState<Design>({ ...ROYAL, element: 'flame' });
      make = set;
      return h(Wrought, { design });
    }
    world = await mountScene(h(Bench));
    await world.frames(2);
    expect(over()).toHaveLength(3);
    let come = () => {};
    comes = new Promise((done) => { come = done; });
    await world.change(() => make({ ...ROYAL, plan: 'base', jewels: [], element: 'flame' }));
    expect([over(), lights()]).toEqual([[], []]);
    come();
    await world.frames(2);
    expect(over().map(({ geometry }) => geometry.name)).toEqual(['face of a sword', 'air of a sword', 'motes of a sword']);
    // (of another element it has the same one, at once)
    await world.change(() => make({ ...ROYAL, plan: 'base', jewels: [], element: 'dark' }));
    expect([over().map(({ material }) => material), lights()]).toEqual([Object.values(temperOf('dark')), [BLADE_LIGHTS.dark]]);
  });
});
