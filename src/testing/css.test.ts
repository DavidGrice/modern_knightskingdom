import { describe, expect, it } from 'vitest';
import { contrast, covers } from './css';

describe('covers', () => {
  it.each([
    [['.btn'], '.btn'],
    [['.btn'], '.page .btn.main:hover'],
    [['*'], '.page b'],
    [['.page *'], '.page .set small'],
    [['.set b'], '.page .set > div b'],
    [[':is(.btn, .tab):hover'], '.tab.on:hover'],
    [['.key:is(button)'], '.key:is(button):hover'],
    [['label:not(.on)'], 'label:hover'],
    [['*::before'], '.head::before'],
    [['.mast :is(small, h1)'], '.mast h1'],
    [['.bar'], '.bar:is(.stamina, .renown)'],
    [['.track', '.fill'], '.slider :is(.track, .fill)'],
  ])('%j is a rule for %s as well', (wide, narrow) => { expect(covers(wide, narrow)).toBe(true); });

  it.each([
    [[], '.btn'],
    [['.btn.main'], '.btn'],
    [['.btn'], '.btn b'],
    [['.set b'], '.page b'],
    [['.set .row b'], '.row .set b'],
    [['label:not(.on)'], 'label.on'],
    [['*'], '.head::before'],
    [['*::before'], '.head::after'],
    [['*::before'], '.head'],
    [['.mast :is(small, h1)'], '.mast b'],
    [['.bar.stamina', '.bar.vigour'], '.bar:is(.stamina, .renown)'],
  ])('%j is none for all of %s', (wide, narrow) => { expect(covers(wide, narrow)).toBe(false); });
});

describe('contrast', () => {
  it('is 21 between black and white, and 1 between two that are the same, whichever comes first', () => {
    expect([contrast('#000000', '#ffffff'), contrast('#ffffff', '#000000')]).toEqual([21, 21]);
    expect(contrast('#8a5010', '#8a5010')).toBe(1);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2); // (the usual example of a grey that is just too light)
  });
});
