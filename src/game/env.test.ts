import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { daylight, skyLight, worldEnv, type Light, type RGB } from './env';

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
    expect(strength(struck.air)).toBeGreaterThan(strength(clear.lamp) + strength(clear.air) / 2);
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
