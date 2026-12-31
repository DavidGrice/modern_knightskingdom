// @vitest-environment happy-dom
// The names on the page over the large map: where each comes to stand, and what is done anew and what is not.
import '@/testing/page';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapName } from '@/lib/mapMarks';
import { labels } from './labels';
import type { Look, Table } from './look';

const LAND = { minX: -200, maxX: 200, minZ: -100, maxZ: 100 };
const table = (changes: Partial<Table> = {}): Table => ({ wide: 800, high: 600, pixel: 1, land: LAND, ...changes });
const look = (changes: Partial<Look> = {}): Look => ({ x: 0, z: 0, dots: 2, ...changes });
const name = (id: string, x: number, z: number, changes: Partial<MapName> = {}): MapName => ({ id, name: id, of: 'place', x, z, half: [5, 5], ...changes });

/** a letter is ten pixels wide and a word twenty high, and it is told how often each was measured */
let measured: string[], letter: number;
beforeEach(() => {
  [measured, letter] = [[], 10];
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { measured.push(this.textContent!); return this.textContent!.length * letter; });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
});
afterEach(() => { vi.restoreAllMocks(); });

const boxOf = (names: readonly MapName[]): HTMLElement => {
  const box = document.createElement('ul');
  box.append(...names.map((one) => Object.assign(document.createElement('li'), { textContent: one.name, className: `ui-name ${one.of}` })));
  return box;
};
/** the middle of each name on the sheet (pixels from its upper left corner), or null for those that are out of sight */
const middles = (box: HTMLElement): Record<string, [number, number] | null> => {
  const [left0, top0] = box.style.translate.split(' ').map(parseFloat);
  return Object.fromEntries([...box.children].map((one) => {
    const [left, top] = (one as HTMLElement).style.translate.split(' ').map(parseFloat);
    return [one.textContent!, one.classList.contains('gone') ? null : [left0 + left + (one.textContent!.length * letter) / 2, top0 + top + 10]];
  }));
};
const PIN = 11;

describe('the names on the large map', () => {
  it('stand under what they name, as far from it as it reaches, or a pin that is there', () => {
    const names = [name('Mill', -50, 0), name('Wide barn', 60, 20, { half: [30, 12] }), name('The downs', 0, -60, { of: 'land', half: undefined })], box = boxOf(names);
    labels(box).place(names, [], PIN, look(), 2, table());
    // (the middle of the sheet is at 400, 300, and a metre is two pixels)
    expect(middles(box)).toEqual({ Mill: [300, 300 + PIN + 10], 'Wide barn': [520, 340 + 24 + 10], 'The downs': [400, 180] });
  });

  it('...but the name of a castle over it, for before its gate are its road and its guards', () => {
    const names = [name('Leo', 0, 0, { of: 'castle', half: [20, 15] })], box = boxOf(names);
    labels(box).place(names, [], PIN, look(), 2, table());
    expect(middles(box)).toEqual({ Leo: [400, 300 - 30 - 10] });
  });

  it('are not on top of a pin, or of one another: those that matter less give way, and are out of sight if they cannot', () => {
    const names = [name('One', 0, 0), name('Two', 0, 0), name('Three', 0, 0), name('Four', 0, 0), name('Five', 0, 0)], box = boxOf(names);
    labels(box).place(names, [], PIN, look(), 2, table());
    expect(middles(box)).toEqual({ One: [400, 321], Two: [400, 279], Three: [400 + PIN + 25, 300], Four: [400 - PIN - 20, 300], Five: null });
    const again = boxOf(names.slice(0, 1));
    labels(again).place(names.slice(0, 1), [{ x: 0, z: 10 }], PIN, look(), 2, table());
    expect(middles(again)).toEqual({ One: [400, 279] });
  });

  it('come to stand from one whole dot of the screen on, on a fine screen between two pixels', () => {
    const names = [name('A', 0.3, 0.1)], box = boxOf(names);
    labels(box).place(names, [], PIN, look({ dots: 6, x: 0.07 }), 6, table({ wide: 1601, high: 1201, pixel: 2 }));
    for (const one of [box, box.children[0] as HTMLElement]) for (const at of one.style.translate.split(' ').map(parseFloat)) expect(at * 2).toBe(Math.round(at * 2));
    expect(middles(box).A![0]).toBeCloseTo(400.25 + 3 * 0.23, 0);
  });

  it('of houses are there from near only', () => {
    const names = [name('Mill', 0, 0), name('Hut', 40, 0, { of: 'house' })], box = boxOf(names), on = labels(box);
    on.place(names, [], PIN, look({ dots: 4 }), 4, table());
    expect(middles(box).Hut).toBeNull();
    on.place(names, [], PIN, look({ dots: 5 }), 5, table());
    expect(middles(box).Hut).not.toBeNull();
    on.place(names, [], PIN, look({ dots: 8 }), 8, table({ pixel: 2 })); // (as many dots, but only four pixels to a metre)
    expect(middles(box).Hut).toBeNull();
  });
});

describe('while one moves over the map', () => {
  it('only what they all stand in is moved', () => {
    const names = [name('Mill', -50, 0), name('Barn', 60, 20)], pins = [{ x: 0, z: 0 }], own = table(), box = boxOf(names), on = labels(box);
    on.place(names, pins, PIN, look(), 2, own);
    const before = middles(box), set = [...box.children].map((one) => (one as HTMLElement).style.translate);
    on.place(names, pins, PIN, look({ x: 30, z: -10 }), 2, own);
    expect([...box.children].map((one) => (one as HTMLElement).style.translate)).toEqual(set);
    expect(middles(box)).toEqual({ Mill: [before.Mill![0] - 60, before.Mill![1] + 20], Barn: [before.Barn![0] - 60, before.Barn![1] + 20] });
  });

  it('each goes with its place when it comes nearer, and stands as it will when that is over', () => {
    const names = [name('One', 0, 0), name('Two', 12, 0)], own = table(), box = boxOf(names), on = labels(box), pins: never[] = [];
    on.place(names, pins, PIN, look(), 2, own);
    expect(middles(box)).toEqual({ One: [400, 321], Two: [424, 279] }); // (so near together the second stands over its place)
    on.place(names, pins, PIN, look({ dots: 3 }), 8, own);
    expect(middles(box)).toEqual({ One: [400, 300 + 15 + 10], Two: [436, 300 - 15 - 10] }); // (and stays there, though there will be room beneath)
  });

  it('they are measured once, and anew when their letters are others', () => {
    const names = [name('Mill', -50, 0), name('Barn', 60, 20)], box = boxOf(names), on = labels(box);
    on.place(names, [], PIN, look(), 2, table());
    on.place(names, [], PIN, look(), 2, table());
    on.place([...names], [], PIN, look({ dots: 5 }), 5, table());
    expect(measured).toEqual(['Mill', 'Barn']);
    letter = 14;
    on.measureAnew();
    on.place(names, [], PIN, look(), 2, table());
    expect(measured).toEqual(['Mill', 'Barn', 'Mill', 'Barn']);
    expect(middles(box).Mill).toEqual([300, 321]);
  });

  it('others can come, and some can go', () => {
    const first = [name('Mill', -50, 0)], box = boxOf(first), on = labels(box);
    on.place(first, [], PIN, look(), 2, table());
    const then = [name('Barn', 60, 20), name('Mill', -50, 0)];
    box.replaceChildren(...boxOf(then).children);
    on.place(then, [], PIN, look(), 2, table());
    expect(middles(box)).toEqual({ Barn: [520, 361], Mill: [300, 321] });
    box.replaceChildren();
    expect(() => on.place([], [], PIN, look(), 2, table())).not.toThrow();
  });
});
