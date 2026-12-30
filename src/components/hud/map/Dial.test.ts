// @vitest-environment happy-dom
// The round instrument on the page: how many dots it is painted with, in which style, and when. What is painted is round.ts's affair.
import '@/testing/page';
import { act, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '@/game/store/appStore';
import { errorLog } from '@/lib/errorLog';
import type { Land } from '@/lib/land';
import { framesByHand } from '@/testing/frames';
import Dial from './Dial';
import type { RoundView } from './round';

const worn = vi.hoisted(() => ({ map: 'glass' }));
/** what paints: each of them, by the style and how many dots across it and its ring were made for, and what it was given to paint */
const made = vi.hoisted((): { style: unknown; across: number; large: number; long: number; maps: unknown[]; rings: unknown[] }[] => []);
/** how many more goes the land needs until all of it is there */
const land = vi.hoisted(() => ({ goes: 0 }));
vi.mock('@/skins/Dressed', () => ({ useSkin: () => worn }));
vi.mock('@/skins/plainMap', () => ({ plainMap: (...of: string[]) => of }));
vi.mock('./round', () => ({
  RING_ROOM: 154,
  roundMap: (style: unknown, across: number, large: number, long: number) => {
    const one = { style, across, large, long, maps: [] as unknown[], rings: [] as unknown[] };
    made.push(one);
    return { paintMap: (_: unknown, view: unknown) => { one.maps.push(view); return land.goes-- > 0; }, paintRing: (_: unknown, view: unknown) => { one.rings.push(view); } };
  },
}));

const { at, later } = framesByHand(), settings = useAppStore.getState().settings;
/** what a browser tells of a sheet: how many dots of the screen lie under it, if it knows */
type Told = { target: Element; devicePixelContentBoxSize?: { inlineSize: number }[] };
type Heard = (all: Told[]) => void;
let wide = 200, watching: Map<Heard, Element[]>, tellsDots: boolean;
const sizeIs = (pixels: number, dots = 1) => { wide = pixels; vi.stubGlobal('devicePixelRatio', dots); };
/** the page has given it another size; `under` it and its ring lie so many dots, if the browser tells that */
const resized = (pixels: number, ...under: number[]) => {
  wide = pixels;
  act(() => watching.forEach((all, heard) => heard(all.map((target, i) => ({ target, devicePixelContentBoxSize: under.length ? [{ inlineSize: under[i] }] : undefined })))));
};

const nothing: Land = { beyond: 'grass', patches: [], trees: [], ways: [], built: [] };
let view: RoundView | null;
const go = (changes: Partial<RoundView>) => { view = { ...view!, ...changes }; later(16); };
const show = () => { const { rerender, unmount } = render(h(Dial, { label: 'The land', view: () => view && { ...view } })); return { again: () => rerender(h(Dial, { label: 'The land', view: () => view && { ...view } })), unmount }; };
const sheets = () => [...document.querySelectorAll('canvas')].map(({ width, height }) => [width, height]);
const now = () => made.at(-1)!;

beforeEach(() => {
  [watching, tellsDots] = [new Map(), true];
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly heard: Heard) {}
    observe(sheet: Element, how?: { box: string }) {
      if (how?.box === 'device-pixel-content-box' && !tellsDots) throw new TypeError('no such box');
      watching.set(this.heard, [...watching.get(this.heard) ?? [], sheet]);
    }
    disconnect() { watching.delete(this.heard); }
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLCanvasElement) { return Math.round(this.className === 'ring' ? 1.54 * wide : wide); });
  sizeIs(200);
  [made.length, land.goes, worn.map] = [0, 0, 'glass'];
  view = { land: nothing, reach: 80, x: 0, z: 0, youX: 0, youZ: 0, turn: 0, looks: 0, marks: [], hour: null };
  useAppStore.setState({ settings: { ...settings, graphicsQuality: 'balanced', strongContrast: false } });
});
afterEach(() => {
  vi.restoreAllMocks();
  expect(errorLog).toEqual([]); // (a look that fails is only written down: useRafPoll.ts)
});

it('says what it is to somebody who cannot see it', () => {
  show();
  expect(screen.getByRole('img', { name: 'The land' }).querySelectorAll('canvas')).toHaveLength(2);
});

describe('how fine it is', () => {
  it.each([[1, 200, 308], [1.5, 300, 462], [2, 400, 616], [3, 600, 924], [4, 600, 924]])('has as many dots as the screen has, up to three to a pixel: %s', (dots, map, ring) => {
    sizeIs(200, dots);
    show();
    expect(sheets()).toEqual([[map, map], [ring, ring]]);
    expect(now()).toMatchObject({ style: 'glass', across: map });
  });

  it.each([[200, 1, 1], [100, 1, 1], [62, 3, 1.35], [50, 1, 1.68], [400, 2, 1]])('has marks that can still be made out, on a map %s pixels wide', (pixels, dots, large) => {
    sizeIs(pixels, dots);
    show();
    expect(now().large).toBeCloseTo(large, 2);
  });

  it('is fitted anew when it gets another size, or comes onto another screen', () => {
    show();
    later(16);
    resized(150);
    expect([sheets()[0], now().across, made.length]).toEqual([[150, 150], 150, 2]);
    resized(150);
    expect(made).toHaveLength(2);
    later(16);
    expect(now().maps).toHaveLength(1);
    sizeIs(150, 2);
    later(16);
    expect([now().across, made.length, now().maps.length]).toEqual([300, 3, 1]);
  });

  it('has the very dots that lie under it, as the browser tells them, or every line of it would be smeared', () => {
    sizeIs(200, 1.5);
    show();
    later(16);
    expect([sheets(), made.length]).toEqual([[[300, 300], [462, 462]], 1]);
    resized(200, 301, 463);
    expect([sheets(), now().across, now().long]).toEqual([[[301, 301], [463, 463]], 301, 463]);
    resized(200, 301, 463);
    expect(made).toHaveLength(2);
    resized(200, 301, 461); // (the ring alone is another)
    expect([sheets(), now().long]).toEqual([[[301, 301], [461, 461]], 461]);
    later(16);
    expect([now().maps.length, now().rings.length]).toEqual([1, 1]);
  });

  it('goes by its size on the page where what it was told is no longer so', () => {
    sizeIs(200, 1.5);
    show();
    resized(200, 301, 463);
    sizeIs(200, 2); // (it has come onto another screen, of which nothing has been told yet)
    later(16);
    expect(sheets()).toEqual([[400, 400], [616, 616]]);
    resized(200, 401, 617);
    expect(sheets()[0]).toEqual([401, 401]);
  });

  it('is no finer than three dots to a pixel, however many lie under it', () => {
    sizeIs(200, 4);
    show();
    resized(200, 801, 1233);
    expect(sheets()).toEqual([[600, 600], [924, 924]]);
  });

  it('goes by its size on the page where the browser does not tell the dots', () => {
    tellsDots = false;
    sizeIs(200, 1.5);
    show();
    expect(sheets()).toEqual([[300, 300], [462, 462]]);
    resized(150);
    expect(sheets()[0]).toEqual([225, 225]);
  });

  it('keeps what it has painted while it is out of sight', () => {
    show();
    later(16);
    resized(0);
    expect([sheets()[0], made.length]).toEqual([[200, 200], 1]);
    resized(200);
    later(16);
    expect([made.length, now().maps.length]).toEqual([1, 1]);
  });

  it('is not painted before it has a size', () => {
    sizeIs(0);
    show();
    later(16);
    expect(made).toEqual([]);
    resized(180);
    later(16);
    expect([now().across, now().maps.length]).toEqual([180, 1]);
  });
});

describe('when it is painted', () => {
  it('is as soon as anything on it is another, and not otherwise', () => {
    show();
    later(16);
    expect([now().maps, now().rings]).toEqual([[view], [view]]);
    later(16);
    later(16);
    expect(now().maps).toHaveLength(1);
    const changes: Partial<RoundView>[] = [{ x: 1 }, { z: 1 }, { youX: 1 }, { youZ: 1 }, { turn: 0.1 }, { looks: 0.1 }, { reach: 160 }, { marks: [] }, { hour: { bearing: 90, night: false } }, { land: { ...nothing } }];
    changes.forEach((change, i) => { go(change); expect([Object.keys(change), now().maps.length, now().rings.length]).toEqual([Object.keys(change), i + 2, i + 2]); });
  });

  it('goes on until all of the land is there', () => {
    land.goes = 3;
    show();
    for (let i = 0; i < 8; i++) later(16);
    expect(now().maps).toHaveLength(4);
  });

  it('stays as it is while there is nothing to see', () => {
    show();
    later(16);
    const before = view;
    view = null;
    later(16);
    expect(now().maps).toHaveLength(1);
    view = before;
    later(16);
    expect(now().maps).toHaveLength(1);
  });

  it('is only at every other picture or so, where every picture has to be cheap', () => {
    const paintedIn = (graphicsQuality: 'performance' | 'ultra') => {
      useAppStore.setState({ settings: { ...settings, graphicsQuality } });
      const { unmount } = show();
      const before = made.reduce((n, { maps }) => n + maps.length, 0);
      for (let i = 1; i <= 60; i++) { view = { ...view!, x: i }; at(5000 + i * 16.7); }
      unmount();
      return made.reduce((n, { maps }) => n + maps.length, 0) - before;
    };
    expect(paintedIn('ultra')).toBe(60);
    const sparing = paintedIn('performance');
    expect(sparing).toBeGreaterThanOrEqual(28);
    expect(sparing).toBeLessThanOrEqual(31);
  });
});

describe('how it looks', () => {
  it('is as the style is that the game wears', () => {
    const { again } = show();
    later(16);
    worn.map = 'brick';
    again();
    later(16);
    expect(made.map(({ style, maps }) => [style, maps.length])).toEqual([['glass', 1], ['brick', 1]]);
  });

  it('has the two colors and the letters of stronger contrast, as the stylesheet has them', () => {
    const said: Record<string, string> = { '--plain-ink': ' #111111', '--plain': '#fefefe', '--weight-head': '600', '--face-head': '"Exo 2", sans-serif' };
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ getPropertyValue: (name: string) => said[name] ?? '' } as CSSStyleDeclaration);
    show();
    act(() => useAppStore.setState({ settings: { ...useAppStore.getState().settings, strongContrast: true } }));
    expect(now().style).toEqual(['#111111', '#fefefe', '600 $ "Exo 2", sans-serif']);
    act(() => useAppStore.setState({ settings: { ...useAppStore.getState().settings, strongContrast: false } }));
    expect(now().style).toBe('glass');
  });
});

it('leaves nothing behind that still wants to be fitted', () => {
  const { unmount } = show(), heard = [...watching];
  unmount();
  expect(watching.size).toBe(0);
  wide = 120; // (a last word of the page's may still be on its way)
  expect(() => heard.forEach(([one, all]) => one(all.map((target) => ({ target, devicePixelContentBoxSize: [{ inlineSize: 120 }] }))))).not.toThrow();
});
