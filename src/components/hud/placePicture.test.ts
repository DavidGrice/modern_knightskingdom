// The pictures of the places the game has laid itself, as strokes of a pen: what is drawn, and what hides what.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OWN_DESTINATIONS } from '@/game/data/worlds';
import type { Brick } from '@/game/data/builds';
import { mazeOf, SIDE } from '@/game/gardens/maze';
import { MAZE, METRES } from '@/game/gardens/plan';
import { browserToPaintIn, pen } from '@/testing/pen';
import { boxesOf, bricksOnMap, PICTURE, pictureOf } from './placePicture';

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
    const order = boxesOf([at(3, 0), at(0, 5), at(0, -5), at(3, -2)]).map(({ y0, z0 }) => [y0, z0]);
    expect(order).toEqual([...order].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
    expect(order.length).toBeGreaterThanOrEqual(4);
  });
});

describe('the map in play', () => {
  let drawn: { colour: string; x: number; y: number }[] = [];
  /** a pen that notes where each face begins, and in what colour */
  function noting() {
    drawn = [];
    const { g, wrong } = pen();
    return { wrong, g: new Proxy(g, {
      get: (to, what) => (what === 'moveTo' ? (x: number, y: number) => { drawn.push({ colour: String(to.fillStyle), x, y }); } : Reflect.get(to, what)),
      set: (to, what, value) => Reflect.set(to, what, value),
    }) };
  }
  beforeEach(() => { drawn = []; });

  it("does not give away the maze of the day: it is a closed square there", () => {
    const { g, wrong } = noting();
    bricksOnMap(g, 'queens-gardens', false, 1, 0, 0);
    expect(wrong).toEqual([]);
    // the last there is lies over all of it, from its corner on
    const { x, y } = drawn.at(-1)!;
    expect([x, y]).toEqual([(MAZE.x - SIDE / 2) * METRES.stud, (MAZE.z - SIDE / 2) * METRES.stud].map((v) => expect.closeTo(v, 6)));
    expect(drawn.length).toBeGreaterThan(1000);
  });

  it('shows of the Deeps the mine to whoever is down there, and what is in the open to whoever is not', () => {
    const lake = { x: 12 * METRES.stud, y: -140 * METRES.stud }, near = () => drawn.filter(({ x, y }) => Math.hypot(x - lake.x, y - lake.y) < 5).length;
    bricksOnMap(noting().g, 'jewel-deeps', true, 1, 0, 0);
    const below = near(), yard = drawn.filter(({ y }) => y > 2).length;
    bricksOnMap(noting().g, 'jewel-deeps', false, 1, 0, 0);
    expect(below).toBeGreaterThan(20);
    expect(near()).toBeGreaterThan(0); // (the winding tower stands over it)
    expect(yard).toBe(0);
    expect(drawn.filter(({ y }) => y > 2).length).toBeGreaterThan(100);
  });

  it('has nothing of a place with a landscape from the original', () => {
    bricksOnMap(noting().g, 'template-01', false, 1, 0, 0);
    expect(drawn).toEqual([]);
  });
});
