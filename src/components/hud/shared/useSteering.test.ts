// @vitest-environment happy-dom
// What the keyboard and a gamepad do to something flat that goes on past its edges.
import '@/testing/page';
import { fireEvent, render } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '@/game/store/appStore';
import { errorLog } from '@/lib/errorLog';
import { framesByHand } from '@/testing/frames';
import type { Place } from './useGrasp';
import { useSteering } from './useSteering';

const { later } = framesByHand(), settings = useAppStore.getState().settings;
let clock: number, moved: Place[], steps: number[];
/** the next picture, so many milliseconds later */
const next = (ms = 20) => { clock += ms; later(ms); };
const sum = () => moved.reduce(({ left, top }, by) => ({ left: left + by.left, top: top + by.top }), { left: 0, top: 0 });
const press = (code: string, changes: KeyboardEventInit = {}) => fireEvent.keyDown(window, { code, ...changes }), lift = (code: string) => fireEvent.keyUp(window, { code });
let axes: number[] | null;
const Steered = () => { useSteering({ drag: (by) => { moved.push(by); }, step: (by) => { steps.push(by); } }); return null; };

beforeEach(() => {
  [clock, moved, steps, axes] = [1000, [], [], null];
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  Object.assign(navigator, { getGamepads: () => [axes && { axes, buttons: [] }] });
  useAppStore.setState({ settings: { ...settings } });
  render(h(Steered));
  next();
});
afterEach(() => {
  vi.restoreAllMocks();
  expect(errorLog).toEqual([]);
});

describe('the keys', () => {
  it.each([['ArrowRight', -1, 0], ['ArrowLeft', 1, 0], ['ArrowUp', 0, 1], ['ArrowDown', 0, -1], ['KeyD', -1, 0], ['KeyA', 1, 0], ['KeyW', 0, 1], ['KeyS', 0, -1]])('%s moves over it as long as it is held, and it goes the other way', (code, left, top) => {
    press(code);
    next();
    next();
    lift(code);
    next();
    expect(moved).toHaveLength(2);
    expect(sum()).toEqual({ left: expect.closeTo(left * 36, 6), top: expect.closeTo(top * 36, 6) }); // (900 pixels a second)
  });

  it('one walks with do so by whatever keys those are', () => {
    useAppStore.setState({ settings: { ...settings, keybinds: { ...settings.keybinds, moveForward: 'KeyI' } } });
    press('KeyW');
    next();
    expect(moved).toEqual([]);
    press('KeyI');
    next();
    expect(sum().top).toBeCloseTo(18, 6);
  });

  it('go no faster when two are held, nor far at once after the game has stood still', () => {
    press('ArrowRight');
    press('ArrowDown');
    next();
    expect(Math.hypot(moved[0].left, moved[0].top)).toBeCloseTo(18, 6);
    next(4000);
    expect(Math.hypot(moved[1].left, moved[1].top)).toBeCloseTo(45, 6);
    press('ArrowLeft');
    lift('ArrowDown');
    next();
    expect(moved).toHaveLength(2); // (to both sides is to neither)
  });

  it('plus and minus are a step, with Shift or without, once for each time they are pressed', () => {
    press('Equal', { key: '=' });
    press('Equal', { key: '+', shiftKey: true });
    press('NumpadSubtract', { key: '-' });
    press('Minus', { key: '-', repeat: true });
    press('KeyQ', { key: 'q' });
    expect(steps).toEqual([1, 1, -1]);
  });

  it('are the browser\'s with Ctrl or the command key, and letters where somebody writes', () => {
    press('Equal', { key: '=', ctrlKey: true });
    press('Minus', { key: '-', metaKey: true });
    const field = document.body.appendChild(document.createElement('input'));
    fireEvent.keyDown(field, { code: 'Minus', key: '-' });
    expect(steps).toEqual([]);
    field.remove();
  });
});

describe('a gamepad', () => {
  it('moves over it with the left stick, as fast as that is pushed, and not where it rests', () => {
    axes = [0.2, -0.24, 0, 0];
    next();
    expect(moved).toEqual([]);
    axes = [0.5, 0, 0, 0];
    next();
    axes = [0, -1, 0, 0];
    next();
    axes = [1, 1, 0, 0];
    next();
    expect(moved.map(({ left, top }) => [left + 0, top + 0])).toEqual([[-9, 0], [0, 18], [expect.closeTo(-12.73, 2), expect.closeTo(-12.73, 2)]]);
  });

  it('steps nearer with the right stick pushed away, again while it is held there, and farther with it drawn near', () => {
    axes = [0, 0, 0, -0.5];
    next();
    expect(steps).toEqual([]);
    axes = [0, 0, 0, -0.9];
    for (let i = 0; i < 13; i++) next(); // (the first at once, the next 260 milliseconds later)
    expect(steps).toEqual([1]);
    next();
    expect(steps).toEqual([1, 1]);
    axes = [0, 0, 0, 0];
    next();
    axes = [0, 0, 0, 0.7];
    next();
    expect(steps).toEqual([1, 1, -1]);
  });

  it('need not be there', () => {
    Object.assign(navigator, { getGamepads: undefined });
    press('ArrowUp');
    next();
    expect(moved).toHaveLength(1);
  });
});
