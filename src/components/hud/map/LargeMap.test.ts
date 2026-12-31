// @vitest-environment happy-dom
// The large map on the page: how many dots it is painted with, in which style, when, and what is listed on it. What is painted is
// large.ts's affair, and where one looks gaze.ts's.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chart } from '@/game/atlas/chart';
import { useAppStore } from '@/game/store/appStore';
import { errorLog } from '@/lib/errorLog';
import type { Land } from '@/lib/land';
import { framesByHand } from '@/testing/frames';
import { gaze, type Gaze } from './gaze';
import LargeMap from './LargeMap';
import type { Look } from './look';

const worn = vi.hoisted(() => ({ map: 'glass' as unknown }));
type Made = { style: unknown; thin: number; point: number; lands: { land: unknown; look: Look; scale: number }[]; marks: { look: Look; marks: unknown; you: unknown }[]; tidied: number };
/** what paints: each of them, by what it was made for, and what it was given to paint */
const made = vi.hoisted((): Made[] => []);
/** how many more goes the land needs until all of it is there */
const land = vi.hoisted(() => ({ goes: 0 }));
vi.mock('@/skins/Dressed', () => ({ useSkin: () => worn }));
vi.mock('@/skins/plainMap', () => ({ plainMap: (...of: string[]) => of }));
vi.mock('./large', () => ({
  largeMap: (style: unknown, thin: number, point: number) => {
    const one: Made = { style, thin, point, lands: [], marks: [], tidied: 0 };
    made.push(one);
    return {
      paintLand: (_: unknown, of: unknown, look: Look, scale: number) => { one.lands.push({ land: of, look, scale }); return land.goes-- > 0; },
      paintMarks: (_: unknown, look: Look, marks: unknown, you: unknown) => { one.marks.push({ look, marks, you }); },
      tidy: () => { one.tidied++; },
    };
  },
}));

const { later } = framesByHand(), settings = useAppStore.getState().settings;
type Heard = (all: { target: Element; devicePixelContentBoxSize?: { inlineSize: number; blockSize: number }[] }[]) => void;
let watching: Map<Heard, Element[]>, size: [wide: number, high: number], clock: number;
const sizeIs = (wide: number, high: number, dots = 1) => { size = [wide, high]; vi.stubGlobal('devicePixelRatio', dots); };
/** the page has given it another size; under it lie so many dots, if the browser tells that */
const resized = (wide: number, high: number, ...under: [number, number] | []) => {
  size = [wide, high];
  act(() => watching.forEach((all, heard) => heard(all.map((target) => ({ target, devicePixelContentBoxSize: under.length ? [{ inlineSize: under[0], blockSize: under[1] }] : undefined })))));
};
const next = (ms = 16) => { clock += ms; later(ms); };

const nothing: Land = { beyond: 'grass', patches: [], trees: [], ways: [], built: [] };
let chart: { current: Chart }, look: Gaze;
const put = (changes: Partial<Chart>) => { chart.current = { ...chart.current, ...changes }; };
const show = () => { const { rerender, unmount } = render(h(LargeMap, { chart, gaze: look })); return { again: () => rerender(h(LargeMap, { chart, gaze: look })), unmount }; };
const sheets = () => [...document.querySelectorAll('canvas')].map(({ width, height }) => [width, height]);
const now = () => made.at(-1)!;
const names = () => screen.queryAllByRole('listitem').map((one) => one.textContent);

beforeEach(() => {
  [watching, clock] = [new Map(), 5000];
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly heard: Heard) {}
    observe(sheet: Element) { watching.set(this.heard, [...watching.get(this.heard) ?? [], sheet]); }
    disconnect() { watching.delete(this.heard); }
  });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockImplementation(() => size[0]);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientHeight', 'get').mockImplementation(() => size[1]);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
  Element.prototype.setPointerCapture = vi.fn();
  sizeIs(800, 600);
  [made.length, land.goes, worn.map] = [0, 0, { of: 'glass' }]; // (a style that no test before has had a painter for)
  chart = { current: { land: { ...nothing }, whole: { minX: -400, maxX: 400, minZ: -300, maxZ: 300 }, marks: [], names: [{ id: 'mill', name: 'The Mill', of: 'place', x: 10, z: 20 }], you: { x: 0, z: 0, looks: 0 } } };
  look = gaze(null);
  useAppStore.setState({ settings: { ...settings, graphicsQuality: 'balanced', strongContrast: false } });
});
afterEach(() => {
  vi.restoreAllMocks();
  expect(errorLog).toEqual([]);
});

describe('how fine it is', () => {
  it.each([[1, 800, 600, 0.625, 1.25], [1.5, 1200, 900, 0.9375, 1.875], [2, 1600, 1200, 1.25, 2.5], [4, 2400, 1800, 1.875, 3.75]])('has as many dots as the screen has, up to three to a pixel: %s', (dots, wide, high, thin, point) => {
    sizeIs(800, 600, dots);
    show();
    expect(sheets()).toEqual([[wide, high], [wide, high]]);
    expect(now()).toMatchObject({ style: { of: 'glass' }, thin, point });
  });

  it('has the very dots that lie under it, as the browser tells them', () => {
    sizeIs(800, 600, 1.5);
    show();
    resized(800, 600, 1201, 899);
    expect(sheets()).toEqual([[1201, 899], [1201, 899]]);
  });

  it('has every other one of them where that would be too many to paint, and fewer still where all has to be cheap', () => {
    sizeIs(2000, 1500, 2);
    show();
    expect([sheets()[0], now().point]).toEqual([[2000, 1500], 1.25]);
    act(() => useAppStore.setState({ settings: { ...settings, graphicsQuality: 'performance' } }));
    expect(sheets()[0]).toEqual([1000, 750]);
  });

  it('has larger marks where the words are larger', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ fontSize: '20px', getPropertyValue: () => '' } as unknown as CSSStyleDeclaration);
    show();
    expect([now().point, now().thin]).toEqual([1.5625, 0.78125]);
  });

  it('is fitted anew when it gets another size, or comes onto another screen, and what was painted for that one is there still', () => {
    const { again } = show();
    next();
    resized(400, 300);
    next();
    expect([sheets()[0], made.length, now().lands.length, now().marks.length]).toEqual([[400, 300], 1, 2, 2]);
    resized(400, 300);
    again();
    next();
    expect([made.length, now().lands.length]).toEqual([1, 2]);
    sizeIs(400, 300, 2);
    next();
    expect([sheets()[0], made.length, now().lands.length]).toEqual([[800, 600], 2, 1]);
  });

  it('keeps what is on it while it is out of sight', () => {
    show();
    next();
    resized(0, 0);
    expect(sheets()[0]).toEqual([800, 600]);
  });
});

describe('what it is painted in', () => {
  it('is the style that is worn, and two colors with stronger contrast', () => {
    const { again } = show();
    next();
    worn.map = { of: 'metal' };
    again();
    next();
    expect([now().style, now().lands.length, now().marks.length]).toEqual([{ of: 'metal' }, 1, 1]);
    act(() => useAppStore.setState({ settings: { ...settings, strongContrast: true } }));
    next();
    expect(now().style).toEqual(['#000000', '#ffffff', '700 $ sans-serif']);
  });

  it('stays when it is opened again as it was', () => {
    const { unmount } = show();
    next();
    unmount();
    show();
    next();
    expect([made.length, now().lands.length]).toEqual([1, 2]);
  });
});

describe('what is painted, and when', () => {
  it('is nothing at all while nothing is another than it was', () => {
    show();
    for (let i = 0; i < 5; i++) next();
    expect([now().lands.length, now().marks.length]).toEqual([1, 1]);
  });

  it('is the land as long as there is more of it, and when it is another', () => {
    land.goes = 3;
    show();
    for (let i = 0; i < 6; i++) next();
    expect([now().lands.length, now().marks.length]).toEqual([4, 1]);
    put({ land: { ...nothing } });
    next();
    next();
    expect([now().lands.length, now().marks.length, now().lands.at(-1)!.land]).toEqual([5, 1, chart.current.land]);
  });

  it('is what is marked when that is another, and the land is not', () => {
    show();
    next();
    put({ marks: [{ x: 1, z: 2, as: 'foe' }] });
    next();
    expect([now().lands.length, now().marks.length, now().marks.at(-1)!.marks]).toEqual([1, 2, chart.current.marks]);
  });

  it('is both when one looks elsewhere, and the land in the scale at which that will come to rest', () => {
    show();
    next();
    const { scale, look: { dots } } = now().lands[0];
    expect(scale).toBe(dots);
    act(() => look.step(1, clock));
    next(60);
    const on = now().lands.at(-1)!;
    expect(on.look.dots).toBeGreaterThan(dots);
    expect(on.look.dots).toBeLessThan(on.scale);
    next(1000);
    expect(now().lands.at(-1)!.look.dots).toBe(on.scale);
    const { length } = now().lands;
    next();
    next();
    expect([now().lands.length, now().marks.length]).toEqual([length, length]);
  });

  it('has whoever looks at it in its middle, wherever they go', () => {
    show();
    next();
    put({ you: { x: 40, z: -30, looks: 1 } });
    next();
    expect(now().lands.at(-1)!.look).toMatchObject({ x: 40, z: -30 });
    expect(now().marks.at(-1)!.you).toEqual({ x: 40, z: -30, looks: 1 });
  });
});

describe('the names on it', () => {
  it('are a list, each by its kind, and are there from the first moment on, but out of sight until each has its place', () => {
    show();
    const { classList } = screen.getByRole('list', { name: 'What there is on the map' }).children[0];
    expect([...classList]).toEqual(['ui-name', 'place', 'gone']);
    next();
    expect([...classList]).toEqual(['ui-name', 'place']);
    expect(names()).toEqual(['The Mill']);
  });

  it('are others as soon as there are others, and placed when they are on the page', () => {
    show();
    next();
    put({ names: [{ id: 'leo', name: 'Leo', of: 'castle', x: 0, z: 0, half: [8, 8] }, ...chart.current.names] });
    next();
    expect(names()).toEqual(['Leo', 'The Mill']);
    next();
    for (const one of screen.getAllByRole('listitem')) expect(one.style.translate).toMatch(/^-?[\d.]+px -?[\d.]+px$/);
  });

  it('do not lie on a pin, nor on whoever looks at the map', () => {
    put({ marks: [{ x: 0, z: 60, as: { pin: 'keep' } }, { x: 80, z: 0, as: 'foe' }], names: [{ id: 'a', name: 'A', of: 'place', x: 0, z: 55, half: [1, 1] }, { id: 'b', name: 'B', of: 'place', x: 0, z: 0, half: [1, 1] }, { id: 'c', name: 'C', of: 'land', x: 80, z: 0 }] });
    show();
    next();
    const { dots } = now().lands[0].look, [left0, top0] = screen.getByRole('list').style.translate.split(' ').map(parseFloat);
    const top = (id: number) => { const [, at] = screen.getAllByRole('listitem')[id].style.translate.split(' ').map(parseFloat); return at + 10; };
    expect([left0, top0]).toEqual([400, 300]);
    expect(Math.abs(top(0) - 60 * dots)).toBeGreaterThanOrEqual(10 + 8);
    expect(Math.abs(top(1))).toBeGreaterThanOrEqual(10 + 8);
    expect(top(2)).toBe(0); // (a foe is no pin: it does not push a name about)
  });
});

it('throws away what nobody looks at any more when it is closed', () => {
  const { unmount } = show();
  next();
  expect(now().tidied).toBe(0);
  unmount();
  expect(now().tidied).toBe(1);
});

describe('whoever has it in hand', () => {
  const own = () => document.querySelector('.ui-chart')!;
  const finger = (what: string, clientX: number, clientY: number) => fireEvent(own(), new PointerEvent(`pointer${what}`, { bubbles: true, pointerId: 1, clientX, clientY }));

  it('moves it as far as their finger goes, however many dots that is', () => {
    sizeIs(800, 600, 2);
    show();
    next();
    const { x, dots } = now().lands[0].look;
    finger('down', 10, 10);
    finger('move', 60, 10);
    next();
    expect(now().lands.at(-1)!.look.x).toBeCloseTo(x - (50 * 2) / dots, 6);
  });

  it('steps nearer with the wheel, about the place it is at', () => {
    show();
    next();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800, height: 600 } as DOMRect);
    const before = now().lands[0].look, turn = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100 });
    Object.defineProperties(turn, { clientX: { value: 600 }, clientY: { value: 300 }, timeStamp: { value: 9000 } });
    fireEvent(own(), turn);
    next(1000);
    const after = now().lands.at(-1)!.look;
    expect(after.dots / before.dots).toBeCloseTo(1.6, 1);
    expect(before.x + 200 / before.dots).toBeCloseTo(after.x + 200 / after.dots, 6);
  });

  it('moves and steps with the keys as well', () => {
    show();
    next();
    const { x, dots } = now().lands[0].look;
    fireEvent.keyDown(window, { code: 'ArrowRight', key: 'ArrowRight' });
    next(20);
    fireEvent.keyUp(window, { code: 'ArrowRight', key: 'ArrowRight' });
    fireEvent.keyDown(window, { code: 'Minus', key: '-' });
    next(1000);
    const after = now().lands.at(-1)!.look;
    expect(after.x).toBeGreaterThan(x);
    expect(after.dots).toBeLessThan(dots);
  });

  it('does nothing to a map that is not laid out yet', () => {
    sizeIs(0, 0);
    show();
    finger('down', 10, 10);
    finger('move', 60, 10);
    fireEvent.keyDown(window, { code: 'Equal', key: '+' });
    next();
    expect(made).toEqual([]);
  });
});
