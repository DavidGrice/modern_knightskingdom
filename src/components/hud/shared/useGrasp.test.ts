// @vitest-environment happy-dom
// What a hand does to something flat that goes on past its edges.
import '@/testing/page';
import { fireEvent, render } from '@testing-library/react';
import { createElement as h, useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGrasp, wheelSteps, type Hands } from './useGrasp';

describe('a wheel', () => {
  /** how many steps each of these turns is, one so many milliseconds after the other */
  const turns = (after: number, by: readonly number[], changes: { deltaMode?: number; ctrlKey?: boolean } = {}) => {
    const steps = wheelSteps();
    return by.map((deltaY, i) => steps({ deltaY, deltaMode: 0, ctrlKey: false, ...changes }, 5000 + i * after) + 0);
  };
  const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);

  it.each([53, 66, 100, 120, 150])('is a step for each of its notches, whatever number of pixels the browser says that is: %s', (notch) => {
    expect(turns(150, [notch, notch, notch])).toEqual([-1, -1, -1]); // (toward oneself: farther)
    expect(turns(150, [-notch, -notch, notch, -notch])).toEqual([1, 1, -1, 1]);
  });

  it('can be counted in lines or in pages', () => {
    expect(turns(150, [3, 3, -3], { deltaMode: 1 })).toEqual([-1, -1, 1]);
    expect(turns(150, [1, -1], { deltaMode: 2 })).toEqual([-1, 1]);
  });

  it('that is turned fast goes on as fast', () => {
    expect(sum(turns(12, Array(6).fill(120)))).toBeGreaterThanOrEqual(-8);
    expect(sum(turns(12, Array(6).fill(120)))).toBeLessThanOrEqual(-6);
  });

  it('of a pad, which comes in many small pieces and rolls on by itself, is a step for two and a half times as much as a notch is', () => {
    expect(sum(turns(16, Array(126).fill(-4)))).toBe(2);
    expect(turns(16, Array(62).fill(-4)).every((n) => n === 0)).toBe(true);
    expect(sum(turns(16, Array(16).fill(33)))).toBe(-2);
  });

  it('forgets a small piece when the fingers rest, or turn round', () => {
    expect(sum(turns(400, Array(126).fill(-4)))).toBe(0);
    const steps = wheelSteps(), go = (by: number, at: number) => steps({ deltaY: by, deltaMode: 0, ctrlKey: false }, at);
    for (let i = 0; i < 9; i++) go(25, 1000 + i * 16);
    expect(go(-25, 1160) + 0).toBe(0);
    for (let i = 0; i < 8; i++) expect(go(-25, 1176 + i * 16) + 0).toBe(0);
    expect(go(-25, 1310)).toBe(1); // (and not after two more, as if what went the other way counted for this one)
  });

  it('with Ctrl held is two fingers drawn apart, in much smaller pieces', () => {
    expect(sum(turns(16, Array(20).fill(-1), { ctrlKey: true }))).toBe(2);
    expect(turns(150, [-100, 100], { ctrlKey: true })).toEqual([1, -1]); // (or a real one)
  });
});

describe('a hand on it', () => {
  let did: unknown[][];
  const hands: Hands = { drag: ({ left, top }) => did.push(['drag', left, top]), spread: (times, { left, top }) => did.push(['spread', times, left, top]), rest: () => did.push(['rest']), step: (by, { left, top }) => did.push(['step', by, left, top]) };
  const Flat = ({ on }: { on: Hands }) => { const own = useRef<HTMLDivElement>(null); useGrasp(own, on); return h('div', { ref: own, 'data-testid': 'flat' }); };
  const flat = () => document.querySelector<HTMLElement>('[data-testid=flat]')!;
  const finger = (what: 'down' | 'move' | 'up' | 'cancel', pointerId: number, clientX = 0, clientY = 0, changes = {}) =>
    fireEvent(flat(), new PointerEvent(`pointer${what}`, { bubbles: true, pointerId, clientX, clientY, ...changes }));
  beforeEach(() => {
    did = [];
    Element.prototype.setPointerCapture = vi.fn();
    // (it lies 100 pixels from the left and 50 from the top, and its middle is at 300, 150)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 50, width: 400, height: 200 } as DOMRect);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('moves it along while it is pressed, and holds it when it leaves it', () => {
    render(h(Flat, { on: hands }));
    finger('move', 1, 5, 5);
    finger('down', 1, 200, 100);
    expect([did, vi.mocked(flat().setPointerCapture).mock.calls]).toEqual([[], [[1]]]);
    finger('move', 1, 210, 95);
    finger('move', 1, 900, 95);
    finger('up', 1, 900, 95);
    finger('move', 1, 0, 0);
    expect(did).toEqual([['drag', 10, -5], ['drag', 690, 0], ['rest']]);
  });

  it('lets go of it when the mouse comes back with no button held, or when the browser has taken it away', () => {
    render(h(Flat, { on: hands }));
    finger('down', 1, 200, 100, { pointerType: 'mouse', buttons: 1 });
    finger('move', 1, 210, 95, { pointerType: 'mouse', buttons: 1 });
    finger('move', 1, 300, 95, { pointerType: 'mouse', buttons: 0 });
    finger('move', 1, 400, 95, { pointerType: 'mouse', buttons: 0 });
    expect(did).toEqual([['drag', 10, -5], ['rest']]);
    did = [];
    finger('down', 1, 200, 100);
    fireEvent(flat(), new PointerEvent('lostpointercapture', { pointerId: 1 }));
    finger('move', 1, 210, 95);
    expect(did).toEqual([['rest']]);
  });

  it('does so with the first button of a mouse only', () => {
    render(h(Flat, { on: hands }));
    finger('down', 1, 200, 100, { button: 2 });
    finger('move', 1, 210, 95);
    finger('up', 1, 210, 95, { button: 2 });
    expect(did).toEqual([]);
  });

  it('draws it out with two fingers, about the middle between them, and rests when both have let go', () => {
    render(h(Flat, { on: hands }));
    finger('down', 1, 250, 150);
    finger('down', 2, 350, 150);
    finger('move', 2, 450, 150);
    expect(did).toEqual([['drag', 50, 0], ['spread', 2, 50, 0]]);
    did = [];
    finger('move', 1, 350, 150); // (pressed together again)
    expect(did).toEqual([['drag', 50, 0], ['spread', 0.5, 100, 0]]);
    did = [];
    finger('up', 1, 350, 150);
    expect(did).toEqual([]);
    finger('move', 2, 460, 150); // (the one that is left goes on moving it, and it does not jump)
    finger('cancel', 2);
    expect(did).toEqual([['drag', 10, 0], ['rest']]);
  });

  it('is not led astray by a third finger, or by two at one place', () => {
    render(h(Flat, { on: hands }));
    finger('down', 1, 300, 150);
    finger('down', 2, 300, 150);
    finger('move', 2, 310, 150);
    expect(did).toEqual([['drag', 5, 0]]); // (no number of times as far apart as not at all)
    finger('down', 3, 999, 999);
    did = [];
    finger('move', 3, 0, 0);
    expect(did.flat().filter((n) => typeof n === 'number' && n !== 0 && n !== 1 && n !== 5)).toEqual([]);
  });

  it('turns the wheel about the place it is at, and the page does not go along', () => {
    render(h(Flat, { on: hands }));
    // (this browser gives a turned wheel nothing of where the mouse is)
    const turn = Object.assign(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100 }), {});
    Object.defineProperties(turn, { clientX: { value: 250 }, clientY: { value: 170 }, timeStamp: { value: 9000 } });
    fireEvent(flat(), turn);
    expect([did, turn.defaultPrevented]).toEqual([[['step', 1, -50, 20]], true]);
  });

  it('does what it is there for now, and nothing once it is gone', () => {
    const others: unknown[] = [], { rerender, unmount } = render(h(Flat, { on: hands }));
    rerender(h(Flat, { on: { ...hands, drag: (by) => others.push(by) } }));
    finger('down', 1, 200, 100);
    finger('move', 1, 210, 95);
    expect([did, others]).toEqual([[], [{ left: 10, top: -5 }]]);
    const gone = flat();
    unmount();
    gone.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 5, clientY: 5 }));
    expect(others).toHaveLength(1);
  });
});
