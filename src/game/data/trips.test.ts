import { describe, expect, it } from 'vitest';
import type { Villager } from '../types';
import { PERK_FX } from './effects';
import { tripDone, tripSeconds, tripTimes } from './trips';
import { JOB_BY_ID, JOBS } from './villagers';

const folk = (over: Partial<Villager> = {}): Villager => ({ id: 'v1', name: 'Aldric', job: 'lumberjack', ...over } as Villager);

describe('a villager\'s trip', () => {
  it('is as long as his trade, his own hand, a Swift trait and the Hermit\'s bargain make it', () => {
    const plain = tripSeconds(folk(), []);
    expect(plain / JOB_BY_ID.lumberjack.tripSeconds).toBeCloseTo(tripTimes(folk(), []));
    expect(tripSeconds(folk({ traits: ['lum_swift'] }), []) / plain).toBeCloseTo(0.88);
    expect(tripSeconds(folk(), ['hermit']) / plain).toBeCloseTo(PERK_FX.hermit.villagerTripTimes);
    expect(tripSeconds(folk({ tradeXp: { lumberjack: 2500 } }), [])).toBeLessThan(plain);
  });

  it('is told between nothing and done, however slow he is and whatever trade he has', () => {
    for (const { id: job } of JOBS) {
      for (let i = 0; i < 20; i++) {
        const v = folk({ id: `v${i}`, job });
        const whole = tripSeconds(v, ['hermit']);
        for (const left of [undefined, 0, whole / 2, whole, whole * 1.4]) {
          const done = tripDone(v, ['hermit'], left);
          expect(done, `${job} ${left}`).toBeGreaterThanOrEqual(0);
          expect(done, `${job} ${left}`).toBeLessThanOrEqual(1);
        }
      }
    }
    const v = folk();
    expect([tripDone(v, [], undefined), tripDone(v, [], tripSeconds(v, []) / 4), tripDone(v, [], 0)]).toEqual([0, 0.75, 1]);
    expect(tripDone(folk({ job: 'builder' }), [], undefined)).toBe(0); // (no trip at all: not one that is over)
  });
});
