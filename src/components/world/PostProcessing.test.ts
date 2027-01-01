// The light round the marked foes goes over the finished picture.
import { createElement as h, Fragment } from 'react';
import { useThree } from '@react-three/fiber';
import { expect, it, vi } from 'vitest';
import { worldEnv } from '@/game/env';
import { useAppStore } from '@/game/store/appStore';
import { mountScene } from '@/testing/scene';
import { MarkOverlay } from './markOverlay';
import PostProcessing from './PostProcessing';

const done: unknown[] = [], passes: unknown[] = [], ratios: number[] = [];
vi.mock('three/examples/jsm/postprocessing/EffectComposer.js', () => ({
  EffectComposer: class { addPass(pass: unknown) { passes.push(pass); } setPixelRatio(ratio: number) { ratios.push(ratio); } setSize() {} dispose() {} render() { done.push('composed'); } },
}));

it.each(['performance', 'balanced'] as const)('draws the marks in every frame, after the world, with its camera: %s', async (graphicsQuality) => {
  done.length = 0;
  const draws = vi.spyOn(MarkOverlay.prototype, 'draw').mockImplementation((_, camera) => { done.push(camera); });
  // (where nothing is to be made of the picture, the renderer draws the world itself)
  useAppStore.setState(({ settings }) => ({ settings: { ...settings, graphicsQuality, aaMode: 'off' } }));
  const world = await mountScene(h(PostProcessing));
  vi.spyOn(world.gl, 'render').mockImplementation((scene) => { done.push(scene); });
  await world.frames(2);
  const drawn = graphicsQuality === 'balanced' ? 'composed' : world.scene;
  expect(done).toEqual([drawn, world.camera, drawn, world.camera]);
  await world.unmount();
  draws.mockRestore();
});

it('is wet in the rain, but not down in a mine', async () => {
  passes.length = 0;
  const draws = vi.spyOn(MarkOverlay.prototype, 'draw').mockImplementation(() => {});
  useAppStore.setState(({ settings }) => ({ settings: { ...settings, graphicsQuality: 'balanced', aaMode: 'off' } }));
  const world = await mountScene(h(PostProcessing)), wet = passes.map((pass) => (pass as { uniforms?: Record<string, { value: number }> }).uniforms?.rainAmount).find((amount) => amount)!;
  const look = async (under: number) => { Object.assign(worldEnv, { rain: 0.8, under }); await world.frames(1); return wet.value; };
  expect([await look(0), await look(0.5), await look(1), await look(0)]).toEqual([0.8, 0.4, 0, 0.8]);
  Object.assign(worldEnv, { rain: 0, under: 0 });
  await world.unmount();
  draws.mockRestore();
});

it('is made as fine as the quality has it, also when another is picked while the world stands', async () => {
  useAppStore.setState(({ settings }) => ({ settings: { ...settings, graphicsQuality: 'balanced', aaMode: 'off' } }));
  let finer = (_: number) => {}, now = 1;
  const Finer = () => { finer = useThree((s) => s.setDpr); return null; };
  const world = await mountScene(h(Fragment, null, h(PostProcessing), h(Finer)));
  Object.assign(world.gl, { getPixelRatio: () => now, setPixelRatio: (ratio: number) => { now = ratio; } });
  await world.change(() => finer(2.5));
  expect(ratios.at(-1)).toBe(2.5);
  await world.unmount();
});
