// @vitest-environment happy-dom
import '@/testing/page';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useMeasures } from './useMeasures';

/** whoever watches the size of an element, and what tells them of it */
const watched = new Map<Element, () => void>();
beforeEach(() => {
  watched.clear();
  document.documentElement.removeAttribute('style');
  vi.stubGlobal('ResizeObserver', class {
    seen: Element[] = [];
    constructor(private tell: () => void) {}
    observe(it: Element) { this.seen.push(it); watched.set(it, this.tell); }
    disconnect() { this.seen.forEach((it) => watched.delete(it)); }
  });
});

const rem = document.createElement('i');
const measure = () => renderHook(() => useMeasures({ current: rem }));
const sized = (innerWidth: number, innerHeight: number) => act(() => {
  Object.assign(window, { innerWidth, innerHeight });
  window.dispatchEvent(new Event('resize'));
});

it('is the window and one rem, told anew when either changes and at no other time', () => {
  sized(1600, 900);
  const { result } = measure(), first = result.current;
  expect(first).toEqual({ width: 1600, height: 900, rem: 16, notch: 0 });
  sized(1600, 900);
  expect(result.current).toBe(first);
  sized(390, 664);
  expect(result.current).toEqual({ width: 390, height: 664, rem: 16, notch: 0 });
  document.documentElement.style.fontSize = '24px'; // (larger words: the window is as it was)
  act(() => watched.get(rem)!());
  expect(result.current).toEqual({ width: 390, height: 664, rem: 24, notch: 0 });
});

it('is asked for no longer once the screen has gone', () => {
  const heard = vi.spyOn(window, 'addEventListener'), unheard = vi.spyOn(window, 'removeEventListener');
  const { unmount } = measure(), [, again] = heard.mock.calls.find(([what]) => what === 'resize')!;
  expect(watched.has(rem)).toBe(true);
  unmount();
  expect(watched.has(rem)).toBe(false);
  expect(unheard.mock.calls).toContainEqual(['resize', again]);
});
