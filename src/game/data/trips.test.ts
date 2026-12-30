import { describe, expect, it } from 'vitest';
import type { Villager } from '../types';
import { PERK_FX } from './effects';
import { tripDone, tripSeconds, tripTimes } from './trips';
import { JOB_BY_ID, JOBS } from './villagers';

// (nobody lives there, so nothing makes anybody content: contentment.test.ts)
const PLAIN = { perks: [] as string[], gifts: { tripTimes: 1 }, villagers: [], buildings: [], chronicle: [] }, HERMIT = { ...PLAIN, perks: ['hermit'] };
const folk = (over: Partial<Villager> = {}): Villager => ({ id: 'v1', name: 'Aldric', job: 'lumberjack', ...over } as Villager);

describe('a villager\'s trip', () => {
  it('is as long as his trade, his own hand, a Swift trait, the Hermit\'s bargain and the floor of the great hall make it', () => {
    const plain = tripSeconds(folk(), PLAIN);
    expect(plain / JOB_BY_ID.lumberjack.tripSeconds).toBeCloseTo(tripTimes(folk(), PLAIN));
    expect(tripSeconds(folk({ traits: ['lum_swift'] }), PLAIN) / plain).toBeCloseTo(0.88);
    expect(tripSeconds(folk(), HERMIT) / plain).toBeCloseTo(PERK_FX.hermit.villagerTripTimes);
    expect(tripSeconds(folk(), { ...PLAIN, gifts: { tripTimes: 0.95 } }) / plain).toBeCloseTo(0.95);
    expect(tripSeconds(folk({ tradeXp: { lumberjack: 2500 } }), PLAIN)).toBeLessThan(plain);
  });

  it('is told between nothing and done, however slow he is and whatever trade he has', () => {
    for (const { id: job } of JOBS) {
      for (let i = 0; i < 20; i++) {
        const v = folk({ id: `v${i}`, job });
        const whole = tripSeconds(v, HERMIT);
        for (const left of [undefined, 0, whole / 2, whole, whole * 1.4]) {
          const done = tripDone(v, HERMIT, left);
          expect(done, `${job} ${left}`).toBeGreaterThanOrEqual(0);
          expect(done, `${job} ${left}`).toBeLessThanOrEqual(1);
        }
      }
    }
    const v = folk();
    expect([tripDone(v, PLAIN, undefined), tripDone(v, PLAIN, tripSeconds(v, PLAIN) / 4), tripDone(v, PLAIN, 0)]).toEqual([0, 0.75, 1]);
    expect(tripDone(folk({ job: 'builder' }), PLAIN, undefined)).toBe(0); // (no trip at all: not one that is over)
  });
});
