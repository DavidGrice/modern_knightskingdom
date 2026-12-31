import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clockLabel, dateLabel, daylight, hourInTheSky, skyLight, worldEnv, type Light, type RGB } from './env';

const clear = { time: 0.5, rain: 0, flash: 0 };
beforeEach(() => { Object.assign(worldEnv, clear); });
afterEach(() => { Object.assign(worldEnv, clear); });

const at = (time: number, more: Partial<typeof clear> = {}): Light => {
  Object.assign(worldEnv, clear, { time }, more);
  return daylight();
};
const strength = ([r, g, b]: RGB) => (r + g + b) / 3;

describe('daylight', () => {
  it('comes of a sun that rises in the east, stands over the south at noon, and goes down in the west', () => {
    const [east, south, west] = [0.25, 0.5, 0.75].map((time) => at(time).from.map((v) => Math.round(v * 100) / 100 + 0));
    expect([east, west]).toEqual([[1, 0, 0], [-1, 0, 0]]);
    expect(south[0]).toBe(0);
    expect(south[2]).toBeGreaterThan(0); // (+z is south)
    expect(south[1]).toBeGreaterThan(south[2]);
  });

  it('is that of a moon by night, which goes the same way, from sundown to sunrise', () => {
    for (const time of [0, 0.1, 0.3, 0.6]) expect(at(time).from).toEqual(at((time + 0.5) % 1).from.map((v) => expect.closeTo(v, 9)));
    expect(at(0.76).from[0]).toBeGreaterThan(0.99);
  });

  it('has the lamp in the sky out while it changes from sun to moon and back: no shadow jumps to the other side', () => {
    for (const time of [0.25, 0.75]) expect(at(time).lamp).toEqual([0, 0, 0]);
  });

  it('goes over from hour to hour without a jump, all the way round, and is never less than one can see by', () => {
    const steps = 2880, hour = (i: number) => at((i % steps) / steps);
    for (let i = 0; i < steps; i++) {
      const [now, next] = [hour(i), hour(i + 1)];
      for (const part of ['lamp', 'air'] as const) next[part].forEach((v, c) => expect(Math.abs(v - now[part][c]), `${part} at ${i / steps}`).toBeLessThan(0.05));
      expect(strength(now.air)).toBeGreaterThan(0.2);
      expect(Math.hypot(...now.from)).toBeCloseTo(1, 9);
    }
  });

  it('is brighter by day than by night, and the shade by day than all there is of light by night', () => {
    const [noon, midnight] = [at(0.5), at(0)];
    expect(strength(noon.air)).toBeGreaterThan(strength(midnight.air) + strength(midnight.lamp));
    expect(strength(noon.lamp)).toBeGreaterThan(strength(noon.air)); // (there are shadows)
  });

  it('is grey in the rain, with little of the sun in it; and lightning makes all of it bright', () => {
    const [clear, rain, struck] = [at(0.5), at(0.5, { rain: 1 }), at(0, { rain: 1, flash: 1 })];
    expect(strength(rain.lamp)).toBeLessThan(strength(clear.lamp) / 2);
    expect(strength(rain.air)).toBeGreaterThan(strength(clear.air) / 2);
    expect(strength(struck.air) + strength(struck.lamp)).toBeGreaterThan(strength(clear.lamp) + strength(clear.air) / 2);
  });

  it('comes from the side of the bolt for that moment by night, and goes back to the moon with no jump; by day the sun stays the lamp', () => {
    worldEnv.bolt = Math.PI / 2; // (in the east)
    const struck = at(0.1, { rain: 1, flash: 1 });
    expect(struck.from[0]).toBeGreaterThan(0.7);
    expect(Math.hypot(...struck.from)).toBeCloseTo(1, 9);
    expect(strength(struck.lamp)).toBeGreaterThan(strength(struck.air)); // (hard shadows)
    let was = struck;
    for (let flash = 1; flash >= 0; flash -= 0.01) {
      const now = at(0.1, { rain: 1, flash });
      expect(Math.abs(strength(now.lamp) - strength(was.lamp))).toBeLessThan(0.12);
      // (the lamp is out as it goes over from one side to the other)
      if (now.from.join() !== was.from.join()) expect(strength(now.lamp) + strength(was.lamp)).toBeLessThan(0.15);
      was = now;
    }
    expect(at(0.1, { rain: 1, flash: 0 })).toEqual(at(0.1, { rain: 1 }));
    expect(at(0.5, { rain: 1, flash: 1 }).from).toEqual(at(0.5).from);
    worldEnv.bolt = 0;
  });
});

describe('the hour as it is told', () => {
  it('is that of a clock, a minute at a time or as many as one asks for', () => {
    expect([0, 0.25, 0.5, 0.999, 14.35 / 24].map((time) => clockLabel(time))).toEqual(['00:00', '06:00', '12:00', '23:58', '14:21']);
    expect([0, 0.25, 0.999, 14.35 / 24].map((time) => clockLabel(time, 10))).toEqual(['00:00', '06:00', '23:50', '14:20']);
    // a time that is a whole ten minutes is told as that, though it may be a hair short of it as a number
    for (let tens = 0; tens < 144; tens++) expect(clockLabel((tens * 10) / 1440, 10)).toBe(`${String(Math.floor(tens / 6)).padStart(2, '0')}:${tens % 6}0`);
  });

  it('comes with the day, of which the first is day 1', () => {
    expect([dateLabel(0, 0.5), dateLabel(11, 0.6)]).toEqual(['Day 1, 12:00', 'Day 12, 14:20']);
  });

  it('is where the sun stands, from north as a clock goes, and by night the moon', () => {
    const told = (time: number) => { Object.assign(worldEnv, clear, { time }); return hourInTheSky(); };
    expect(told(0.25)).toEqual({ bearing: expect.closeTo(90, 6), night: false });
    expect(told(0.5)).toEqual({ bearing: expect.closeTo(180, 6), night: false });
    expect(told(0.749)!.bearing).toBeCloseTo(270, 0);
    expect([told(0.76), told(0)].map((hour) => hour!.night)).toEqual([true, true]);
    expect(told(0)!.bearing).toBeCloseTo(180, 6); // (it goes the same way)
  });

  it('goes on from the east to the west by day and by night, and never counts back', () => {
    for (const rises of [0.25, 0.75]) {
      const way = Array.from({ length: 49 }, (_, i) => { Object.assign(worldEnv, clear, { time: (rises + 0.001 + i * 0.01) % 1 }); return hourInTheSky()!.bearing; });
      expect(way).toEqual([...way].sort((a, b) => a - b));
      expect([Math.round(way[0]), way.at(-1)! < 270, way.at(-1)! > 250]).toEqual([90, true, true]);
    }
  });

  it('is told by nothing under the ground', () => {
    worldEnv.under = 1;
    expect(hourInTheSky()).toBeNull();
    worldEnv.under = 0.3; // (on the way down one still sees the sky)
    expect(hourInTheSky()).not.toBeNull();
    worldEnv.under = 0;
  });
});

describe('the light on the sky', () => {
  const sky = (time: number, more: Partial<typeof clear> = {}) => { at(time, more); return skyLight(); };
  it('leaves it by day as it was painted, dims it in the rain, and darkens it by night but for a flash', () => {
    expect(sky(0.5)).toEqual([1, 1, 1]);
    expect(strength(sky(0.5, { rain: 1 }))).toBeLessThan(0.6);
    expect(strength(sky(0))).toBeLessThan(0.15);
    expect(strength(sky(0, { flash: 1 }))).toBeGreaterThan(0.5);
  });
  it('never makes it brighter than it was painted', () => {
    for (let time = 0; time < 1; time += 0.05) for (const v of sky(time, { flash: 1 })) expect(v).toBeLessThanOrEqual(1);
  });
});
