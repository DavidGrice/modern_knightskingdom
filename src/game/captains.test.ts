import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/rng';
import {
  captainAtCamp, captainBack, captainFallen, captainNo, captainOf, captainsKnownIn, captainStrength, leaderOf, menAdded, weaponLeft, ROUND, TOP_RANK,
} from './captains';
import { captainAtBay, captainCalls, captainComes, captainGone, captainInRaid, captainLost, captainOnMap, captainPages } from './captainWords';
import { HIDEOUT_AT, hideoutSpot } from './data/hideouts';
import { RAID_QUIET_DAYS, raidDue } from './directors/raidTiming';
import { freshHideouts, grownHideouts, hideoutPressure, raidingBand, weakenedHideouts } from './hideouts';
import type { BandCaptain, CaptainDeed, Hideout } from './types';

const RIVER = 'template-03', KEEP = 'template-06';
const row = (all: Hideout[], destination = RIVER): Hideout => all.find((h) => h.destination === destination)!;
/** the bands with the first of them led so */
const led = (captain?: BandCaptain): Hideout[] => freshHideouts(0).map((h) => (h.destination === RIVER ? { ...h, captain } : h));
const back = (was: BandCaptain | undefined, deed: CaptainDeed, day: number) => row(captainBack(led(was), RIVER, deed, day)).captain;

describe('who leads a band', () => {
  it('is its first captain until one has fallen or risen, and nobody where there is no band', () => {
    expect(leaderOf(row(led()))).toEqual({ n: 0, rank: 1 });
    expect(captainOf(row(led()))).toMatchObject({ called: 'Captain Ulf Longtooth', name: 'Ulf Longtooth', rank: 1 });
    expect(captainOf(row(led(), KEEP))!.called).toBe('Captain Hugh Rust');
    expect(captainNo('template-01', { n: 0, rank: 1 })).toBeNull();
  });

  it('has a title for each rank', () => {
    expect([1, 2, 3, 4, 5].map((rank) => captainNo(RIVER, { n: 1, rank })!.called)).toEqual([
      'Captain Edith Adder', 'High Captain Edith Adder', 'Chieftain Edith Adder', 'High Chieftain Edith Adder', 'Warlord Edith Adder',
    ]);
  });

  it('when all of them have led it, the names come round again, and say so', () => {
    expect([ROUND, 2 * ROUND + 1, 10 * ROUND].map((n) => captainNo(RIVER, { n, rank: 1 })!.name))
      .toEqual(['Ulf Longtooth the Second', 'Edith Adder the Third', 'Ulf Longtooth the 11th']);
  });
});

describe('a captain who comes back', () => {
  it('has risen a rank for beating the player or robbing him, whenever it was', () => {
    for (const deed of ['felled', 'won', 'robbed'] as const) {
      const tookShield = deed !== 'robbed' && { tookShield: true };
      expect(back(undefined, deed, 9), deed).toEqual({ n: 0, rank: 2, deed, day: 9, ...tookShield });
      expect(back({ n: 3, rank: 2, deed: 'escaped', day: 9 }, deed, 10), deed).toEqual({ n: 3, rank: 3, deed, day: 10, ...tookShield });
    }
  });

  it('comes on horseback and under the player\'s own shield once they have beaten him, for as long as they lead', () => {
    const took = back({ n: 5, rank: 1 }, 'won', 3)!, later = back(took, 'escaped', 4)!;
    expect(later).toEqual({ n: 5, rank: 2, deed: 'escaped', day: 3, tookShield: true });
    const [before, after] = [{ n: 5, rank: 2 }, later].map((c) => captainNo(RIVER, c)!);
    expect([before.arms.shield, before.horse]).toEqual([false, undefined]);
    expect(after).toMatchObject({ arms: { weapon: 'sword', shield: true }, horse: 'l7339211', way: undefined });
    expect(row(captainFallen(led(later), RIVER, 9)).captain).toEqual({ n: 6, rank: 1 });
  });

  it('has risen for getting away only when it is five days since the last time, but is known by it', () => {
    expect(back(undefined, 'escaped', 9)).toEqual({ n: 0, rank: 2, deed: 'escaped', day: 9 });
    expect(back({ n: 0, rank: 2, deed: 'robbed', day: 9 }, 'escaped', 13)).toEqual({ n: 0, rank: 2, deed: 'escaped', day: 9 });
    expect(back({ n: 0, rank: 2, deed: 'escaped', day: 9 }, 'escaped', 14)).toEqual({ n: 0, rank: 3, deed: 'escaped', day: 14 });
  });

  it('has not risen for defending their own camp, but has met the player there', () => {
    expect(back(undefined, 'defended', 9)).toEqual({ n: 0, rank: 1, deed: 'defended' });
    expect(back({ n: 0, rank: 2, deed: 'won', day: 3, tookShield: true }, 'defended', 20)).toEqual({ n: 0, rank: 2, deed: 'defended', day: 3, tookShield: true });
  });

  it('rises no higher than the last rank', () => {
    expect(back({ n: 0, rank: TOP_RANK, deed: 'won', day: 1 }, 'won', 40)).toMatchObject({ rank: TOP_RANK, deed: 'won' });
  });

  it('is tougher, hits harder and has more men at each rank, by so much', () => {
    const ranks = [1, 2, 3, 4, 5];
    expect(ranks.map((r) => +captainStrength(r).health.toFixed(2))).toEqual([1, 1.2, 1.4, 1.6, 1.8]);
    expect(ranks.map((r) => +captainStrength(r).blow.toFixed(2))).toEqual([1, 1.08, 1.16, 1.24, 1.32]);
    expect(ranks.map(menAdded)).toEqual([0, 0, 1, 1, 2]);
  });

  it('is the only one it changes: the other band, and where there is none, stay as they are', () => {
    const was = led();
    expect(row(captainBack(was, RIVER, 'won', 3), KEEP)).toBe(row(was, KEEP));
    expect(captainBack(was, 'template-01', 'won', 3)).toEqual(was);
  });
});

describe('a captain who falls', () => {
  it('makes room for the next, at the first rank, who has met nobody yet', () => {
    const now = row(captainFallen(led({ n: 4, rank: 3, deed: 'won', day: 8 }), RIVER, 11));
    expect(now.captain).toEqual({ n: 5, rank: 1 });
    expect(now.fallen).toEqual([{ n: 4, rank: 3, day: 11 }]);
  });

  it('leaves nobody to defend the camp that day: the next comes to it on another', () => {
    const now = row(captainFallen(led(), RIVER, 11));
    expect([captainAtCamp(row(led()), 11)?.name, captainAtCamp(now, 11), captainAtCamp(now, 12)?.name]).toEqual(['Ulf Longtooth', null, 'Edith Adder']);
  });

  it('is remembered, but only the last twelve are', () => {
    let all = led();
    for (let day = 1; day <= 15; day++) all = captainFallen(all, RIVER, day);
    expect(row(all).fallen!.map((f) => f.n)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(leaderOf(row(all)).n).toBe(15);
  });
});

describe('the weapon a captain leaves', () => {
  it('is of the sort they had, and the finer the higher they had risen', () => {
    const left = (n: number) => [1, 2, 3, 4, 5].map((rank) => weaponLeft(captainNo(RIVER, { n, rank })!));
    expect(left(0)).toEqual(['halberd', 'halberd', 'halberd_forged', 'halberd_forged', 'halberd_crested']); // (an axe)
    expect(left(4)).toEqual(left(0)); // (a spear)
    expect(left(11)).toEqual(['sword', 'sword', 'sword_forged', 'sword_forged', 'sword_crested']); // (a great sword)
  });
});

describe('the captains a map can show', () => {
  const known = (o: Partial<Hideout>) => captainsKnownIn(RIVER, led().map((h) => (h.destination === RIVER ? { ...h, strength: 2, scouted: true, ...o } : { ...h, strength: 2, scouted: true })));
  it('are those of the bands whose camp has been found there: only heard of, until they have fought him', () => {
    const at = hideoutSpot(HIDEOUT_AT[RIVER]);
    expect(known({})).toEqual([{ name: 'Captain Ulf Longtooth', at, seen: false }]);
    expect(known({ captain: { n: 1, rank: 2, deed: 'escaped' } })).toEqual([{ name: 'High Captain Edith Adder', at, seen: true }]);
  });

  it('and nobody where the camp is unknown, or empty, or there is none', () => {
    expect([known({ scouted: false }), known({ strength: 0 }), captainsKnownIn('template-01', led())]).toEqual([[], [], []]);
  });
});

describe('what is said of them', () => {
  const ulf = (o: Partial<BandCaptain> = {}): BandCaptain => ({ n: 0, rank: 1, ...o });
  const comes = (c: BandCaptain, band: string | null) => captainComes(captainNo(RIVER, c)!, c, band);

  it('as they come', () => {
    expect(comes(ulf(), null)).toBe('Captain Ulf Longtooth leads a band of outlaws against your homestead!');
    expect(comes(ulf({ rank: 2, deed: 'robbed' }), 'the Reed Wolves'))
      .toBe('High Captain Ulf Longtooth is back, and leads the Reed Wolves against your homestead!');
    expect(comes(ulf({ deed: 'defended' }), 'the Reed Wolves')).toBe('Captain Ulf Longtooth has come after you, and leads the Reed Wolves against your homestead!');
    expect(comes(ulf({ rank: 2, deed: 'escaped', tookShield: true }), 'the Reed Wolves'))
      .toBe('High Captain Ulf Longtooth is back on horseback, under the lion of your own shield, and leads the Reed Wolves against your homestead!');
  });

  it('as they get away, by the name they went by in it', () => {
    const gone = (was: BandCaptain, now: BandCaptain) => captainGone(RIVER, was, now);
    expect(gone(ulf(), ulf({ rank: 2, deed: 'escaped' }))).toBe('Captain Ulf Longtooth got away. They call him High Captain now, and he will be back.');
    expect(gone(ulf({ n: 1, rank: 2 }), ulf({ n: 1, rank: 3, deed: 'robbed' })))
      .toBe('High Captain Edith Adder got away with your goods. They call her Chieftain now, and she will be back with more men.');
    expect(gone(ulf({ rank: 5 }), ulf({ rank: 5, deed: 'won' }))).toBe('Warlord Ulf Longtooth has won this time. He will be back.');
    expect(gone(ulf({ rank: 2 }), ulf({ rank: 2, deed: 'felled' }))).toBe('High Captain Ulf Longtooth struck you down. He will be back.');
    expect(gone(ulf(), ulf({ rank: 2, deed: 'won', tookShield: true }))).toBe('Captain Ulf Longtooth has won this time. They call him High Captain now, and he will be back on horseback.');
    expect(gone(ulf({ rank: 2 }), ulf({ rank: 3, deed: 'won', tookShield: true }))).toMatch(/and he will be back on horseback, and with more men\.$/);
  });

  it('as they fall', () => {
    expect(captainLost('the Reed Wolves', 2, 'Halberd'))
      .toBe('The Reed Wolves have lost their captain. They are weaker now, and somebody else will lead them. A Halberd was left behind, and is in your Armory now.');
    expect(captainLost(null, 0, 'Sword')).toBe('The outlaws have lost their captain. They are beaten, for now. A Sword was left behind, and is in your Armory now.');
    expect(captainLost('the Reed Wolves', null, 'Sword')).toBe('The Reed Wolves have lost their captain. Somebody else will lead them. A Sword was left behind, and is in your Armory now.');
  });

  it('in the report of the raid they led, by what they did in it, or that they fell', () => {
    const now = row(led({ n: 2, rank: 3 }));
    expect(captainInRaid(now, 2, 'felled')).toBe('Chieftain Barnaby Bog struck you down');
    expect(captainInRaid(row(captainFallen(led({ n: 2, rank: 3 }), RIVER, 4)), 2, 'escaped')).toBe('Chieftain Barnaby Bog has fallen');
  });

  it('on the travel map, where a band has any men', () => {
    const map = (captain?: BandCaptain, strength = 2) => captainOnMap({ ...row(led(captain)), strength });
    expect(map()).toBe('They are led by Captain Ulf Longtooth, whom you have yet to meet.');
    expect(map({ n: 1, rank: 2, deed: 'robbed' })).toBe('They are led by High Captain Edith Adder, who got away with your goods last time.');
    expect(map(ulf({ deed: 'defended' }))).toBe('They are led by Captain Ulf Longtooth, who fought you at the camp last time.');
    expect(map(undefined, 0)).toBe('');
  });

  it('in the Collection Book: a page for whoever the player has met or heard of, and for those who fell, the last first', () => {
    const of = (o: Partial<Hideout>) => captainPages(led().map((h) => (h.destination === RIVER ? { ...h, strength: 2, ...o } : h)));
    expect(of({})).toEqual([]);
    expect(of({ scouted: true })).toEqual([
      { id: `${RIVER} 0`, called: 'Captain Ulf Longtooth', leads: 'The Reed Wolves', now: 'You have heard the name, but you have yet to meet.' },
    ]);
    const pages = of({ captain: { n: 3, rank: 2, deed: 'won', tookShield: true }, fallen: [{ n: 1, rank: 1, day: 4 }, { n: 2, rank: 3, day: 9 }] });
    expect(pages.map(({ called, now }) => [called, now])).toEqual([
      ['High Captain Wulfric Graymane', 'He beat you last time. He rides a horse now, under the lion of your own shield.'],
      ['Chieftain Barnaby Bog', 'Fell on day 9.'],
      ['Captain Edith Adder', 'Fell on day 4.'],
    ]);
    expect(pages.map((p) => p.leads)).toEqual(Array(3).fill('Outlaws whose camp you have not found'));
    expect(pages.map((p) => p.fights)).toEqual([
      'Keeps a shield up, and from the front your blows hardly hurt him. Get round to his side.',
      'Runs as soon as it hurts, and runs fast. Do not let him out of your reach.',
      'Throws spells from afar. Keep moving, and get close to her.',
    ]);
    expect(of({ fallen: [{ n: 4, rank: 1, day: 2 }] }).at(-1)!.fights).toBe('Fights with a spear, and only runs when badly hurt.');
  });

  it('and what they call out at their own camp is not always the same', () => {
    expect(new Set([0, 1, 2, 3].map((n) => captainAtBay(captainNo(RIVER, { n, rank: 1 })!))).size).toBeGreaterThan(1);
  });

  it('and what they call out themselves is about the last time, and not always the same', () => {
    const calls = (deed?: CaptainDeed) => new Set([0, 1, 2].map((n) => captainCalls({ n, rank: 1, deed })));
    const all = [undefined, 'escaped', 'robbed', 'won', 'felled', 'defended', 'ransomed'] as const;
    expect(all.map((deed) => calls(deed).size)).toEqual(all.map(() => 3));
    expect(new Set(all.flatMap((deed) => [...calls(deed)])).size).toBe(3 * all.length);
  });
});

/** Four hundred days as the game has them: the hours raids come at, whose they are, how the bands grow and shrink. The
 *  player beats every one of them, and catches the captain in so many; from so many the captain gets away with goods. */
function fourHundredDays(seed: number, { caught, robbed = 0 }: { caught: number; robbed?: number }) {
  const rnd = mulberry32(seed), met: { day: number; rank: number }[] = [];
  let bands = freshHideouts(0), quiet = 0;
  for (let hour = 0; hour < 400 * 24; hour++) {
    const day = Math.floor(hour / 24);
    if (hour % 24 === 0 && day) bands = grownHideouts(bands, day);
    quiet -= 1 / 24;
    if (quiet > 0 || !raidDue(day, hour % 24, hideoutPressure(bands))) continue;
    quiet = RAID_QUIET_DAYS;
    const band = raidingBand(bands, day);
    if (!band) continue;
    met.push({ day, rank: leaderOf(row(bands, band)).rank });
    bands = rnd() < caught ? weakenedHideouts(captainFallen(bands, band, day), band, day)
      : captainBack(bands, band, rnd() < robbed ? 'robbed' : 'escaped', day);
    bands = weakenedHideouts(bands, band, day);
  }
  return { raids: met.length, high: met.filter((m) => m.rank >= 4).length / met.length, warlord: met.find((m) => m.rank === TOP_RANK)?.day ?? Infinity };
}

describe('how fast they rise, counted over 400 days', () => {
  const SEEDS = [1, 2, 3, 4, 5, 6];

  it('a player who catches one in five meets a high chieftain or a warlord in fewer than half the raids', () => {
    for (const robbed of [0, 0.3]) {
      const runs = SEEDS.map((seed) => fourHundredDays(seed, { caught: 0.2, robbed }));
      expect(Math.min(...runs.map((r) => r.raids))).toBeGreaterThan(40);
      expect(runs.reduce((sum, r) => sum + r.high, 0) / runs.length, `robbed in ${robbed}`).toBeLessThan(0.5);
    }
  });

  it('one who catches none of them meets no warlord in the first ten days, but does in the first fifty', () => {
    for (const seed of SEEDS) {
      const { warlord } = fourHundredDays(seed, { caught: 0 });
      expect(warlord).toBeGreaterThan(10);
      expect(warlord).toBeLessThan(50);
    }
  });

  it('one who catches every one never meets any but a first rank', () => {
    expect(fourHundredDays(1, { caught: 1 })).toMatchObject({ high: 0, warlord: Infinity });
  });
});
