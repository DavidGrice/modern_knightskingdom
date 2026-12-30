import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { clamp, clamp01, nearestTo, ownToWorld, percent, quarterTurnOf, worldToOwn, wrapAngle } from './math';

describe('clamp / clamp01', () => {
  it('limits to the bounds and passes values inside them through', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(42, 0, 10)).toBe(10);
    expect(clamp01(0.25)).toBe(0.25);
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(7)).toBe(1);
  });

  // math.ts documents both of these as the reason it is a ternary, not Math.max/Math.min
  it('keeps -0 as -0 and lets NaN through', () => {
    expect(Object.is(clamp(-0, -1, 1), -0)).toBe(true);
    expect(Object.is(clamp01(-0), -0)).toBe(true);
    expect(Number.isNaN(clamp(NaN, 0, 1))).toBe(true);
    expect(Number.isNaN(clamp01(NaN))).toBe(true);
  });
});

describe('wrapAngle', () => {
  it('leaves angles already in [-PI, PI] untouched, including the end points', () => {
    for (const a of [0, 1, -1, Math.PI, -Math.PI, 3, -3]) expect(wrapAngle(a)).toBe(a);
  });

  it('folds any angle into [-PI, PI] without changing its direction', () => {
    for (let a = -40; a <= 40; a += 0.37) {
      const w = wrapAngle(a);
      expect(w).toBeGreaterThanOrEqual(-Math.PI);
      expect(w).toBeLessThanOrEqual(Math.PI);
      expect(Math.cos(w)).toBeCloseTo(Math.cos(a), 9);
      expect(Math.sin(w)).toBeCloseTo(Math.sin(a), 9);
    }
  });

  it('unwinds multiple whole turns', () => {
    expect(wrapAngle(0.5 + 10 * 2 * Math.PI)).toBeCloseTo(0.5, 9);
    expect(wrapAngle(-0.5 - 7 * 2 * Math.PI)).toBeCloseTo(-0.5, 9);
  });
});

describe('ownToWorld', () => {
  it('puts a spot of something where three puts it', () => {
    const thing = new THREE.Object3D();
    for (const turn of [0, 0.7, Math.PI / 2, 3, -2]) {
      thing.position.set(4, 0, -7);
      thing.rotation.y = turn;
      thing.updateMatrixWorld();
      const { x, z } = thing.localToWorld(new THREE.Vector3(1.5, 0, -2.5));
      expect(ownToWorld({ x: 4, z: -7, turn }, 1.5, -2.5)).toEqual({ x: expect.closeTo(x, 9), z: expect.closeTo(z, 9) });
    }
    expect(ownToWorld({ x: 1, z: 2 }, 3, 4)).toEqual({ x: 4, z: 6 });
  });

  it('and worldToOwn finds the spot again', () => {
    for (const turn of [0, 0.7, Math.PI / 2, 3, -2]) {
      const thing = { x: 4, z: -7, turn }, { x, z } = ownToWorld(thing, 1.5, -2.5);
      expect(worldToOwn(thing, x, z)).toEqual({ u: expect.closeTo(1.5, 9), v: expect.closeTo(-2.5, 9) });
    }
    expect(worldToOwn({ x: 1, z: 2 }, 4, 6)).toEqual({ u: 3, v: 4 });
  });
});

describe('nearestTo', () => {
  it('is the nearest of them as the crow flies, the first of two that are as near, and nobody where there is none', () => {
    const [a, b, c] = [{ x: 0, z: 5 }, { x: 3, z: 3 }, { x: -3, z: 3 }];
    expect(nearestTo({ x: 0, z: 0 }, [a, b, c])).toBe(b);
    expect(nearestTo({ x: -1, z: 4 }, [a, b, c])).toBe(a);
    expect(nearestTo({ x: 0, z: 0 }, [])).toBeNull();
  });
});

describe('percent', () => {
  it('says a share in whole percents', () => {
    expect([0, .05 * 3, .286, 1, 1.25].map(percent)).toEqual(['0%', '15%', '29%', '100%', '125%']);
  });
});

describe('quarterTurnOf', () => {
  it('is the quarter turn next to a turn, from 0 to 3, however often round that goes and whichever way', () => {
    for (let turn = -20; turn <= 20; turn += 0.13) {
      const quarter = quarterTurnOf(turn);
      expect([0, 1, 2, 3]).toContain(quarter);
      expect(Math.abs(wrapAngle(turn - quarter * (Math.PI / 2)))).toBeLessThanOrEqual(Math.PI / 4 + 1e-9);
    }
    expect([-1, 1, 5].map((quarters) => quarterTurnOf(quarters * (Math.PI / 2)))).toEqual([3, 1, 1]);
  });
});
