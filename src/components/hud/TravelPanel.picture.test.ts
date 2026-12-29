// @vitest-environment happy-dom
import '@/testing/page';
import { createElement } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { framesByHand } from '@/testing/frames';
import { pen } from '@/testing/pen';
import { pictureOf } from './placePicture';
import { PlacePicture } from './TravelPanel';

const frames = framesByHand();
/** what was drawn on the card */
let shown: unknown[] = [];
beforeEach(() => {
  shown = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    const { g } = pen();
    g.drawImage = ((picture: unknown) => { shown.push(picture); }) as never;
    return g as never;
  });
});
afterEach(() => { vi.restoreAllMocks(); });

it('is painted on the card a little in every frame, and no more once it is done or the card is gone', () => {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (now += 0.05));
  const card = render(createElement(PlacePicture, { id: 'queens-gardens', name: "The Queen's Gardens" }));
  expect(screen.getByRole('img', { name: "The Queen's Gardens" })).toBeTruthy();
  frames.later();
  frames.later();
  expect([shown.length, frames.waiting()]).toEqual([2, 1]);
  card.unmount();
  expect(frames.waiting()).toBe(0);
  // the next time it goes on from there
  render(createElement(PlacePicture, { id: 'queens-gardens', name: '' }));
  for (let i = 0; i < 2000 && frames.waiting(); i++) frames.later();
  expect(shown.length).toBeGreaterThan(20);
  const { picture, isDone } = pictureOf('queens-gardens', 0)!;
  expect([isDone, frames.waiting()]).toEqual([true, 0]);
  expect(new Set(shown)).toEqual(new Set([picture]));
});
