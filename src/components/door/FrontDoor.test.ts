// @vitest-environment happy-dom
// The front door in the window: how it folds as the window changes, when the cover is painted, and who stands before it.
import '@/testing/page';
import { act, render } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '@/game/store/gameStore';
import FrontDoor, { Masthead, useKnightAtTheDoor } from './FrontDoor';
import { RICHARD, type Knight } from './knight';

const { worn } = vi.hoisted(() => ({ worn: { skin: { cover: (() => {}) as (g: unknown, view: { w: number; h: number }) => void, light: {} } } }));
vi.mock('@/skins/Dressed', () => ({ useSkin: () => worn.skin }));
vi.mock('./Hero', () => ({ default: ({ knight }: { knight: Knight }) => h('i', { className: 'hero' }, knight.look.name) }));

const style = () => ({ cover: vi.fn(), light: {} });
const sized = (width: number, height: number) => act(() => {
  Object.assign(window, { innerWidth: width, innerHeight: height });
  window.dispatchEvent(new Event('resize'));
});
const ROWAN: Knight = { ...RICHARD, look: { ...RICHARD.look, name: 'Rowan' } };
/** a screen that says who stands at the door, if anybody */
const Screen = ({ knight }: { knight: Knight | null }) => { useKnightAtTheDoor(knight); return h(Masthead); };

const scale = vi.fn();
/** what the browser tells whoever watches an element's size: once as they begin, and whenever it changes */
let resized: Map<Element, () => void>;

beforeEach(() => {
  vi.useFakeTimers();
  resized = new Map();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private tell: () => void) {}
    observe(element: Element) { resized.set(element, this.tell); setTimeout(this.tell); }
    disconnect() {}
  });
  worn.skin = style();
  useGameStore.setState({ character: null });
  scale.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ scale } as never);
  sized(1600, 900);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); document.documentElement.removeAttribute('style'); });

describe('the front door', () => {
  it('folds with the window, and tells its stylesheet how', () => {
    const { container } = render(h(FrontDoor, null, 'menu'));
    const door = container.querySelector<HTMLElement>('.door')!, says = (name: string) => parseFloat(door.style.getPropertyValue(name));
    expect(door.dataset.fold).toBe('wide');
    expect(['--unit', '--beside', '--foot'].map(says)).toEqual([1, 660, 900]);
    expect(says('--cx')).toBeCloseTo(1150, 0);
    sized(390, 844);
    expect(door.dataset.fold).toBe('tall');
    expect(says('--unit')).toBeLessThan(.5);
    sized(844, 390);
    expect(door.dataset.fold).toBe('low');
    expect(says('--beside')).toBe(0);
  });

  it('paints a new style at once, and a window that is being pulled about when it has come to rest', () => {
    const first = worn.skin as ReturnType<typeof style>;
    const { container, rerender } = render(h(FrontDoor, null, 'menu'));
    const canvas = container.querySelector('canvas')!;
    act(() => { vi.advanceTimersByTime(1000); }); // (told of the size it has already)
    expect(first.cover).toHaveBeenCalledOnce();
    expect([canvas.width, canvas.height]).toEqual([1600, 900]);
    for (const width of [1500, 1400, 1300]) { sized(width, 900); vi.advanceTimersByTime(100); }
    expect(first.cover).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(200);
    expect(first.cover).toHaveBeenCalledTimes(2);
    expect([canvas.width, canvas.height]).toEqual([1300, 900]);

    const second = worn.skin = style();
    rerender(h(FrontDoor, null, 'menu'));
    expect(second.cover).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1000);
    expect([first.cover.mock.calls.length, second.cover.mock.calls.length]).toEqual([2, 1]);
  });

  it('has its cover painted to the very edge, whatever part of a pixel the window ends on', () => {
    const { container } = render(h(FrontDoor, null, 'menu'));
    const canvas = container.querySelector('canvas')!;
    for (const [width, height, ratio] of [[390, 844, 1], [391, 667, 1.1], [1181, 821, 1.25]]) {
      vi.stubGlobal('devicePixelRatio', ratio);
      sized(width, height);
      vi.advanceTimersByTime(200);
      const { w, h: high } = (worn.skin as ReturnType<typeof style>).cover.mock.lastCall![1], [x, y] = scale.mock.lastCall!;
      expect([canvas.width, canvas.height]).toEqual([Math.round(width * ratio), Math.round(height * ratio)]);
      expect([w * x, high * y]).toEqual([expect.closeTo(canvas.width, 6), expect.closeTo(canvas.height, 6)]);
    }
  });

  it('is measured again as the words get larger', () => {
    const { container } = render(h(FrontDoor, null, 'menu'));
    const door = container.querySelector<HTMLElement>('.door')!;
    expect(door.dataset.fold).toBe('wide');
    document.documentElement.style.fontSize = '30px';
    act(() => resized.get(container.querySelector('.rem')!)!());
    expect(door.dataset.fold).toBe('low');
  });

  it('has whoever plays stand there, as they are, when one comes to it out of their game', () => {
    useGameStore.getState().newGame({ name: 'Rowan', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 });
    const { container, rerender } = render(h(FrontDoor, null, 'options'));
    expect(container.querySelector('.hero')!.textContent).toBe('Rowan');
    rerender(h(FrontDoor, null, h(Screen, { knight: RICHARD })));
    expect(container.querySelector('.hero')!.textContent).toBe('Richard the Strong');
  });

  it('keeps whoever stands there from screen to screen, until another one is called', () => {
    const at = (knight: Knight | null, key: string) => h(FrontDoor, null, h(Screen, { knight, key }));
    const { container, rerender } = render(at(null, 'a'));
    const who = () => container.querySelector('.hero')?.textContent ?? null;
    expect(who()).toBeNull();
    rerender(at(RICHARD, 'b'));
    expect(who()).toBe('Richard the Strong');
    rerender(at(null, 'c'));
    expect(who()).toBe('Richard the Strong');
    rerender(at(ROWAN, 'd'));
    expect(who()).toBe('Rowan');
    vi.advanceTimersByTime(1000);
    expect((worn.skin as ReturnType<typeof style>).cover).toHaveBeenCalledOnce(); // (nor is the cover painted for them)
  });
});
