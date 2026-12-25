// How the parts of an outlaw band's camp are, one by one, as an assault goes.
import { afterEach, describe, expect, it } from 'vitest';
import { CAMP_PARTS, HIDEOUTS } from './data/hideouts';
import { BURN_SECONDS, campBurn, campParts, resetCampBurn } from './hideoutCamp';
import { runSessionResetHooks } from './store/sessionHooks';
import type { Hideout } from './types';

const [SITE, OTHER] = HIDEOUTS, TODAY = 5;
const camp = (band: Partial<Hideout> = {}, site = SITE) => (
  campParts(site, { dayCount: TODAY, hideouts: [{ destination: SITE.destination, strength: 2, scouted: true, burntUntil: 0, lastGrowthDay: 0, ...band }] })
);
const all = <T>(state: T): T[] => CAMP_PARTS.map(() => state);

afterEach(resetCampBurn);

describe('the parts of a camp', () => {
  it('stand as long as there is a band, and are charred while it keeps quiet after it was burnt out', () => {
    expect([camp(), camp({ strength: 0 }), camp({ strength: 0, burntUntil: TODAY + 3 }), camp({}, OTHER)]).toEqual([all('standing'), [], all('charred'), []]);
    // (once those days are over there is nothing left of it)
    expect(camp({ strength: 0, burntUntil: TODAY })).toEqual([]);
  });

  it('burn, and are charred, each by itself, at the hideout that is stormed', () => {
    const [first, second] = CAMP_PARTS.map(({ id }) => id);
    campBurn.site = SITE.destination;
    campBurn.parts = { [first]: BURN_SECONDS, [second]: 0 };
    expect(camp()).toEqual(['burning', 'charred', ...all('standing').slice(2)]);
    campBurn.site = OTHER.destination;
    expect(camp()).toEqual(all('standing'));
  });

  it('are whole again for whoever begins another game', () => {
    campBurn.site = SITE.destination;
    campBurn.parts = { [CAMP_PARTS[0].id]: 0 };
    runSessionResetHooks();
    expect(camp()).toEqual(all('standing'));
  });
});
