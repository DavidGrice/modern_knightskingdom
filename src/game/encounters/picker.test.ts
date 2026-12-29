import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/rng';
import { DECK } from './deck';
import { pickMeeting, tension, weight } from './picker';
import type { Meeting, Now } from './types';

const now = (over: Partial<Now> = {}, road: Partial<Now['road']> = {}): Now => ({
  world: null, day: 6, night: 0, rain: 0, gold: 80, goods: { gold: 80 }, rank: 2, title: 'Squire', name: 'Rowan', outlawed: false, pressure: 1,
  hideouts: [], quests: [], room: true, ...over, road: { met: { pilgrim: { times: 3, day: 2 } }, notes: {}, calm: 2, ...road },
});
const meeting = (id: string, tone: Meeting['tone'], rest = 2): Meeting => ({ id, tone, rest, chance: () => 1, begin: () => ({ pages: {} }) });
const calm = meeting('calm', 'calm'), tense = meeting('tense', 'tense');

/** how often each comes of so many, on roads that remember nothing of it */
function share(of: Now, times = 4000): Record<string, number> {
  const rnd = mulberry32(11), seen: Record<string, number> = {};
  for (let i = 0; i < times; i++) { const id = pickMeeting(DECK, of, rnd)?.id ?? 'none'; seen[id] = (seen[id] ?? 0) + 1 / times; }
  return seen;
}

describe('which meeting it is to be', () => {
  it('never robs a beginner, nor on the first day, nor anybody with nothing to take', () => {
    expect(tension(now({}, { met: { pilgrim: { times: 1, day: 2 } } }))).toBe(0);
    expect(tension(now({ day: 0 }))).toBe(0);
    expect(tension(now({ gold: 9 }))).toBe(0);
    expect(tension(now())).toBeGreaterThan(0);
  });

  it('never robs twice running, and the surer the longer the road was quiet', () => {
    const after = [0, 1, 2, 3, 9].map((quiet) => tension(now({}, { calm: quiet })));
    expect(after[0]).toBe(0);
    expect(after[1]).toBeLessThan(after[2]);
    expect(after[2]).toBeLessThan(after[3]);
    expect(after[4]).toBe(after[3]);
  });

  it('robs more by night and where the bands are strong, less where the patrol was told or the Magpie watches', () => {
    const usual = tension(now());
    expect(tension(now({ night: 1 }))).toBeGreaterThan(usual);
    expect(tension(now({ pressure: 1.4 }))).toBeGreaterThan(usual);
    expect(tension(now({ rain: 0.8 }))).toBeLessThan(usual);
    expect(tension(now({ pressure: 9 }))).toBeLessThan(usual * 2);
    expect(tension(now({}, { notes: { patrol: 5 } }))).toBeLessThan(usual / 2);
    expect(tension(now({}, { notes: { patrol: 3 } }))).toBe(usual);
    expect(tension(now({}, { notes: { magpieFriend: 1 } }))).toBeLessThan(usual);
  });

  it('brings nobody again before their time, and whom one has not met yet the sooner', () => {
    const met = (day: number) => now({}, { met: { calm: { times: 1, day } } });
    expect([weight(calm, met(5)), weight(calm, met(4))]).toEqual([0, 1]);
    expect(weight(calm, now())).toBe(2);
    expect(weight(tense, now({}, { calm: 0 }))).toBe(0);
  });

  it('picks nobody where nobody can come', () => {
    expect(pickMeeting([tense], now({}, { calm: 0 }))).toBeNull();
    expect(pickMeeting([], now())).toBeNull();
    for (const roll of [0, 0.5, 0.999999]) expect(pickMeeting([tense, calm, tense], now({}, { calm: 0 }), () => roll)).toBe(calm);
  });

  it('is mostly peaceful, and yet there are robbers', () => {
    const seen = share(now()), robbed = DECK.filter((m) => m.tone === 'tense').reduce((sum, { id }) => sum + (seen[id] ?? 0), 0);
    expect(robbed).toBeGreaterThan(0.2);
    expect(robbed).toBeLessThan(0.6);
    expect(Object.keys(seen).length).toBeGreaterThan(10);
    expect(seen.none).toBeUndefined();
  });

  it('asks of each what it needs: a bed, a night, somebody who was fed, the Magpie’s days apart', () => {
    const chance = (id: string, n: Now) => DECK.find((m) => m.id === id)!.chance(n);
    expect([chance('settler', now({ room: false })), chance('settler', now()) > 0]).toEqual([0, true]);
    expect([chance('campfire', now()), chance('campfire', now({ night: 1 })) > 0]).toEqual([0, true]);
    expect([chance('grateful', now()), chance('grateful', now({}, { notes: { fed: 5 } })), chance('grateful', now({}, { notes: { fed: 4 } })) > 0]).toEqual([0, 0, true]);
    expect([chance('patrol', now({ outlawed: true })), chance('patrol', now()) > 0]).toEqual([0, true]);
    const magpie = (notes: Record<string, number>) => ['magpieFirst', 'magpieHeld', 'magpieLast'].filter((id) => chance(id, now({}, { notes })) > 0);
    expect(magpie({})).toEqual(['magpieFirst']);
    expect(magpie({ magpie: 5 })).toEqual([]);
    expect(magpie({ magpie: 3 })).toEqual(['magpieHeld']);
    expect(magpie({ magpie: 3, magpieSaved: 3 })).toEqual(['magpieLast']);
    expect(magpie({ magpie: 3, magpieSaved: 3, magpieFriend: 6 })).toEqual([]);
    expect(magpie({ magpie: 3, magpieSaved: 3, magpieTaken: 6 })).toEqual([]);
  });
});
