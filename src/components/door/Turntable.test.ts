// @vitest-environment happy-dom
// The knight on the stage is turned with whatever one has: mouse, finger, the keyboard, or two buttons.
import '@/testing/page';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { turntable } from './turntable';
import Turntable from './Turntable';

const ROUND = 2 * Math.PI;
const onWalk = vi.fn();
const open = (walks = false) => render(h(Turntable, { walks, onWalk }));
const knight = () => screen.getByRole('slider', { name: 'Turn your knight' });
/** what is said of how they stand: the side one sees, and how far round they are (degrees) */
const says = () => [knight().getAttribute('aria-valuetext'), Number(knight().getAttribute('aria-valuenow'))];

beforeEach(() => {
  turntable.turn = 0;
  onWalk.mockClear();
  Element.prototype.setPointerCapture = vi.fn();
});

describe('the stage', () => {
  it('turns them as far as they are pulled, by the finger that has hold of them', () => {
    open();
    const finger = (what: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', clientX: number, pointerId = 1, button = 0) => fireEvent[what](knight(), { clientX, pointerId, button });
    finger('pointerMove', 50); // (nobody has hold of them yet)
    expect(turntable.turn).toBe(0);
    finger('pointerDown', 100);
    expect(knight().setPointerCapture).toHaveBeenCalledWith(1); // (held on to, however far the finger goes)
    finger('pointerMove', 150);
    finger('pointerMove', 200);
    expect(turntable.turn).toBeCloseTo(1.2, 9);
    expect(says()).toEqual(['From their right', 69]);
    finger('pointerDown', 0, 2); // a second finger
    finger('pointerMove', 90, 2);
    finger('pointerUp', 90, 2);
    expect(turntable.turn).toBeCloseTo(1.2, 9);
    finger('pointerMove', 100);
    expect(turntable.turn).toBeCloseTo(0, 9);
    finger('pointerUp', 100);
    finger('pointerMove', 300);
    expect(turntable.turn).toBeCloseTo(0, 9);
    finger('pointerDown', 100, 1, 2); // the other button
    finger('pointerMove', 300);
    expect(turntable.turn).toBeCloseTo(0, 9);
    finger('pointerDown', 100, 3);
    finger('pointerCancel', 100, 3); // (the browser has taken the finger away)
    finger('pointerMove', 300, 3);
    expect(turntable.turn).toBeCloseTo(0, 9);
  });

  it.each([
    ['ArrowRight', 1, 1 / 24], ['ArrowUp', 1, 1 / 24], ['ArrowLeft', 1, -1 / 24], ['ArrowDown', 1, -1 / 24], ['PageUp', 1, 1 / 4], ['PageDown', 1, -1 / 4],
    ['ArrowRight', 6, 1 / 4],
  ])('with the keyboard: %s, %i times', (key, times, rounds) => {
    open();
    for (let i = 0; i < times; i++) expect(fireEvent.keyDown(knight(), { key })).toBe(false); // (kept from the page)
    expect(turntable.turn).toBeCloseTo(rounds * ROUND, 9);
  });

  it('faces one again at a key, the shortest way, or turns its back, and leaves all other keys alone', () => {
    open();
    turntable.turn = ROUND * 1.8;
    fireEvent.keyDown(knight(), { key: 'Home' });
    expect(turntable.turn).toBeCloseTo(ROUND * 2, 9);
    expect(says()).toEqual(['From the front', 0]);
    fireEvent.keyDown(knight(), { key: 'End' });
    expect(turntable.turn).toBeCloseTo(ROUND * 2.5, 9);
    expect(says()).toEqual(['From behind', 180]);
    for (const key of ['Tab', 'Enter', 'Escape', 'a']) expect(fireEvent.keyDown(knight(), { key }), key).toBe(true);
    expect(turntable.turn).toBeCloseTo(ROUND * 2.5, 9);
  });

  it('turns them an eighth of the way round at a button, to either side', () => {
    open();
    const to = (side: string) => fireEvent.click(screen.getByRole('button', { name: `Turn them to the ${side}` }));
    to('left');
    expect(turntable.turn).toBeCloseTo(-ROUND / 8, 9);
    to('left');
    expect(says()).toEqual(['From their left', 270]);
    for (let i = 0; i < 4; i++) to('right');
    expect(says()).toEqual(['From their right', 90]);
  });

  it('has them walk, or stand again', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Let them walk' }));
    expect(onWalk.mock.calls).toEqual([[true]]);
    cleanup();
    open(true);
    fireEvent.click(screen.getByRole('button', { name: 'Let them stand' }));
    expect(onWalk.mock.lastCall).toEqual([false]);
  });

  it('is left as it was found: whoever stands there next faces one, and no further round than need be', () => {
    for (const [from, to] of [[2.2, 0], [4, ROUND], [-1, 0], [ROUND * 3.4, ROUND * 3]]) {
      const { unmount } = open();
      turntable.turn = from;
      unmount();
      expect(turntable.turn, String(from)).toBeCloseTo(to, 9);
    }
  });
});
