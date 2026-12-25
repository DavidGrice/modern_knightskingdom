import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = new URL('./', import.meta.url);

/** What says where a thing stands or how large it is. */
const PLACES = /^(position|inset|top|right|bottom|left|z-index|transform|translate|scale|display|float|order|(min-|max-)?(width|height)|(margin|padding|grid|flex|gap|overflow|align|justify|place)(-.*)?)$/;

/** Every rule of the stylesheets that is there for a lane, those inside `@media` too. */
const lanes = readdirSync(DIR).filter((file) => file.endsWith('.css')).flatMap((file) => {
  const css = readFileSync(new URL(file, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim().replace(/\s+/g, ' '),
    says: body.split(';').map((line) => line.split(':')[0].trim()).filter(Boolean),
  }));
}).filter(({ selector }) => selector.includes('data-kk-lane'));

describe('the interface styles ("lanes")', () => {
  it('repaint a window and never move it', () => {
    expect(lanes.length).toBeGreaterThan(30); // the rules were found at all
    const moves = lanes
      .filter(({ selector }) => !/::(before|after)/.test(selector)) // what a lane adds itself has to be put somewhere
      .flatMap(({ selector, says }) => says.filter((what) => PLACES.test(what)).map((what) => `${selector} { ${what} }`));
    expect(moves).toEqual([]);
  });

  it('are the four one can choose, and each one paints the windows, the build list and the pieces of the HUD', () => {
    for (const lane of ['metal', 'chrome', 'glass', 'leather']) {
      for (const what of ['.game-panel', '.build-menu', '.rank-badge']) {
        const painted = lanes.some(({ selector, says }) => says.includes('background')
          && selector.split(',').some((one) => one.trim() === `:root[data-kk-lane='${lane}'] ${what}`));
        expect(painted, `${lane} ${what}`).toBe(true);
      }
    }
  });
});
