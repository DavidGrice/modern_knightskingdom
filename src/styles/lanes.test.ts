import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { laneOf } from '@/components/ui/UiTheme';
import { SKINS } from '@/skins/rows';
import { isOrnament, PLACES, readCss } from '@/testing/css';

const DIR = new URL('./', import.meta.url);

/** Every rule of the old stylesheets that is there for a lane, those inside `@media` too. */
const lanes = readdirSync(DIR).filter((file) => file.endsWith('.css')).flatMap((file) => readCss(new URL(file, DIR)))
  .filter(({ selectors }) => selectors.some((selector) => selector.includes('data-kk-lane')));

describe('the interface styles ("lanes")', () => {
  it('repaint a window and never move it', () => {
    expect(lanes.length).toBeGreaterThan(30); // the rules were found at all
    const moves = lanes.filter(({ selectors }) => !selectors.every(isOrnament))
      .flatMap(({ selectors, says }) => says.filter(([what]) => PLACES.test(what)).map(([what]) => `${selectors} { ${what} }`));
    expect(moves).toEqual([]);
  });

  it('are the four one can choose, and each one paints the windows, the build list and the pieces of the HUD', () => {
    for (const { id, open } of SKINS) {
      const lane = laneOf(id);
      if (open) expect(lane).toBe(id); // (one that is not open yet is shown in the first of them)
      for (const what of ['.game-panel', '.build-menu', '.rank-badge']) {
        const painted = lanes.some(({ selectors, says }) => selectors.includes(`:root[data-kk-lane='${lane}'] ${what}`) && says.some(([property]) => property === 'background'));
        expect(painted, `${lane} ${what}`).toBe(true);
      }
    }
  });
});
