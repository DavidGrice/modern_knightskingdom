// What is told on the road is so, where and when it is told.
import { describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { worldEnv } from '../env';
import { deedsSoFar, newsOf } from './news';
import { hail, roadNow } from './now';

const told = (over: Partial<ReturnType<typeof roadNow>> = {}) => newsOf({ ...roadNow(), ...over }, deedsSoFar()).join('\n');

describe('the news of the road', () => {
  it('knows whether the band it speaks of lies up elsewhere, or in this very valley', () => {
    begin();
    const [band] = game().hideouts, at = (strength: number, world: string | null) => told({ world, hideouts: [{ ...band, strength, scouted: false }] });
    expect(at(1, null)).toMatch(/hand on your purse at the /);
    expect(at(1, band.destination)).toMatch(/hand on your purse in this very valley/);
    expect(at(4, null)).toMatch(/hammering at the /);
    expect(at(4, band.destination)).toMatch(/hammering in this very valley/);
  });

  it('does not praise a dry road in the rain, nor a long day by night', () => {
    begin();
    const summer = Array.from({ length: 200 }, (_, day) => day).find((day) => told({ day }).includes('dry road'))!;
    expect(summer).toBeGreaterThanOrEqual(0);
    expect(told({ day: summer, rain: 0.8 })).not.toContain('dry road');
    expect(told({ day: summer, night: 0.9 })).not.toContain('dry road');
  });

  it('tells of the last thing that happened to the player as long as it is news, but not to somebody who stands where it was', () => {
    begin();
    worldEnv.dayCount = 7;
    expect(told()).not.toMatch(/raided at/);
    game().recordEvent('settlementWon', 'the Frozen Pass');
    expect(newsOf(roadNow(), deedsSoFar())[0]).toMatch(/^They were raided at the Frozen Pass/);
    const there = Object.values(WORLD_DESTINATION_BY_ID).find(({ name }) => name === 'The Frozen Pass')!.id;
    expect(told({ world: there })).not.toMatch(/raided at/);
    // (what nobody out there hears of, and what is so where one stands, hides nothing that came before it)
    game().recordEvent('fell', 'the Palisade');
    expect(told()).toMatch(/raided at the Frozen Pass/);
    game().recordEvent('campBurned', 'the Reed Wolves');
    expect(newsOf(roadNow(), deedsSoFar())[0]).toMatch(/camp of the Reed Wolves/);
    game().recordEvent('settlementLost', 'the Frozen Pass');
    expect(told({ world: there })).toMatch(/camp of the Reed Wolves/);
    worldEnv.dayCount = 11;
    expect(told()).not.toMatch(/raided at|camp of the/);
  });

  it('begins with a word that fits the hour', () => {
    const at = (time: number, night: number) => { Object.assign(worldEnv, { time, night }); return hail(); };
    expect([at(0.35, 0), at(0.6, 0), at(0.9, 1)]).toEqual(['Good morning', 'Good day', 'A late hour to be out']);
  });
});
