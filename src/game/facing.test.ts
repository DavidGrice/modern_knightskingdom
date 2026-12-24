import { describe, expect, it } from 'vitest';
import { wrapAngle } from '@/lib/math';
import { atPost, EAST, figureTurn, inFrontOf, keepWatch, NORTH, SOUTH, WEST, yawTo } from './facing';

const off = (a: number, b: number) => Math.abs(wrapAngle(a - b));
const forward = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const HERE = { x: 12, z: -7 };

describe('a yaw is the way somebody looks', () => {
  it('0 is north (-z), and it grows to his left', () => {
    const at: [number, number, number][] = [[NORTH, 0, -1], [WEST, -1, 0], [SOUTH, 0, 1], [EAST, 1, 0]];
    for (const [yaw, x, z] of at) {
      expect(forward(yaw).x).toBeCloseTo(x);
      expect(forward(yaw).z).toBeCloseTo(z);
      expect(off(yawTo(HERE, { x: HERE.x + 5 * x, z: HERE.z + 5 * z }), yaw)).toBeLessThan(1e-9);
    }
  });

  it("a figure, whose face is on its model's +z side, is turned half round from it", () => {
    for (const yaw of [NORTH, WEST, SOUTH, EAST, 0.7, -2.9]) {
      const turn = figureTurn(yaw);
      const face = { x: Math.sin(turn), z: Math.cos(turn) }; // +z, turned about y
      expect(face.x).toBeCloseTo(forward(yaw).x);
      expect(face.z).toBeCloseTo(forward(yaw).z);
    }
  });

  it('two people who meet look at each other, a step or two apart', () => {
    for (const yaw of [NORTH, WEST, SOUTH, EAST, 0.7]) {
      const who = { ...HERE, yaw };
      const visitor = inFrontOf(who);
      expect(Math.hypot(visitor.x - who.x, visitor.z - who.z)).toBeCloseTo(2.4);
      expect(off(visitor.yaw, yawTo(visitor, who))).toBeLessThan(1e-9);
      expect(off(who.yaw, yawTo(who, visitor))).toBeLessThan(1e-9);
    }
  });
});

describe('somebody at his post', () => {
  const POST = { ...HERE, yaw: WEST };
  const beside = (dx: number, dz: number) => ({ x: HERE.x + dx, z: HERE.z + dz });
  const watching = (w: ReturnType<typeof atPost>, visitor: { x: number; z: number } | null, seconds: number, dt = 1 / 30) => {
    for (let t = 0; t < seconds; t += dt) keepWatch(w, POST, visitor, dt);
    return w.yaw;
  };

  it('looks out from it with nobody by, and at whoever comes up to him', () => {
    const w = atPost(POST.yaw);
    expect(watching(w, null, 1)).toBe(WEST);
    expect(watching(w, beside(5.1, 0), 1)).toBe(WEST);
    expect(off(watching(w, beside(4.9, 0), 2), EAST)).toBeLessThan(0.03);
  });

  it('does not lose sight of him at the very edge: he turns back only when his visitor is well away', () => {
    const w = atPost(POST.yaw);
    watching(w, beside(4.9, 0), 2);
    expect(off(watching(w, beside(6.9, 0), 2), EAST)).toBeLessThan(0.03);
    expect(off(watching(w, beside(7.1, 0), 2), WEST)).toBeLessThan(0.03);
    expect(off(watching(w, beside(6.9, 0), 2), WEST)).toBeLessThan(0.03);
  });

  it('lets him take a step aside without turning, and turns all the way after a longer walk', () => {
    const w = atPost(POST.yaw);
    const facing = watching(w, beside(3, 0), 2);
    expect(watching(w, beside(3, 1.5), 2)).toBe(facing); // 27 degrees round
    expect(off(watching(w, beside(3, 3), 2), yawTo(HERE, beside(3, 3)))).toBeLessThan(0.03); // 45
  });

  it('turns the short way round, a frame of any length at a time, and never past it', () => {
    const w = atPost(-3); // a little east of south, his visitor a little west of it
    const visitor = beside(-0.6, 3);
    const want = yawTo(HERE, visitor);
    expect(want).toBeGreaterThan(2.9);
    keepWatch(w, { ...HERE, yaw: -3 }, visitor, 1 / 30);
    expect(w.yaw).toBe(-3); // within the step aside he is allowed
    const u = atPost(-2.2);
    let last = off(u.yaw, want);
    for (const dt of [1 / 60, 1 / 30, 0.1, 1 / 30, 1 / 30]) {
      keepWatch(u, { ...HERE, yaw: -2.2 }, visitor, dt);
      expect(u.yaw).toBeLessThan(-2.2); // on through south, not back through north
      expect(off(u.yaw, want)).toBeLessThan(last);
      last = off(u.yaw, want);
    }
    keepWatch(u, { ...HERE, yaw: -2.2 }, visitor, 5);
    expect(off(u.yaw, want)).toBeLessThan(1e-9);
  });
});
