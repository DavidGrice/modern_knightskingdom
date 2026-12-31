// Where one looks on the large map from one picture to the next.
import { beforeEach, describe, expect, it } from 'vitest';
import { gaze, type Gaze } from './gaze';
import type { Table } from './look';

const LAND = { minX: -400, maxX: 400, minZ: -300, maxZ: 300 };
/** at a pixel to a metre all of it is there; then come 1.6, 2.56, 4.1, 6.55 and 10.49 */
const table = (changes: Partial<Table> = {}): Table => ({ wide: 800, high: 600, pixel: 1, land: LAND, ...changes });
const STEPS = [1, 1.6, 1.6 ** 2, 1.6 ** 3, 1.6 ** 4, 1.6 ** 5], OPENED = STEPS[2];
const whole = (dots: number) => dots, close = (n: number) => expect.closeTo(n, 9);
/** long enough for whatever is on its way to be there */
const LATER = 1000;

let on: Gaze;
beforeEach(() => { on = gaze(null); });
/** laid on the table with whoever looks at the map there, at the time nought */
const lay = (you = { x: 0, z: 0 }, changes: Partial<Table> = {}, one = on) => { one.lay(table(changes), whole, you); return one; };

describe('when it is opened', () => {
  it('is as near as it is opened at the least, with whoever looks at it in its middle', () => {
    expect([on.near(), on.canStep(1), on.canStep(-1)]).toEqual([null, true, true]);
    lay({ x: 50, z: -60 });
    expect(on.look(0)).toEqual({ x: 50, z: -60, dots: close(OPENED) });
    expect([on.rests(), on.near()]).toEqual([close(OPENED), close(OPENED)]);
  });

  it('is never anything but one of its steps, whatever the sheet and the land are', () => {
    // (it once took the number of a step for its scale: nought, and the map had no end)
    for (const land of [LAND, { minX: -200, maxX: 200, minZ: -200, maxZ: 200 }, { minX: 0, maxX: 90, minZ: 0, maxZ: 90 }, { minX: 0, maxX: 6000, minZ: 0, maxZ: 6000 }]) {
      const one = gaze(null);
      one.lay(table({ land }), whole, { x: 10, z: 10 });
      const least = Math.min(800 / (land.maxX - land.minX), 600 / (land.maxZ - land.minZ)), opened = one.look(0).dots;
      expect(opened).toBeGreaterThanOrEqual(least);
      expect(Math.log(opened / least) / Math.log(1.6)).toBeCloseTo(Math.round(Math.log(opened / least) / Math.log(1.6)), 6);
    }
  });

  it('is as near as it was looked at the last time, or as the step that comes nearest to that', () => {
    const again = lay({ x: 0, z: 0 }, {}, gaze(4));
    expect(again.look(0).dots).toBeCloseTo(STEPS[3], 9);
    expect(lay({ x: 0, z: 0 }, { wide: 1600, high: 1200, pixel: 2 }, gaze(4)).near()).toBeCloseTo(STEPS[3], 9); // (on a finer screen it looks as large)
  });

  it('shows no more than a quarter of the sheet past the edge of the land to whoever stands there', () => {
    lay({ x: 390, z: 290 });
    const { x, z, dots } = on.look(0);
    expect([x + 200 / dots, z + 150 / dots]).toEqual([close(400), close(300)]);
  });

  it('is not laid out yet when somebody holds a stick or two fingers on it already: nothing comes of that', () => {
    on.drag({ left: 5, top: 5 }, 0);
    on.spread(2, { left: 5, top: 5 }, 0);
    on.rest(0);
    on.back(0);
    lay({ x: 50, z: -60 });
    expect(on.look(0)).toEqual({ x: 50, z: -60, dots: close(OPENED) });
  });
});

describe('whoever looks at it', () => {
  it('stays in its middle while they walk', () => {
    const own = table();
    on.lay(own, whole, { x: 0, z: 0 });
    on.lay(own, whole, { x: 5, z: -8 });
    expect(on.look(0)).toMatchObject({ x: 5, z: -8 });
  });

  it('...also while it comes nearer', () => {
    const own = table();
    on.lay(own, whole, { x: 0, z: 0 });
    on.step(1, 0);
    const before = on.look(60);
    on.lay(own, whole, { x: 5, z: -8 });
    expect(on.look(60)).toEqual({ x: close(before.x + 5), z: close(before.z - 8), dots: close(before.dots) });
    expect(on.look(LATER)).toEqual({ x: 5, z: -8, dots: close(STEPS[3]) });
  });

  it('is not run after any more once the map has been moved, until one goes back to them', () => {
    const own = table();
    on.lay(own, whole, { x: 0, z: 0 });
    on.drag({ left: -100, top: 0 }, 0);
    const moved = on.look(0);
    on.lay(own, whole, { x: 30, z: 0 });
    expect(on.look(0)).toEqual(moved);
    on.back(0);
    expect(on.look(LATER)).toEqual({ x: 30, z: 0, dots: close(OPENED) });
    on.lay(own, whole, { x: 31, z: 0 });
    expect(on.look(LATER).x).toBe(31);
  });
});

describe('a step nearer or farther', () => {
  it('takes a moment and ends at the next one, about the middle', () => {
    lay({ x: 40, z: 0 });
    on.step(1, 0);
    expect(on.rests()).toBeCloseTo(STEPS[3], 9);
    const dots = [0, 40, 90, 150, 200].map((ms) => on.look(ms).dots);
    expect([...dots].sort((a, b) => a - b)).toEqual(dots);
    expect([dots[0], dots.at(-1)]).toEqual([close(OPENED), close(STEPS[3])]);
    expect(on.look(LATER)).toMatchObject({ x: 40, z: 0 });
    on.step(-1, LATER);
    expect(on.look(2 * LATER).dots).toBeCloseTo(OPENED, 9);
  });

  it('keeps whatever is at a spot there', () => {
    lay();
    const spot = { left: 200, top: -100 }, place = { x: 200 / OPENED, z: -100 / OPENED };
    on.step(1, 0, spot);
    for (const ms of [50, 120, LATER]) {
      const { x, z, dots } = on.look(ms);
      expect([(place.x - x) * dots, (place.z - z) * dots]).toEqual([expect.closeTo(200, 6), expect.closeTo(-100, 6)]);
    }
  });

  it('goes no farther than there are steps, and says so before', () => {
    lay();
    const last = (by: 1 | -1) => { let n = 0; while (on.canStep(by)) { on.step(by, n * LATER); if (++n > 20) throw new Error('no end'); } on.step(by, n * LATER); return on.look((n + 1) * LATER).dots; };
    expect([last(1), last(-1)]).toEqual([close(STEPS[5]), close(STEPS[0])]);
    expect([on.canStep(-1), on.canStep(1)]).toEqual([false, true]);
  });

  it('is there at once for whoever wants less motion', () => {
    const calm = lay({ x: 0, z: 0 }, {}, gaze(null, false));
    calm.step(1, 0);
    expect(calm.look(0).dots).toBeCloseTo(STEPS[3], 9);
  });
});

describe('in a hand', () => {
  it('goes along with it, dot by dot, and not far past the edge of the land', () => {
    lay();
    on.drag({ left: 64, top: -32 }, 0);
    expect(on.look(0)).toEqual({ x: close(-64 / OPENED), z: close(32 / OPENED), dots: close(OPENED) });
    on.drag({ left: 9999, top: 0 }, 0);
    expect(on.look(0).x).toBeCloseTo(-400 + 200 / OPENED, 9);
  });

  it('does so too while it is still coming nearer', () => {
    lay();
    on.step(1, 0);
    const before = on.look(80);
    on.drag({ left: -30, top: 0 }, 80);
    expect(on.look(80).x).toBeCloseTo(before.x + 30 / before.dots, 9);
    expect(on.look(LATER).dots).toBeCloseTo(STEPS[3], 9);
  });

  it('is drawn out between two fingers as far as it goes, and comes to rest at the step it is nearest to', () => {
    lay();
    const spot = { left: 100, top: 50 }, place = { x: 100 / OPENED, z: 50 / OPENED };
    on.spread(1.4, spot, 0);
    expect(on.look(0).dots).toBeCloseTo(OPENED * 1.4, 9);
    on.rest(0);
    expect(on.look(LATER).dots).toBeCloseTo(STEPS[3], 9);
    const { x, z, dots } = on.look(LATER);
    expect([(place.x - x) * dots, (place.z - z) * dots]).toEqual([expect.closeTo(100, 6), expect.closeTo(50, 6)]);
    on.spread(100, spot, LATER);
    expect(on.look(LATER).dots).toBeCloseTo(STEPS[5], 9);
    on.spread(0.0001, spot, LATER);
    expect(on.look(LATER).dots).toBeCloseTo(STEPS[0], 9);
  });

  it('stays where it is when one finger lets go of it', () => {
    lay();
    on.drag({ left: 64, top: 0 }, 0);
    const before = on.look(0);
    on.rest(0);
    expect(on.look(LATER)).toEqual(before);
    on.spread(1.6, { left: 0, top: 0 }, LATER);
    on.rest(LATER);
    on.drag({ left: 10, top: 0 }, 2 * LATER);
    const after = on.look(2 * LATER);
    on.rest(2 * LATER); // (what the two did is over)
    expect(on.look(3 * LATER)).toEqual(after);
  });
});

describe('back to whoever looks at it', () => {
  it('is as near as it is opened, or nearer if it was looked at from nearer', () => {
    lay({ x: 7, z: 7 });
    on.step(-1, 0);
    on.drag({ left: 50, top: 50 }, LATER);
    on.back(LATER);
    expect(on.look(2 * LATER)).toEqual({ x: 7, z: 7, dots: close(OPENED) });
    on.step(1, 2 * LATER);
    on.step(1, 3 * LATER);
    on.back(4 * LATER);
    expect(on.look(5 * LATER).dots).toBeCloseTo(STEPS[4], 9);
  });
});

describe('on another sheet, or of another land', () => {
  it('looks at the same place, as near on the page as before', () => {
    lay();
    on.step(1, 0);
    on.drag({ left: 100, top: 0 }, LATER);
    const { x, z } = on.look(LATER);
    lay({ x: 0, z: 0 }, { wide: 1600, high: 1200, pixel: 2 });
    expect(on.look(LATER)).toEqual({ x: close(x), z: close(z), dots: close(2 * STEPS[3]) });
    expect(on.near()).toBeCloseTo(STEPS[3], 9);
  });

  it('is with whoever looks at it, if nobody has moved it', () => {
    lay();
    lay({ x: 7000, z: 1000 }, { land: { minX: 6810, maxX: 7190, minZ: 810, maxZ: 1190 } });
    expect(on.look(0)).toMatchObject({ x: 7000, z: 1000 });
  });
});
