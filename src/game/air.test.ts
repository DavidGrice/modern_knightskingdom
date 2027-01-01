// The air over the realm: each place has one of its own, and it goes over into the next without an edge.
import { afterEach, describe, expect, it } from 'vitest';
import { airAt, mistIn, twilight } from './air';
import { AIRS, FAIR, type Air } from './data/airs';
import { HAZE, hazeReach, worldEnv } from './env';
import { LOTS, placeOn, type RealmPlace } from './realm/plan';

const PLACES = Object.keys(LOTS) as RealmPlace[];
const numbers = (air: Readonly<Air>) => [air.mountains, air.washed, ...air.lamp, ...air.air, air.reach, air.wet, air.snow, air.falls, air.mist, air.dawnMist, air.storm];
/** what the wash does to a middling sky */
const seen = (air: Readonly<Air>) => air.wash.map((v) => 0.5 + (v - 0.5) * air.washed);
afterEach(() => { Object.assign(worldEnv, { time: 0.3, rain: 0, mist: 0 }); });

describe('the air', () => {
  it('is fair at home, out in the open and behind every door', () => {
    expect([airAt(null, 0, 0), airAt('challenge-1', LOTS['template-07'].x, LOTS['template-07'].z), airAt('arena', 0, 0)]).toEqual([FAIR, FAIR, FAIR]);
  });

  it('is that of the place in the middle of each, and no two places have the same', () => {
    for (const id of PLACES) {
      const air = airAt(id, LOTS[id].x, LOTS[id].z);
      numbers(air).forEach((v, i) => expect(v, id).toBeCloseTo(numbers(AIRS[id])[i], 6));
      seen(air).forEach((v, i) => expect(v, id).toBeCloseTo(seen(AIRS[id])[i], 6));
    }
    expect(new Set(PLACES.map((id) => seen(AIRS[id]).map((v) => v.toFixed(2)).join())).size).toBe(PLACES.length);
  });

  it('has no edge anywhere: a step changes it by a hair', () => {
    for (let z = -2000; z <= 2000; z += 400) {
      let was = airAt(placeOn(-2000, z), -2000, z);
      for (let x = -1998; x <= 2000; x += 2) {
        const now = airAt(placeOn(x, z), x, z);
        const most = Math.max(...numbers(now).map((v, i) => Math.abs(v - numbers(was)[i])), ...seen(now).map((v, i) => Math.abs(v - seen(was)[i])));
        expect(most, `${x} ${z}`).toBeLessThan(0.04);
        was = now;
      }
    }
  });

  it('leaves what stands in it nearly its own colors, but about the Rival Castle', () => {
    for (const [id, { lamp, air }] of Object.entries(AIRS)) if (id !== 'template-05') for (const v of [...lamp, ...air]) expect(Math.abs(v - 1), id).toBeLessThanOrEqual(0.15 + 1e-9);
  });

  it('has mist on the river at dawn and dusk, and none at noon or midnight', () => {
    const at = (time: number) => { worldEnv.time = time; return mistIn(AIRS['template-03']); };
    expect([at(0.27) > 0.5, at(0.76) > 0.5, at(0.5), at(0)]).toEqual([true, true, 0, 0]);
    expect(twilight(0.35)).toBeLessThan(0.5);
  });

  it('is as far to see through as the place has it on a clear day, and in rain as anywhere', () => {
    expect(hazeReach(0.6)).toEqual({ near: HAZE.clear.near * 0.6, far: HAZE.clear.far * 0.6 });
    worldEnv.rain = 1;
    expect(hazeReach(0.6)).toEqual(hazeReach());
  });
});
