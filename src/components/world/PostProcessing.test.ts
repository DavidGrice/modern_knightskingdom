// The light round the marked foes goes over the finished picture.
import { createElement as h } from 'react';
import { expect, it, vi } from 'vitest';
import { useAppStore } from '@/game/store/appStore';
import { mountScene } from '@/testing/scene';
import { MarkOverlay } from './markOverlay';
import PostProcessing from './PostProcessing';

const done: unknown[] = [];
vi.mock('three/examples/jsm/postprocessing/EffectComposer.js', () => ({
  EffectComposer: class { addPass() {} setPixelRatio() {} setSize() {} dispose() {} render() { done.push('composed'); } },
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
