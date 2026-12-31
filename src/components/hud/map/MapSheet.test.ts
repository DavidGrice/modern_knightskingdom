// @vitest-environment happy-dom
// What lies over the large map: its name and the date, what the signs on it mean, how long a line on it is, and the buttons.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chart } from '@/game/atlas/chart';
import { useAppStore } from '@/game/store/appStore';
import { errorLog } from '@/lib/errorLog';
import type { MapMark } from '@/lib/mapMarks';
import { framesByHand } from '@/testing/frames';
import { gaze, type Gaze } from './gaze';
import MapSheet from './MapSheet';

/** what each sign in the legend was painted of, and by which style */
const painted = vi.hoisted((): string[] => []);
const worn = vi.hoisted(() => {
  const styled = (name: string) => ({ name, land: () => { painted.push(`${name}: the land`); } });
  return { map: styled('glass'), styled, small: false };
});
vi.mock('@/skins/Dressed', () => ({ useSkin: () => worn }));
vi.mock('@/skins/plainMap', () => ({ plainMap: () => worn.styled('plain') }));
vi.mock('../GameWindow', () => ({ useSmall: () => worn.small }));
vi.mock('./LargeMap', () => ({ default: () => h('div', { className: 'ui-chart' }) }));
vi.mock('./stamps', () => ({
  marksIn: ({ name }: { name: string }, point: number) => ({
    you: (_: unknown, at: number[]) => { painted.push(`${name}: you at ${at}, ${point}`); },
    sign: (_: unknown, left: number, top: number, as: MapMark['as']) => { painted.push(`${name}: ${JSON.stringify(as)} at ${left},${top}, ${point}`); },
  }),
}));

const { later } = framesByHand(), settings = useAppStore.getState().settings;
const mark = (as: MapMark['as']): MapMark => ({ x: 0, z: 0, as });
let chart: { current: Chart }, look: Gaze, clock: number, resized: Map<Element, () => void>;
beforeEach(() => {
  [clock, resized, painted.length, worn.map, worn.small] = [5000, new Map(), 0, worn.styled('glass'), false];
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly heard: (all: unknown[]) => void) {}
    observe(sheet: Element) { resized.set(sheet, () => this.heard([{ target: sheet }])); }
    disconnect() {}
  });
  vi.stubGlobal('devicePixelRatio', 2);
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ setTransform() {} } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(30);
  useAppStore.setState({ settings: { ...settings, strongContrast: false } });
  chart = { current: { land: { beyond: 'grass', patches: [], trees: [], ways: [], built: [] }, whole: { minX: -400, maxX: 400, minZ: -300, maxZ: 300 }, marks: [mark('foe')], names: [], you: { x: 0, z: 0, looks: 0 } } };
  look = gaze(null, false);
});
afterEach(() => {
  vi.restoreAllMocks();
  expect(errorLog).toEqual([]);
});
/** the map is laid out: a pixel to a metre shows all of it, and from there it goes 1.6, 2.56, 4.1, 6.55 and 10.49 */
const lay = () => look.lay({ wide: 800, high: 600, pixel: 1, land: chart.current.whole }, (dots) => dots, { x: 0, z: 0 });
const show = () => render(h(MapSheet, { chart, look, name: 'The Homestead', date: 'Day 3, 7 a.m.' }));
const next = (ms = 200) => { clock += ms; later(ms); };
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const signs = () => within(screen.getByRole('list', { name: 'What the signs mean' })).getAllByRole('listitem').map((one) => one.textContent);
const line = () => { const p = document.querySelector<HTMLElement>('.ui-legend p'); return p && [p.textContent, parseFloat(p.style.getPropertyValue('--long'))]; };

it('says what all of it is called, and the date', () => {
  show();
  expect(document.querySelector('.ui-cartouche')!.textContent).toBe('The HomesteadDay 3, 7 a.m.');
});

describe('the legend', () => {
  it('has the signs that are on the map just now', () => {
    show();
    expect(signs()).toEqual(['You', 'Foes']);
    chart.current = { ...chart.current, marks: [mark('ally'), mark({ find: 'iron' })] };
    next();
    expect(signs()).toEqual(['You', 'Your guards', 'Iron']);
  });

  it('has each as it is on the map, on a little of its land, as fine as the screen', () => {
    show();
    // (thirty pixels across are sixty dots, and it is painted twenty-four points wide)
    expect(painted).toEqual(['glass: the land', 'glass: you at 30,30, 2.5', 'glass: the land', 'glass: "foe" at 30,30, 2.5']);
  });

  it('paints none twice for as long as it is the same, and all of them when the style is another', () => {
    const { rerender } = show();
    painted.length = 0;
    chart.current = { ...chart.current, marks: [mark('foe'), mark('goal')] };
    next();
    expect(painted).toEqual(['glass: the land', 'glass: "goal" at 30,30, 2.5']);
    painted.length = 0;
    worn.map = worn.styled('metal');
    rerender(h(MapSheet, { chart, look, name: 'The Homestead', date: 'Day 3, 8 a.m.' }));
    expect(painted.filter((one) => one === 'metal: the land')).toHaveLength(3);
    painted.length = 0;
    act(() => useAppStore.setState({ settings: { ...settings, strongContrast: true } }));
    expect(painted.filter((one) => one === 'plain: the land')).toHaveLength(3);
  });

  it('paints none of them anew because one steps nearer', () => {
    chart.current = { ...chart.current, marks: [mark({ find: 'iron' }), mark('foe')] };
    lay();
    show();
    painted.length = 0;
    fireEvent.click(button('From nearer'));
    next();
    expect(painted).toEqual([]);
  });

  it('stands below the name and not over it, and can be scrolled with the keyboard where there is no room for all of it', () => {
    show();
    const told = document.querySelector('.map-told')!;
    expect([...told.children].map((one) => one.className)).toEqual(['ui-cartouche', 'map-key']);
    expect(screen.getByRole('list', { name: 'What the signs mean' }).tabIndex).toBe(0);
  });

  it('paints a sign anew that is laid out larger, and none that is out of sight', () => {
    show();
    painted.length = 0;
    vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(48);
    act(() => resized.forEach((heard) => heard()));
    expect(painted).toContain('glass: you at 48,48, 4');
    painted.length = 0;
    vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(0);
    act(() => resized.forEach((heard) => heard()));
    expect(painted).toEqual([]);
  });

  it('has a line as long as the meters it says, as near as one looks', () => {
    show();
    expect(line()).toBeNull(); // (nobody knows before the map is laid out)
    lay();
    next();
    const near = 1.6 ** 2;
    expect(line()).toEqual(['20 meters', expect.closeTo((20 * near) / 16, 6)]);
    fireEvent.click(button('From nearer'));
    look.look(clock);
    next();
    expect(line()).toEqual(['20 meters', expect.closeTo((20 * near * 1.6) / 16, 6)]);
    fireEvent.click(button('From nearer'));
    next();
    expect(line()).toEqual(['10 meters', expect.closeTo((10 * near * 1.6 ** 2) / 16, 6)]);
  });
});

describe('the buttons to look from nearer and from farther', () => {
  it('do that, and there is none to press where it goes no farther', () => {
    lay();
    show();
    expect([button('From nearer').disabled, button('From farther').disabled]).toEqual([false, false]);
    fireEvent.click(button('From farther'));
    fireEvent.click(button('From farther'));
    next();
    expect([look.look(clock).dots, button('From farther').disabled, button('From nearer').disabled]).toEqual([1, true, false]);
    for (let n = 0; n < 5; n++) fireEvent.click(button('From nearer'));
    next();
    expect([button('From farther').disabled, button('From nearer').disabled]).toEqual([false, true]);
  });

  it('give the keyboard to the other one when there is no farther to go', () => {
    lay();
    show();
    button('From farther').focus();
    fireEvent.click(button('From farther'));
    next();
    expect(document.activeElement).toBe(button('From farther'));
    fireEvent.click(button('From farther'));
    next();
    expect(document.activeElement).toBe(button('From nearer'));
  });

  it('come back to where the player is', () => {
    lay();
    show();
    look.drag({ left: -300, top: 0 }, clock);
    expect(look.look(clock).x).not.toBe(0);
    fireEvent.click(button('Where you are'));
    expect(look.look(clock)).toMatchObject({ x: 0, z: 0 });
  });
});

describe('in a small window', () => {
  it('has the legend behind a button, or nothing of the map would be seen', () => {
    show();
    expect(screen.queryByRole('button', { name: 'Legend' })).toBeNull();
    document.body.replaceChildren();
    worn.small = true;
    show();
    expect([screen.queryByRole('list'), button('Legend').getAttribute('aria-expanded')]).toEqual([null, 'false']);
    fireEvent.click(button('Legend'));
    expect([signs(), button('Legend').getAttribute('aria-expanded')]).toEqual([['You', 'Foes'], 'true']);
    fireEvent.click(button('Legend'));
    expect(screen.queryByRole('list')).toBeNull();
  });
});
