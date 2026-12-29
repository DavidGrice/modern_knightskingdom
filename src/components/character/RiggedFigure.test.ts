import { createElement, type ComponentProps } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GRAPHICS_PROFILES } from '@/game/graphicsProfiles';
import { playerState } from '@/game/playerState';
import { useAppStore } from '@/game/store/appStore';
import type { CharacterConfig } from '@/game/types';
import { assembleRiggedMinifig, type RiggedMinifig } from '@/lib/minifigRig';
import { turned } from '@/lib/rig/clips';
import { HANDS_UP } from '@/lib/rig/stances';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import RiggedFigure from './RiggedFigure';

vi.mock('@/lib/minifigRig', async (original) => ({ ...(await original<object>()), assembleRiggedMinifig: vi.fn() }));

const LEO: CharacterConfig = { name: 'Leo', headDonor: 'leo', bodyDonor: 'leo', armColor: 1, handColor: 2, legColor: 3, hipColor: 4 };
/** the figures put together so far, by their heads; and what each has been told to play */
const made: { head: string; rig: RiggedMinifig }[] = [];
const played = ({ animator }: RiggedMinifig) => vi.mocked(animator.play).mock.calls;

let world: Mounted | null = null;
beforeEach(() => {
  made.length = 0;
  vi.mocked(assembleRiggedMinifig).mockImplementation(async ({ headDonor }) => {
    const rig = bareRig();
    vi.spyOn(rig.animator, 'play').mockResolvedValue();
    made.push({ head: headDonor, rig });
    return rig;
  });
  useAppStore.setState((s) => ({ settings: { ...s.settings, graphicsQuality: 'balanced' } }));
  Object.assign(playerState, { x: 0, y: 0, z: 0 });
});
afterEach(async () => { await world?.unmount(); world = null; vi.clearAllMocks(); });

type Props = ComponentProps<typeof RiggedFigure>;
/** a figure somewhere in the world, whose props can be changed */
async function stand(props: Partial<Props> = {}, at: [x: number, y: number, z: number] = [0, 0, 0]) {
  let set!: (more: Partial<Props>) => void;
  const { useState } = await import('react');
  function Owner() {
    const [own, setOwn] = useState<Props>({ config: LEO, clip: 'anim_c_walk', ...props });
    set = (more) => setOwn((was) => ({ ...was, ...more }));
    return createElement('group', { position: at }, createElement(RiggedFigure, own));
  }
  world = await mountScene(createElement(Owner));
  return { change: (more: Partial<Props>) => world!.change(() => set(more)), shown: () => world!.scene.children[0].children };
}

describe('a figure drawn', () => {
  it('is the one of its look, and another when that changes: not when only its name does', async () => {
    const { change, shown } = await stand();
    expect(made).toMatchObject([{ head: 'leo' }]);
    expect(shown()).toEqual([made[0].rig.group]);
    await change({ config: { ...LEO, name: 'King Leo' } });
    expect(made).toHaveLength(1);
    await change({ config: { ...LEO, headDonor: 'weezil' } });
    expect(made.map(({ head }) => head)).toEqual(['leo', 'weezil']);
    expect(shown()).toEqual([made[1].rig.group]);
  });

  it('is not the one of a look it had before, however late that one comes', async () => {
    const late: (() => void)[] = [];
    vi.mocked(assembleRiggedMinifig).mockImplementationOnce(() => new Promise((resolve) => { late.push(() => resolve(bareRig())); }));
    const { change, shown } = await stand();
    await change({ config: { ...LEO, headDonor: 'weezil' } });
    await world!.change(() => late[0]());
    expect(shown()).toEqual([made[0].rig.group]);
    expect(made[0].head).toBe('weezil');
  });

  it('is handed to its owner before it is first drawn, and again when it is another', async () => {
    const onReady = vi.fn();
    const { change } = await stand({ onReady });
    expect(onReady.mock.calls).toEqual([[made[0].rig]]);
    await change({ config: { ...LEO, handColor: 9 } });
    expect(onReady.mock.calls.at(-1)).toEqual([made[1].rig]);
  });

  it('plays what it is told, once more on a new cue, and says when that is over', async () => {
    const onClipEnd = vi.fn();
    const { change } = await stand({ onClipEnd });
    await change({ clip: 'anim_g_swordswish', loop: false, timeScale: 2, cue: 1, from: 28 });
    await change({ cue: 2 });
    const calls = played(made[0].rig);
    expect(calls.map(([clip, opts]) => [clip, opts?.loop, opts?.timeScale, opts?.cue, opts?.from])).toEqual([
      ['anim_c_walk', true, 1, undefined, 0], ['anim_g_swordswish', false, 2, 1, 28], ['anim_g_swordswish', false, 2, 2, 28],
    ]);
    calls.at(-1)![1]!.onEnd!();
    expect(onClipEnd).toHaveBeenCalledTimes(1);
  });

  it('holds some of its limbs in a way of their own as long as it is told to', async () => {
    const { change } = await stand({ stance: HANDS_UP });
    const { joints: { leftarm } } = made[0].rig, off = (there: THREE.Quaternion) => leftarm.quaternion.angleTo(there);
    await world!.frames(1);
    expect(off(turned(HANDS_UP.leftarm!))).toBeLessThan(1e-3);
    await change({ stance: null });
    await world!.frames(1);
    expect(off(new THREE.Quaternion())).toBeLessThan(1e-3);
  });

  it('goes on as it was when it puts on another look, before it is first drawn in it', async () => {
    const seen: string[] = [];
    const { change } = await stand({ stance: HANDS_UP, onReady: ({ joints: { leftarm } }) => {
      seen.push(leftarm.quaternion.angleTo(turned(HANDS_UP.leftarm!)) < 1e-3 ? 'hands up' : 'at rest');
    } });
    await world!.frames(1);
    await change({ config: { ...LEO, armColor: 7 } });
    await change({ config: { ...LEO, armColor: 8 } });
    expect(seen).toEqual(['at rest', 'hands up', 'hands up']);
  });

  it('is left out of the picture far from the player where the quality says so, unless it must be found', async () => {
    const reach = GRAPHICS_PROFILES.performance.characterLodDistance!;
    const seen: boolean[] = [];
    for (const [quality, lodExempt] of [['balanced', false], ['performance', false], ['performance', true], ['performance', () => true], ['performance', () => false]] as const) {
      await world?.unmount();
      made.length = 0;
      useAppStore.setState((s) => ({ settings: { ...s.settings, graphicsQuality: quality } }));
      await stand({ lodExempt }, [reach + 5, 0, 0]);
      await world!.frames(20);
      seen.push(made[0].rig.group.visible);
    }
    expect(seen).toEqual([true, false, true, true, false]);
    // …which it asks anew all the time, and not only as it is rendered
    let sought = false;
    await world!.unmount();
    made.length = 0;
    await stand({ lodExempt: () => sought }, [reach + 5, 0, 0]);
    const shown: boolean[] = [];
    for (sought of [false, true, false]) {
      await world!.frames(20);
      shown.push(made[0].rig.group.visible);
    }
    expect(shown).toEqual([false, true, false]);
    // and is back as the player comes nearer
    await world!.unmount();
    made.length = 0;
    await stand({}, [reach + 5, 0, 0]);
    await world!.frames(20);
    expect(made[0].rig.group.visible).toBe(false);
    playerState.x = 10;
    await world!.frames(20);
    expect(made[0].rig.group.visible).toBe(true);
  });
});
