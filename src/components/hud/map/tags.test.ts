// How the names stand on the large map: beside what they name, and not on top of one another.
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/rng';
import { ABOVE, roomOf, stand, type Tag } from './tags';

const tag = (id: string, left: number, top: number, changes: Partial<Tag> = {}): Tag => ({ id, left, top, wide: 100, high: 20, reach: [10, 10], ...changes });
/** where the middle of a name comes to stand, from what it names, or null if there is no room for it */
const placed = (tags: Tag[], pins: { left: number; top: number }[] = [], before?: Map<string, number>) => {
  const ways = stand(tags, pins, 10, before);
  return Object.fromEntries(tags.map((one) => { const way = ways.get(one.id), room = way === undefined ? null : roomOf(one, way); return [one.id, room && [room.left - one.left, room.top - one.top]]; }));
};
const BELOW = [0, 20], OVER = [0, -20], RIGHT = [60, 0], LEFT = [-60, 0];

describe('a name', () => {
  it('stands below what it names, else above it, else to its right, else to its left, and as a last resort nowhere', () => {
    const taken: { left: number; top: number }[] = [], ways: unknown[] = [];
    for (const next of [[0, 20], [0, -20], [60, 0], [-60, 0]]) {
      ways.push(placed([tag('a', 0, 0)], taken).a);
      taken.push({ left: next[0], top: next[1] });
    }
    expect(ways).toEqual([BELOW, OVER, RIGHT, LEFT]);
    expect(placed([tag('a', 0, 0)], taken).a).toBeNull();
  });

  it('stands beside all of what it names, however far that reaches', () => {
    expect(placed([tag('a', 5, 5, { reach: [80, 40] })]).a).toEqual([0, 50]);
    expect(placed([tag('a', 5, 5, { reach: [80, 40] })], [{ left: 5, top: 55 }, { left: 5, top: -45 }]).a).toEqual([130, 0]);
  });

  it('stands in the midst of a wide stretch of land, or a little higher or lower', () => {
    const land = tag('a', 0, 0, { reach: undefined });
    expect([placed([land]).a, placed([land], [{ left: 0, top: 0 }]).a, placed([land], [{ left: 0, top: 0 }, { left: 0, top: -20 }]).a]).toEqual([[0, 0], [0, -20], [0, 20]]);
    expect(placed([land], [{ left: 0, top: 0 }, { left: 0, top: -20 }, { left: 0, top: 20 }]).a).toBeNull();
  });

  it('can have another way to begin with', () => {
    expect(placed([tag('a', 0, 0, { first: ABOVE })]).a).toEqual(OVER);
    expect(placed([tag('a', 0, 0, { first: ABOVE })], [{ left: 0, top: -20 }]).a).toEqual(BELOW);
  });

  it('stays as it stood as long as it can, and goes to its first way only when it has to move', () => {
    const before = new Map([['a', 2]]), one = tag('a', 0, 0);
    expect(placed([one], [], before).a).toEqual(RIGHT);
    expect(placed([{ ...one, first: ABOVE }], [], before).a).toEqual(RIGHT);
    expect(placed([one], [{ left: 60, top: 0 }], before).a).toEqual(BELOW);
  });
});

describe('several names', () => {
  it('have their place in their order: what matters more is not moved by what matters less', () => {
    const castle = tag('castle', 0, 0), hut = tag('hut', 4, 0);
    expect(placed([castle, hut])).toEqual({ castle: BELOW, hut: OVER });
    expect(placed([hut, castle])).toEqual({ hut: BELOW, castle: OVER });
  });

  it('never lie on one another or on a pin, and as many as can be are there', () => {
    const rnd = mulberry32(7), pins = Array.from({ length: 12 }, () => ({ left: rnd() * 900, top: rnd() * 600 }));
    const tags = Array.from({ length: 60 }, (_, i) => tag(`${i}`, rnd() * 900, rnd() * 600, { wide: 40 + rnd() * 120, high: 14 + rnd() * 12, reach: i % 5 ? [rnd() * 30, rnd() * 30] : undefined }));
    const ways = stand(tags, pins, 10), rooms = tags.flatMap((one) => (ways.has(one.id) ? [{ ...roomOf(one, ways.get(one.id)!), of: one }] : []));
    expect(rooms.length).toBeGreaterThan(20);
    rooms.forEach((a, i) => {
      for (const b of rooms.slice(i + 1)) expect(Math.abs(a.left - b.left) >= (a.of.wide + b.of.wide) / 2 || Math.abs(a.top - b.top) >= (a.of.high + b.of.high) / 2, `${a.of.id} and ${b.of.id}`).toBe(true);
      for (const pin of pins) expect(Math.abs(a.left - pin.left) >= a.of.wide / 2 + 7 || Math.abs(a.top - pin.top) >= a.of.high / 2 + 7, `${a.of.id} and a pin`).toBe(true);
    });
    // (whoever is left out has a name or a pin in each of its ways)
    for (const one of tags.filter(({ id }) => !ways.has(id))) expect(stand([one], [...pins, ...rooms.map(({ left, top }) => ({ left, top }))], 10).size, one.id).toBeLessThanOrEqual(1);
  });
});
