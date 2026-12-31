import { describe, expect, it } from 'vitest';
import { aimedAt, BLOWS, BREATH_SECONDS, breathGlow, FLIES, TONGUES, tongueAt, type Breath, type Spot } from './dragonBreath';

const mouth: Spot = { x: 0, y: 15, z: 0 }, ROOFS = [{ x: 20, y: 2, z: 0 }, { x: 20, y: 3, z: 6 }, { x: 24, y: 4, z: 10 }];
const spot = (): Spot => ({ x: NaN, y: NaN, z: NaN });
const breath = (t: number, over = ROOFS): Breath => ({ t, over });

describe('a breath', () => {
  it('goes over all that burns, from the first to the last, and is held on one that burns alone', () => {
    expect([0, BLOWS / 2, BLOWS].map((t) => aimedAt(breath(0), t, spot()))).toEqual(ROOFS);
    expect([0, 0.4, 9].map((t) => aimedAt(breath(0, [ROOFS[1]]), t, spot()))).toEqual([ROOFS[1], ROOFS[1], ROOFS[1]]);
  });

  it('is a stream of flames: each leaves the mouth in its turn and is gone where it strikes', () => {
    const inTheAir = (t: number) => Array.from({ length: TONGUES }, (_, i) => tongueAt(breath(t), i, mouth, spot())).filter((along) => along !== null).length;
    expect([inTheAir(0), inTheAir(BREATH_SECONDS)]).toEqual([1, 0]);
    // (as many as leave while one is on its way)
    expect(inTheAir(0.8)).toBeCloseTo(TONGUES * FLIES / BLOWS, -1);
    const at = spot();
    expect(tongueAt(breath(FLIES * 0.999), 0, mouth, at)).toBeCloseTo(0.999, 6);
    expect(Math.hypot(at.x - 20, at.y - 2, at.z)).toBeLessThan(0.1);
  });

  it('comes up and dies down, and never at once', () => {
    let was = 0;
    for (let t = 0; t <= BREATH_SECONDS; t += 1 / 60) {
      const glow = breathGlow(breath(t));
      expect(Math.abs(glow - was)).toBeLessThan(0.06);
      was = glow;
    }
    expect([breathGlow(breath(0)), breathGlow(breath(0.8))]).toEqual([0, 1]);
    expect(was).toBeLessThan(0.05);
  });
});
