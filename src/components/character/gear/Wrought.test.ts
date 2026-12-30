// A weapon as it was made, in a hand or in a window: its own shape, with every jewel that is in it.
import { createElement as h, useState } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { standard, type Design } from '@/game/crafting/designs';
import { OF_STONE, type Jewel } from '@/game/crafting/jewels';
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
vi.mock('./Bow', () => ({ default: () => h('mesh', { name: 'bow' }) }));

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
