import { createElement as h, useLayoutEffect } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { type PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { EMBLEM, doorShape } from '@/skins/view';
import { bareRig } from '@/testing/figure';
import { mountScene } from '@/testing/scene';
import Hero, { Figure, Framing } from './Hero';
import { RAISED, RICHARD, type Knight } from './knight';
import { turntable } from './turntable';

interface Plays { clip: string; loop?: boolean; cue?: number; stance: unknown; onClipEnd?: () => void; onReady: (rig: RiggedMinifig) => void }
const { shown } = vi.hoisted(() => ({ shown: {} as { rig: RiggedMinifig; plays: Plays; frameloop?: string } }));
vi.mock('@react-three/fiber', async (original) => ({
  ...(await original<object>()),
  Canvas: ({ frameloop }: { frameloop?: string }) => { shown.frameloop = frameloop; return null; },
}));
vi.mock('../character/RiggedFigure', () => ({
  default: (plays: Plays) => {
    shown.plays = plays;
    useLayoutEffect(() => { plays.onReady(shown.rig); }, []);
    return null;
  },
  useIdleFidget: () => ({ clip: 'anim_r_restpose', loop: true, onClipEnd: () => undefined }),
}));
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);

const ears = new Map<string, (e: unknown) => void>();
/** whoever sees them wants as little movement as can be */
let calm: boolean;
beforeEach(() => {
  calm = false;
  ears.clear();
  turntable.turn = 0;
  vi.stubGlobal('window', {
    innerWidth: 1000, matchMedia: () => ({ matches: calm }),
    addEventListener: (what: string, ear: (e: unknown) => void) => ears.set(what, ear), removeEventListener: (what: string) => ears.delete(what),
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

/** the tallest thing on a head, over the ground (metres), and the highest hat there is */
const CREST = 1.9, HAT = 2.33;
/** how far down in a picture so many units high a height over the ground is seen (units) */
const seen = (camera: PerspectiveCamera, units: number) => (y: number) => ((1 - new Vector3(0, y, 0).project(camera).y) / 2) * units;

describe('the knight before the emblem', () => {
  it.each([[1600, 900, 16], [1024, 768, 14], [3440, 1440, 24], [844, 390, 16], [667, 375, 16], [390, 844, 16], [820, 1180, 16]])(
    'has the head before the emblem and stands on nothing one could see, in a window of %i x %i', async (width, height, rem) => {
      const shape = doorShape(width, height, rem), { unit, view, foot, fold } = shape;
      const { camera, unmount } = await mountScene(h(Framing, { shape }), { width: 900 * unit, height: foot * unit });
      camera.updateMatrixWorld();
      const down = seen(camera, foot);
      expect(view.cy - down(CREST)).toBeGreaterThan(EMBLEM * .4);
      expect(view.cy - down(CREST)).toBeLessThan(EMBLEM * .55);
      expect(down(0)).toBeGreaterThan(fold === 'tall' ? foot : view.h + 10);
      if (fold !== 'tall') expect(down(0)).toBeLessThan(view.h + 60); // (nor cut off higher than it has to be)
      const metre = (down(0) - down(1)) / EMBLEM; // (as large before the emblem as they are on the sheet of 1600 x 900, or about)
      expect(metre).toBeGreaterThan(fold === 'tall' ? .97 : .8);
      expect(metre).toBeLessThan(fold === 'tall' ? 1.03 : 1.35);
      await unmount();
    },
  );

  const STAGES = [[390, 844, 0], [390, 844, 59], [320, 568, 0], [820, 1180, 0], [844, 390, 0], [568, 320, 0]];

  it.each(STAGES)('is seen from hat to feet on a stage, in a window of %i x %i with a notch of %i', async (width, height, notch) => {
    const shape = doorShape(width, height, 16, notch, true), { unit, foot, over, fold } = shape, room = foot * unit - over;
    const { camera, unmount } = await mountScene(h(Framing, { shape }), { width: 900 * unit, height: foot * unit });
    camera.updateMatrixWorld();
    const down = seen(camera, foot * unit);
    expect(down(HAT)).toBeGreaterThan(over);
    expect(down(HAT)).toBeLessThan(over + room * .05); // (nor smaller than they have to be)
    // on the edge of the window about them, or a little under that of a low one
    expect(down(0) - foot * unit).toBeGreaterThan(fold === 'tall' ? -3 : 5);
    expect(down(0) - foot * unit).toBeLessThan(fold === 'tall' ? 0 : 10);
    await unmount();
  });

  it.each(STAGES)('comes nearer on a stage of %i x %i with a notch of %i when their face matters: from the hips up', async (width, height, notch) => {
    const shape = doorShape(width, height, 16, notch, true), { unit, foot, over } = shape;
    const stands = create(() => ({ near: false }));
    const Stands = () => h(Framing, { shape, near: stands((s) => s.near) });
    const { camera, change, frames, unmount } = await mountScene(h(Stands), { width: 900 * unit, height: foot * unit });
    camera.updateMatrixWorld();
    const down = seen(camera, foot * unit), far = down(0) - down(1);
    await change(() => stands.setState({ near: true }));
    await frames(4, 1 / 16);
    expect((down(0) - down(1)) / far).toBeGreaterThan(1.05); // (on the way)
    expect((down(0) - down(1)) / far).toBeLessThan(1.35);
    await frames(8, 1 / 16);
    expect((down(0) - down(1)) / far).toBeCloseTo(2.4 / 1.65, 1);
    expect(down(HAT)).toBeGreaterThan(over);
    expect(Math.abs(down(.75) - foot * unit)).toBeLessThan(12);
    await change(() => stands.setState({ near: false }));
    await frames(12, 1 / 16);
    expect((down(0) - down(1)) / far).toBeCloseTo(1, 9);
    // at once, for whoever does not like things that move
    calm = true;
    await change(() => stands.setState({ near: true }));
    await frames(1, 1 / 60);
    expect((down(0) - down(1)) / far).toBeCloseTo(2.4 / 1.65, 1);
    await unmount();
  });

  it('stays as far off as they are where there is no stage for them', async () => {
    const at = async (near: boolean) => {
      const { camera, frames, unmount } = await mountScene(h(Framing, { shape: doorShape(1600, 900, 16, 0, true), near }), { width: 900, height: 900 });
      await frames(30);
      await unmount();
      return camera.projectionMatrix.toArray();
    };
    expect(await at(true)).toEqual(await at(false));
  });
});

describe('what the knight does', () => {
  const stands = create<{ knight: Knight }>(() => ({ knight: RICHARD }));
  const On = () => h(Figure, { knight: stands((s) => s.knight), onStage });
  const onStage = vi.fn();
  /** what they play and how they hold themselves */
  const now = () => shown.plays;
  async function met(knight: Partial<Knight> = {}) {
    stands.setState({ knight: { ...RICHARD, ...knight } });
    const rig = shown.rig = bareRig();
    onStage.mockClear();
    const { scene: { children: [holder] }, frames, change, unmount } = await mountScene(h(On));
    return {
      rig, frames, unmount,
      change: (more: Partial<Knight>) => change(() => stands.setState(({ knight: was }) => ({ knight: { ...was, ...more } }))),
      /** what they play has come to its end */
      over: () => change(() => now().onClipEnd!()),
      /** which way they stand just now */
      stands: () => holder.rotation.y,
      /** which way they look, once they have come to rest */
      looks: async () => { await frames(120); return { turn: holder.rotation.y, glance: rig.animator.glance }; },
    };
  }

  it('is shown once they are put together, with what they have on them', async () => {
    const { rig, unmount } = await met();
    expect(onStage).toHaveBeenCalledOnce();
    expect(rig.group.getObjectByName('sword')).toBeTruthy();
    expect(rig.group.getObjectByName('lionshield')).toBeTruthy();
    await unmount();
  });

  it('stands half turned, looks back at whoever sees them, and after the pointer', async () => {
    const { looks, unmount } = await met();
    const plain = await looks();
    expect([plain.turn, plain.glance]).toEqual([expect.closeTo(.34, 6), expect.closeTo(-.42, 6)]);
    ears.get('pointermove')!({ clientX: 1000 });
    const right = await looks();
    ears.get('pointermove')!({ clientX: 0 });
    const left = await looks();
    expect(right.turn - plain.turn).toBeCloseTo(.08, 4);
    expect(right.glance - plain.glance).toBeCloseTo(.5, 4); // (the head the more)
    expect([left.turn - plain.turn, left.glance - plain.glance]).toEqual([expect.closeTo(-.08, 4), expect.closeTo(-.5, 4)]);
    await unmount();
    expect(ears.size).toBe(0);

    calm = true;
    const still = await met();
    expect(ears.has('pointermove')).toBe(false);
    await still.unmount();
  });

  it('turns round with the stage, and looks at whoever sees them as far as a neck goes', async () => {
    const { looks, stands, frames, unmount } = await met();
    const plain = await looks();
    turntable.turn = -.6;
    await frames(1, 1 / 60);
    expect(stands() - plain.turn).toBeLessThan(-.05); // (they go after the hand that turns them, not in one jump)
    expect(stands() - plain.turn).toBeGreaterThan(-.3);
    const one = await looks();
    expect(one.turn - plain.turn).toBeCloseTo(-.6, 6);
    expect(one.glance).toBeCloseTo(-.42 + .6, 6); // (the head goes the other way about: they look where they looked)
    turntable.turn = Math.PI; // (their back)
    expect(await looks()).toEqual({ turn: expect.closeTo(.34 + Math.PI, 6), glance: expect.closeTo(0, 6) });
    turntable.turn = 2 * Math.PI; // (once round: they look at one again)
    expect(await looks()).toEqual({ turn: expect.closeTo(.34 + 2 * Math.PI, 6), glance: expect.closeTo(-.42, 6) });
    await unmount();
  });

  it('stands about, walks when asked to, and holds what they have up all the while', async () => {
    const { change, unmount } = await met({ weapon: 'halberd' });
    expect(now()).toMatchObject({ clip: 'anim_r_restpose', stance: RAISED.halberd });
    await change({ walks: true });
    expect(now()).toMatchObject({ clip: 'anim_c_walk', stance: RAISED.halberd });
    expect(now().loop).not.toBe(false);
    await change({ walks: false, weapon: 'axe' });
    expect(now()).toMatchObject({ clip: 'anim_r_restpose', stance: RAISED.axe });
    await unmount();
  });

  it('swings what is in their hand once for every time they are asked to, and then goes on as before', async () => {
    const { change, over, unmount } = await met({ weapon: 'axe', walks: true, swings: 0 });
    for (const swings of [1, 2]) {
      await change({ swings });
      expect(now()).toMatchObject({ clip: 'anim_g_swordswish', loop: false, cue: swings, stance: null });
      await change({}); // (something else about them has changed: no other blow)
      expect(now()).toMatchObject({ clip: 'anim_g_swordswish', cue: swings });
      await over();
      expect(now()).toMatchObject({ clip: 'anim_c_walk', stance: RAISED.axe });
    }
    // whoever holds nothing to swing goes on as before, and what they take up next they swing once more
    await change({ swings: 0 });
    expect(now()).toMatchObject({ clip: 'anim_c_walk' });
    await change({ swings: 1 });
    expect(now()).toMatchObject({ clip: 'anim_g_swordswish', cue: 1 });
    await unmount();
  });

  it('is not drawn while nobody sees them', () => {
    for (const [rests, frameloop] of [[true, 'never'], [false, 'always']] as const) {
      renderToStaticMarkup(h(Hero, { knight: RICHARD, light: { above: '', below: '', front: '', left: '', right: '' }, shape: doorShape(1600, 900, 16), rests }));
      expect(shown.frameloop).toBe(frameloop);
    }
  });
});
