import { createElement as h } from 'react';
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EMBLEM, doorShape } from '@/skins/view';
import { mountScene } from '@/testing/scene';
import { Framing } from './Hero';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);

/** the tallest thing on a head, over the ground (metres) */
const CREST = 1.9;

describe('the knight before the emblem', () => {
  it.each([[1600, 900, 16], [1024, 768, 14], [3440, 1440, 24], [844, 390, 16], [667, 375, 16], [390, 844, 16], [820, 1180, 16]])(
    'has the head before the emblem and stands on nothing one could see, in a window of %i x %i', async (width, height, rem) => {
      const shape = doorShape(width, height, rem), { unit, view, foot, fold } = shape;
      const { camera, unmount } = await mountScene(h(Framing, { shape }), { width: 900 * unit, height: foot * unit });
      camera.updateMatrixWorld();
      /** how far down on the cover a height over the ground is seen (units) */
      const down = (y: number) => ((1 - new Vector3(0, y, 0).project(camera).y) / 2) * foot;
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
});
