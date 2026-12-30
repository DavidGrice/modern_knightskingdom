// The pictures of the places the game has laid itself, as strokes of a pen: what is drawn, and what hides what.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OWN_DESTINATIONS } from '@/game/data/worlds';
import type { Brick } from '@/game/data/builds';
import { mazeOf } from '@/game/gardens/maze';
import { browserToPaintIn } from '@/testing/pen';
import { laidOut, PICTURE, pictureOf } from './placePicture';

vi.mock('@/game/gardens/maze', async (original) => {
  const real = await original<typeof import('@/game/gardens/maze')>();
  return { ...real, mazeOf: vi.fn(real.mazeOf) };
});

const IDS = OWN_DESTINATIONS.map(({ id }) => id);
afterEach(() => { vi.unstubAllGlobals(); });

describe('the picture of such a place on the travel map', () => {
  it('can be drawn of each of them, without a number that is none, a little at a time, and is drawn once', () => {
    const wrong: string[] = [];
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now++); // (a millisecond to every step)
    browserToPaintIn(wrong);
    expect(pictureOf('template-01', 8)).toBeNull();
    for (const id of IDS) {
      const { picture, isDone } = pictureOf(id, 8)!;
      expect([picture.width, picture.height, isDone]).toEqual([...PICTURE, false]);
      const went = now;
      expect(pictureOf(id)).toEqual({ picture, isDone: true });
      expect(now - went).toBeGreaterThan(1000); // so many steps there are to break off after
      const done = now;
      expect(pictureOf(id)!.picture).toBe(picture);
      expect(now - done).toBeLessThan(3);
    }
    expect(wrong).toEqual([]);
    vi.mocked(performance.now).mockRestore();
  });

  it("gives no maze away that anybody will walk in: a game's first day is 0, and theirs is before that", () => {
    const days = vi.mocked(mazeOf).mock.calls.map(([day]) => day);
    expect(days.length).toBeGreaterThan(0);
    for (const day of days) {
      expect(day).toBeLessThan(0);
      for (let to = 0; to < 40; to++) expect(mazeOf(to).ways).not.toEqual(mazeOf(day).ways);
    }
  });

  it('draws what stands higher after what is lower, and what is nearer after what is behind it', () => {
    const at = (up: number, z: number): Brick => ({ what: 'basic/00_l300500', at: [0, up, z], colour: '#ff0000' });
    const laying = laidOut([at(3, 0), at(0, 5), at(0, -5), at(3, -2)], [{ x0: 0, y0: 9, z0: 0, x1: 1, y1: 10, z1: 1, colour: '#00ff00' }]);
    let step = laying.next();
    while (!step.done) step = laying.next();
    const order = step.value.map(({ y0, z0 }) => [y0, z0]);
    expect(order).toEqual([...order].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
    expect(order.length).toBeGreaterThanOrEqual(5);
    expect(order.at(-1)).toEqual([9, 0]);
  });
});
