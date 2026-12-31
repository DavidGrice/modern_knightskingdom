import { describe, expect, it } from 'vitest';
import { WORLD_DESTINATIONS, turnOf } from '@/game/data/worlds';
import { boxOf, depthIn, farFrom, farFromAll, HOME_REACH, inRealm, LOTS, lotOf, placeFrom, placeOn, rotTurned, turned, yawTurned, type RealmPlace } from './plan';

const places = Object.keys(LOTS) as RealmPlace[];

describe('the plan of the realm', () => {
  it('gives each place a square of its own, with open country between any two and round the homestead', () => {
    const home = { x0: -HOME_REACH, x1: HOME_REACH, z0: -HOME_REACH, z1: HOME_REACH };
    const boxes = [['home', home] as const, ...places.map((place) => [place, boxOf(LOTS[place])] as const)];
    for (const [i, [a, one]] of boxes.entries()) for (const [b, other] of boxes.slice(i + 1)) {
      const apart = Math.max(one.x0 - other.x1, other.x0 - one.x1, one.z0 - other.z1, other.z0 - one.z1);
      expect(apart, `${a} and ${b}`).toBeGreaterThanOrEqual(32);
    }
  });

  it("has every edge on the country's own squares", () => {
    for (const place of places) for (const edge of Object.values(boxOf(LOTS[place]))) expect(Math.abs(edge % 4), place).toBe(0);
  });

  it('is where each of them lies in the game', () => {
    for (const { id, origin, quarters = 0 } of WORLD_DESTINATIONS) {
      const it = lotOf(id);
      expect(inRealm(id)).toBe(!!it);
      if (it) expect([origin.x, origin.z, quarters, Math.cos(turnOf(id)), Math.sin(turnOf(id))])
        .toEqual([it.x, it.z, it.quarters, ...[Math.cos, Math.sin].map((of) => expect.closeTo(of(-it.quarters * (Math.PI / 2)), 9))]);
    }
  });

  it('knows which place a spot is in, and how far it is from one', () => {
    for (const place of places) {
      const { x, z, halfX, halfZ } = LOTS[place];
      expect([placeOn(x, z), placeOn(x + halfX, z - halfZ), placeOn(x + halfX + 1, z)]).toEqual([place, place, null]);
      expect([farFrom(place, x, z), farFrom(place, x + halfX + 3, z), farFrom(place, x + halfX + 3, z + halfZ + 4), farFromAll(x, z)]).toEqual([0, 3, 5, 0]);
    }
    expect(placeOn(0, 0)).toBe(null);
    expect(depthIn({ x0: 0, x1: 10, z0: 0, z1: 20 }, 3, 9)).toBe(3);
  });
});

describe('going from one place to another', () => {
  const { x, z, halfX } = LOTS['template-01'], edge = x - halfX;

  it('is a matter of a few steps past the edge, either way, so that nobody on the line itself flickers', () => {
    expect([edge - 1, edge + 1, edge + 3.9, edge + 4].map((at) => placeFrom(null, at, z))).toEqual([null, null, null, 'template-01']);
    expect([edge + 1, edge - 1, edge - 3.9, edge - 4].map((at) => placeFrom('template-01', at, z))).toEqual(['template-01', 'template-01', 'template-01', null]);
  });

  it('is not for whoever is behind a door of its own', () => {
    for (const place of ['dungeon', 'arena', 'challenge-3', 'template-09']) expect([inRealm(place), placeFrom(place, x, z)]).toEqual([false, place]);
  });
});

/** a step the way somebody looks (facing.ts) */
const headingOf = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

describe('a quarter turn of the map', () => {
  it('takes the north to the east, and a way of looking with it', () => {
    const near = (n: number) => expect.closeTo(n, 9);
    expect([0, 1, 2, 3, 4].map((q) => turned({ x: 0, z: -5 }, q))).toEqual([{ x: 0, z: -5 }, { x: 5, z: 0 }, { x: 0, z: 5 }, { x: -5, z: 0 }, { x: 0, z: -5 }]);
    for (const q of [0, 1, 2, 3]) for (const yaw of [0, 0.4, 3, -2]) {
      const ahead = headingOf(yaw), after = headingOf(yawTurned(yaw, q)), want = turned(ahead, q);
      expect({ x: after.x, z: after.z }).toEqual({ x: near(want.x), z: near(want.z) });
      expect(Math.abs(yawTurned(yaw, q))).toBeLessThanOrEqual(Math.PI);
    }
    expect([0, 1, 2, 3].map((q) => rotTurned(0, q))).toEqual([0, 3, 2, 1]);
  });
});
