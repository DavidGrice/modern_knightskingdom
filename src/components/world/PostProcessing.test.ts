// The light round the marked foes goes over the finished picture.
import { createElement as h } from 'react';
import { expect, it, vi } from 'vitest';
import { useAppStore } from '@/game/store/appStore';
import { mountScene } from '@/testing/scene';
import { MarkOverlay } from './markOverlay';
import PostProcessing from './PostProcessing';

it('draws the marks in every frame, after the world, with its camera', async () => {
  const done: unknown[] = [];
  const draws = vi.spyOn(MarkOverlay.prototype, 'draw').mockImplementation((_, camera) => { done.push(camera); });
  // (with nothing to be made of the picture, the renderer draws the world itself)
  useAppStore.setState(({ settings }) => ({ settings: { ...settings, graphicsQuality: 'performance', aaMode: 'off' } }));
  const world = await mountScene(h(PostProcessing));
  vi.spyOn(world.gl, 'render').mockImplementation((scene) => { done.push(scene); });
  await world.frames(2);
  expect(done).toEqual([world.scene, world.camera, world.scene, world.camera]);
  await world.unmount();
  draws.mockRestore();
});
