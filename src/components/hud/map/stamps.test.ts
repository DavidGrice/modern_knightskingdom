// What is set down on a map over its land: each sign painted once, and copied to where it belongs.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapMark } from '@/lib/mapMarks';
import type { MapStyle } from '@/skins/skin';
import { browserToPaintIn, pen } from '@/testing/pen';
import { MARK_ROOM, marksIn, stamps, type Onto } from './stamps';

const wrong: string[] = [];
beforeAll(() => browserToPaintIn(wrong));
afterAll(() => vi.unstubAllGlobals());

/** what the style was asked to paint, in its order */
let painted: string[];
const sign = (name: string) => () => { painted.push(name); };
const style = {
  signs: { you: sign('you'), folk: sign('folk'), ally: sign('ally'), foe: sign('foe'), goal: sign('goal') },
  pin: (_, mark, hostile) => { painted.push(`pin ${mark}${hostile ? ' of foes' : ''}`); }, find: (_, mark) => { painted.push(`find ${mark}`); }, marked: (_, strength) => { painted.push(`marked ${strength}`); },
} as Partial<MapStyle> as MapStyle;

/** a sheet on which a metre is two dots, and what is laid on it: where the middle of each picture comes to be, how large it is, and how plainly it is seen */
let laid: { at: [number, number]; size: number; plain: number }[], turned: unknown[][];
const sheet = () => {
  laid = [];
  turned = [];
  const { g } = pen((what, ...args) => {
    if (what === 'drawImage') { const [{ width }, left, top] = args as [{ width: number }, number, number]; laid.push({ at: [left + width / 2, top + width / 2], size: width, plain: g.globalAlpha }); }
    if (['translate', 'rotate', 'setTransform'].includes(what)) turned.push([what, ...args]);
  }, wrong);
  return g;
};
const onto: Onto = (x, z) => (x > 100 ? null : [2 * x, 2 * z]);
beforeEach(() => { painted = []; wrong.length = 0; });

describe('a picture that is painted once', () => {
  it('has room for so much to every side, as many dots as it is asked for, and stays', () => {
    const stamp = stamps(3), paint = vi.fn(), one = stamp('a', 10, 17, paint);
    expect([one.width, one.height, paint.mock.calls.length]).toEqual([60, 60, 1]);
    expect([stamp('a', 10, 17, paint), paint.mock.calls.length]).toEqual([one, 1]);
    expect(stamp('b', 10, 17, paint)).not.toBe(one);
  });
});

describe('the marks on a map', () => {
  const mark = (x: number, z: number, as: MapMark['as'], changes: Partial<MapMark> = {}): MapMark => ({ x, z, as, ...changes });

  it('are set where they belong, the later over the earlier, and each kind is painted but once', () => {
    const marks = marksIn(style, 1.5), g = sheet();
    marks.all(g, [mark(1, 2, 'folk'), mark(10, 20, { pin: 'crown' }), mark(3, 4, 'folk'), mark(5, 6, { find: 'fish' }), mark(30, 6, { pin: 'crown', hostile: true })], onto);
    expect(painted).toEqual(['folk', 'pin crown', 'find fish', 'pin crown of foes']);
    expect(laid).toEqual([[2, 4], [20, 40], [6, 8], [10, 12], [60, 12]].map((at) => ({ at, size: 2 * MARK_ROOM * 1.5, plain: 1 })));
    marks.all(g, [mark(1, 2, 'folk')], onto);
    expect(painted).toHaveLength(4);
  });

  it('are not there where nothing is to be seen of them, nor what only the ring tells of', () => {
    marksIn(style, 1).all(sheet(), [mark(101, 0, 'foe'), { x: 0, z: 0, bead: 'home' }], onto);
    expect([laid, painted]).toEqual([[], []]);
  });

  it('are faint for whoever is only heard of, and the next one is not', () => {
    const g = sheet();
    marksIn(style, 1).all(g, [mark(0, 0, 'foe', { plain: 0.4 }), mark(9, 0, 'foe')], onto);
    expect([laid.map(({ plain }) => plain), g.globalAlpha]).toEqual([[0.4, 1], 1]);
  });

  it('have the mark of a foe that somebody has pointed out beneath its sign, by its strength', () => {
    marksIn(style, 1).all(sheet(), [mark(0, 0, 'foe', { marked: 0.4321 })], onto);
    expect(painted).toEqual(['marked 0.4', 'foe']);
  });

  it('have one pin for those of note who stand together, the first', () => {
    const pins = (apart: number) => { painted = []; marksIn(style, 2).all(sheet(), [mark(0, 0, { pin: 'crown' }), mark(apart, 0, { pin: 'helm' }), mark(apart, 1, 'folk')], onto); return painted; };
    expect(pins(8.9)).toEqual(['pin crown', 'folk']); // (nine points, of two dots, at two dots a metre)
    expect(pins(9.1)).toEqual(['pin crown', 'pin helm', 'folk']);
  });

  it('have whoever looks at the map turned the way they look, and leave the sheet as it was', () => {
    marksIn(style, 1).you(sheet(), [40, 60], 0.7);
    expect(turned).toEqual([['translate', 40, 60], ['rotate', 0.7], ['setTransform', 1, 0, 0, 1, 0, 0]]);
    expect(laid).toEqual([{ at: [0, 0], size: 2 * MARK_ROOM, plain: 1 }]);
  });
});
