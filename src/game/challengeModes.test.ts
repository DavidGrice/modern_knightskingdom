import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  defendChallengeState, gatherChallengeState, joustChallengeState,
  startDefendChallenge, startGatherChallenge, startJoustChallenge,
  tickDefend, tickGather, tickJoust, type ChallengeDeps, type DefendRun,
  isDefendChallenge, isGatherChallenge, isJoustChallenge, JOUST_RING_COUNT, JOUST_TIME_MS, GATHER_TIME_MS,
} from './challengeModes';
import { BUILD_CHALLENGE_ID } from './buildChallenge';
import { arrivalOf, coursesOf, markersOf } from './challengeGrounds/plan';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { roomFor, within } from './solidGeometry';
import { solidsIn, standingSolids } from './solids';
import type { WaveEnemy } from './waveDefense';
import { gameClock } from './clock';

const GATHER = 'challenge-2', DEFEND = 'challenge-3', JOUST = 'challenge-4';
type Snapshot = Parameters<typeof tickDefend>[1] & Parameters<typeof tickJoust>[0];

/** the frame's store snapshot and everything else the ticks are handed, stood in for: all they say, pay, play, walk
 *  in and sweep away goes to one record, in the order it happened */
function world(over: Partial<Snapshot> = {}, list: WaveEnemy[] = []) {
  const calls: unknown[][] = [];
  const st = {
    destination: null, claimedWorlds: {},
    notify: (text: unknown, big: unknown) => { calls.push(big ? ['notify', text, big] : ['notify', text]); },
    addItems: (items: unknown, why: unknown) => { calls.push(['addItems', items, why]); },
    addXp: (skill: unknown, n: unknown) => { calls.push(['addXp', skill, n]); },
    ...over,
  } as unknown as Snapshot;
  const s = { list };
  const player = { x: 9999, z: 9999 };
  const deps: ChallengeDeps = {
    enemies: () => s.list,
    send: (kind, destId, c) => { calls.push(['send', kind, destId, c]); s.list = [...s.list, { world: destId, mob: { x: c.x + 25, z: c.z } }]; return true; },
    removeByWorld: (w) => { calls.push(['removeByWorld', w]); },
    player,
    play: (name, volume) => { calls.push(['play', name, volume]); },
  };
  return { st, calls, deps, player, s };
}
/** the dice, loaded: each draw takes the next number, and a draw too many is an error */
function dice(...values: number[]) {
  const left = [...values];
  vi.spyOn(Math, 'random').mockImplementation(() => { if (!left.length) throw new Error('one Math.random too many'); return left.shift()!; });
  return left;
}

/** where the player comes to a ground */
function arrival(ground: string) {
  const { x, z } = WORLD_DESTINATION_BY_ID[ground].origin;
  return { x, z: z + arrivalOf(ground) };
}
/** somebody goes so many metres towards a spot */
function towards(who: { x: number; z: number }, to: { x: number; z: number }, step: number) {
  const far = Math.hypot(to.x - who.x, to.z - who.z), part = Math.min(1, step / (far || 1));
  who.x += (to.x - who.x) * part; who.z += (to.z - who.z) * part;
}

beforeEach(() => {
  vi.spyOn(gameClock, 'now').mockReturnValue(1000);
  Object.assign(gatherChallengeState, { active: false, destId: null, deadline: 0, points: [] });
  Object.assign(defendChallengeState, { active: false, destId: null, deadline: 0, plotHp: 100 });
  Object.assign(joustChallengeState, { active: false, destId: null, deadline: 0, rings: [], ringIndex: 0, ringActivatedAt: 0, hits: 0, precisionSum: 0 });
  dice();
});
afterEach(() => { vi.restoreAllMocks(); });

describe('the Gather Race', () => {
  it('does nothing when no race is on', () => {
    const w = world({ destination: GATHER });
    tickGather(w.st, 5000, w.deps);
    expect(w.calls).toEqual([]);
  });

  it('ends without a word when the player has left the ground', () => {
    startGatherChallenge(GATHER);
    const w = world({ destination: 'template-04' });
    tickGather(w.st, 1001, w.deps);
    expect(gatherChallengeState.active).toBe(false);
    expect(w.calls).toEqual([]);
  });

  it('picks up a marker the player comes within 2.5 m of, with a chime — and not one further off', () => {
    startGatherChallenge(GATHER);
    const g = gatherChallengeState;
    const w = world({ destination: GATHER });
    w.player.x = g.points[2].x + 2.6; w.player.z = g.points[2].z;
    tickGather(w.st, 1001, w.deps);
    expect(g.points.map((p) => p.collected)).toEqual([false, false, false, false, false, false]);
    w.player.x = g.points[2].x + 2.4;
    tickGather(w.st, 1002, w.deps);
    expect(g.points.map((p) => p.collected)).toEqual([false, false, true, false, false, false]);
    expect(w.calls).toEqual([['play', 'treasure', 0.7]]);
    expect(g.active).toBe(true);
  });

  it('is won on the frame AFTER the last marker is picked up', () => {
    startGatherChallenge(GATHER);
    const g = gatherChallengeState;
    g.points.slice(1).forEach((p) => { p.collected = true; });
    const w = world({ destination: GATHER });
    w.player.x = g.points[0].x; w.player.z = g.points[0].z;
    tickGather(w.st, 1001, w.deps);
    expect(g.active).toBe(true);
    expect(w.calls).toEqual([['play', 'treasure', 0.7]]);
    tickGather(w.st, 1002, w.deps);
    expect(g.active).toBe(false);
    expect(w.calls.slice(1)).toEqual([
      ['addItems', { gold: 25, herb: 4 }, 'grant'],
      ['notify', 'You reached every marker! +25 gold, +4 herbs.', true],
    ]);
  });

  it('tests the clock first: at the deadline it ends with the count, and a marker underfoot is not picked up', () => {
    startGatherChallenge(GATHER);
    const g = gatherChallengeState;
    g.points[0].collected = true; g.points[1].collected = true;
    const w = world({ destination: GATHER });
    w.player.x = g.points[4].x; w.player.z = g.points[4].z;
    tickGather(w.st, g.deadline - 1, world({ destination: GATHER }).deps); // not yet: and nobody near a marker
    expect(g.active).toBe(true);
    tickGather(w.st, g.deadline, w.deps);
    expect(g.active).toBe(false);
    expect(g.points[4].collected).toBe(false);
    expect(w.calls).toEqual([['notify', 'Time is up! You reached 2 of 6 markers. You can try again whenever you like.']]);
  });
});

describe('the markers of the Gather Race', () => {
  it('lie where one can run to every one of them in time, on both grounds', () => {
    for (const ground of [GATHER, 'challenge-5']) {
      startGatherChallenge(ground);
      const w = world({ destination: ground });
      Object.assign(w.player, arrival(ground));
      let now = 1000;
      // the nearest first, at a run of 7 m/s, and a tenth of a second to a step
      while (gatherChallengeState.active) {
        const to = gatherChallengeState.points.filter((p) => !p.collected).sort((a, b) => Math.hypot(a.x - w.player.x, a.z - w.player.z) - Math.hypot(b.x - w.player.x, b.z - w.player.z))[0];
        if (to) towards(w.player, to, 0.7);
        tickGather(w.st, now += 100, w.deps);
      }
      expect(w.calls.at(-1)![1], ground).toMatch(/You reached every marker!/);
      expect(now - 1000).toBeLessThan(0.8 * GATHER_TIME_MS);
    }
  });

  it('make way for what the player has built on their spots', () => {
    const { x, z } = WORLD_DESTINATION_BY_ID[GATHER].origin, [first] = markersOf(GATHER);
    const free = (at: { x: number; z: number }) => Math.hypot(at.x - x - first.x, at.z - z - first.z) > 5;
    startGatherChallenge(GATHER, (ax, az) => free({ x: ax, z: az }));
    expect(gatherChallengeState.points.every(free)).toBe(true);
    expect(gatherChallengeState.points.slice(1).map((p) => ({ x: p.x - x, z: p.z - z }))).toEqual(markersOf(GATHER).slice(1).map((m) => ({ x: expect.closeTo(m.x, 6), z: expect.closeTo(m.z, 6) })));
    // with everything taken they lie where they always do
    startGatherChallenge(GATHER, () => false);
    expect(gatherChallengeState.points[0]).toMatchObject({ x: x + first.x, z: z + first.z });
  });
});

describe('Defend the Plot', () => {
  const claim = { x: WORLD_DESTINATION_BY_ID[DEFEND].origin.x + 2, z: WORLD_DESTINATION_BY_ID[DEFEND].origin.z + 2, groundY: 0 };
  const holding = (list: WaveEnemy[] = []) => world({ destination: DEFEND, claimedWorlds: { [DEFEND]: claim } } as never, list);
  const at = (dx: number, dz: number): WaveEnemy => ({ world: DEFEND, mob: { x: claim.x + dx, z: claim.z + dz } });

  it('sets a run just begun to bring its first wave in 1.5 s, once', () => {
    startDefendChallenge(DEFEND);
    const w = holding();
    const run: DefendRun = { spawnTimer: 4, wasActive: false };
    tickDefend(run, w.st, 0.25, 1001, w.deps);
    expect(run).toEqual({ spawnTimer: 1.25, wasActive: true });
    tickDefend(run, w.st, 0.25, 1002, w.deps);
    expect(run.spawnTimer).toBe(1);
  });

  it('takes a countdown that starts afresh while the run is on — the component mounted again — for a run just begun', () => {
    startDefendChallenge(DEFEND);
    const w = holding();
    tickDefend({ spawnTimer: 0.2, wasActive: true }, w.st, 0.1, 1001, w.deps);
    const afresh: DefendRun = { spawnTimer: 4, wasActive: false };
    tickDefend(afresh, w.st, 0.1, 1002, w.deps);
    expect(afresh.spawnTimer).toBeCloseTo(1.4, 12);
  });

  it('remembers what the run was BEFORE the frame\'s rules: one ended and begun again between two frames keeps its countdown', () => {
    startDefendChallenge(DEFEND);
    const w = world({ destination: 'template-04' }); // he has left: this frame ends the run
    const run: DefendRun = { spawnTimer: 3, wasActive: true };
    tickDefend(run, w.st, 0.1, 1001, w.deps);
    expect(defendChallengeState.active).toBe(false);
    expect(run.wasActive).toBe(true);
    startDefendChallenge(DEFEND);
    const back = holding();
    tickDefend(run, back.st, 0.5, 1002, back.deps);
    expect(run.spawnTimer).toBeCloseTo(2.5, 12); // no edge seen, so not 1.5
  });

  it('ends without a word when the player leaves the ground, and clears the ground of its hostiles', () => {
    startDefendChallenge(DEFEND);
    const w = world({ destination: null, claimedWorlds: { [DEFEND]: claim } } as never);
    tickDefend({ spawnTimer: 4, wasActive: true }, w.st, 0.1, 1001, w.deps);
    expect(defendChallengeState.active).toBe(false);
    expect(w.calls).toEqual([['removeByWorld', DEFEND]]);
  });

  it('just stops when the claim is gone: the ground is NOT cleared, and nothing is said', () => {
    startDefendChallenge(DEFEND);
    const w = world({ destination: DEFEND });
    const run: DefendRun = { spawnTimer: 0, wasActive: true };
    tickDefend(run, w.st, 0.1, 1001, w.deps);
    expect(defendChallengeState.active).toBe(false);
    expect(w.calls).toEqual([]);
    expect(run.spawnTimer).toBe(0); // the wave was never reached
  });

  it('does nothing at all to a run that names no ground', () => {
    Object.assign(defendChallengeState, { active: true, destId: null, deadline: 0, plotHp: 0 });
    const w = holding();
    tickDefend({ spawnTimer: 0, wasActive: true }, w.st, 0.1, 99_999, w.deps);
    expect(defendChallengeState).toEqual({ active: true, destId: null, deadline: 0, plotHp: 0 });
    expect(w.calls).toEqual([]);
  });

  it('sends skeletons and bandits, four at most, one every 4 s, and loses 1 a second for each within 7 m', () => {
    startDefendChallenge(DEFEND);
    const w = holding([at(1, 0), at(6.9, 0), at(7.1, 0)]);
    const run: DefendRun = { spawnTimer: 0, wasActive: true };
    dice(0.6);
    tickDefend(run, w.st, 0.5, 1001, w.deps);
    expect(w.calls.map((c) => [c[0], c[1]])).toEqual([['send', 'bandit']]);
    expect(run.spawnTimer).toBe(4);
    expect(defendChallengeState.plotHp).toBe(100 - 2 * 1 * 0.5);
    run.spawnTimer = 0;
    dice(); // four on the ground now: no fifth
    tickDefend(run, w.st, 0.1, 1002, w.deps);
    expect(w.calls).toHaveLength(1);
  });

  it('outlasts one raider at the plot all its 90 s, not two (F-19)', () => {
    for (const [men, held] of [[1, true], [2, false]] as const) {
      startDefendChallenge(DEFEND);
      const w = holding(Array.from({ length: men }, () => at(1, 0)));
      const run: DefendRun = { spawnTimer: 1e9, wasActive: true };
      for (let now = 1001; defendChallengeState.active; now += 100) tickDefend(run, w.st, 0.1, now, w.deps);
      expect(w.calls.at(-1)![1]).toMatch(held ? /You held the banner!/ : /The banner has fallen\./);
    }
  });

  it('is lost when the plot is down: nought, over, the ground cleared, and then the word', () => {
    startDefendChallenge(DEFEND);
    defendChallengeState.plotHp = 0.5;
    const w = holding([at(0, 0)]);
    tickDefend({ spawnTimer: 9, wasActive: true }, w.st, 0.5, 1001, w.deps);
    expect(defendChallengeState).toMatchObject({ active: false, plotHp: 0 });
    expect(w.calls).toEqual([['removeByWorld', DEFEND], ['notify', 'The banner has fallen. You can try again whenever you like.']]);
  });

  it('is won at the deadline: the ground cleared, gold and experience by what is left of the plot — paid even when that is nothing', () => {
    startDefendChallenge(DEFEND);
    defendChallengeState.plotHp = 55;
    let w = holding();
    tickDefend({ spawnTimer: 9, wasActive: true }, w.st, 0.1, defendChallengeState.deadline, w.deps);
    expect(defendChallengeState.active).toBe(false);
    expect(w.calls).toEqual([
      ['removeByWorld', DEFEND], ['addItems', { gold: 17 }, 'grant'], ['addXp', 'combat', 28],
      ['notify', 'You held the banner! +17 gold.', true],
    ]);
    startDefendChallenge(DEFEND);
    defendChallengeState.plotHp = 0.5;
    w = holding();
    tickDefend({ spawnTimer: 9, wasActive: true }, w.st, 0.1, defendChallengeState.deadline, w.deps);
    expect(w.calls).toEqual([
      ['removeByWorld', DEFEND], ['addItems', { gold: 0 }, 'grant'], ['addXp', 'combat', 0],
      ['notify', 'You held the banner!', true],
    ]);
  });
});

describe('the ring race', () => {
  const riding = () => world({ destination: JOUST });
  const onRing = (w: ReturnType<typeof world>, i: number, off = 0) => { const ring = joustChallengeState.rings[i]; w.player.x = ring.x + off; w.player.z = ring.z; };

  it('ends without a word when the player has left the ground', () => {
    startJoustChallenge(JOUST);
    const w = world({ destination: null });
    tickJoust(w.st, 1001, w.deps);
    expect(joustChallengeState.active).toBe(false);
    expect(w.calls).toEqual([]);
  });

  /** it is ridden from the arrival at so many m/s: what is said at its end, and when that is */
  const ride = (speed: number) => {
    startJoustChallenge(JOUST);
    const w = riding(), j = joustChallengeState;
    Object.assign(w.player, arrival(JOUST));
    let now = 1000;
    while (j.active) {
      towards(w.player, j.rings[j.ringIndex], speed / 20);
      tickJoust(w.st, now += 50, w.deps);
    }
    return { hits: j.hits, share: j.precisionSum / JOUST_RING_COUNT, took: now - 1000, said: w.calls.at(-1)![1] };
  };

  it('can be won: at a gallop in full, and at a run, a trot or a walk with something less', () => {
    const [gallop, run, trot, walk] = [11, 7, 6, 4].map(ride);
    for (const race of [gallop, run, trot, walk]) {
      expect(race.hits).toBe(JOUST_RING_COUNT);
      expect(race.took).toBeLessThan(JOUST_TIME_MS / 2);
    }
    expect(gallop.share).toBe(1);
    expect(gallop.said).toBe('You ran through 5 of 5 rings. +60 gold.');
    expect(run.share).toBeGreaterThan(0.85);
    expect(trot.share).toBeLessThan(run.share);
    expect(walk.share).toBeGreaterThan(0.4);
    expect(walk.share).toBeLessThan(0.7);
  });

  it('has room for a rider all along both its courses', () => {
    const { x, z } = WORLD_DESTINATION_BY_ID[JOUST].origin, rider = { r: 1.2, low: 0.3, high: 2.6 };
    for (const course of coursesOf(JOUST)) for (const [i, from] of course.slice(0, -1).entries()) {
      for (let part = 0; part <= 1; part += 1 / 32) {
        const ax = x + from.x + (course[i + 1].x - from.x) * part, az = z + from.z + (course[i + 1].z - from.z) * part;
        expect(roomFor(within(solidsIn(JOUST), ax, az, 3), standingSolids(JOUST), ax, az, rider), `${ax - x},${az - z}`).toBe(true);
      }
    }
  });

  it('is ridden on the other side of the road where the player has built on the first, also between two rings', () => {
    const { x } = WORLD_DESTINATION_BY_ID[JOUST].origin;
    const side = () => new Set(joustChallengeState.rings.map((ring) => Math.sign(ring.x - x)));
    startJoustChallenge(JOUST);
    expect(side()).toEqual(new Set([-1]));
    const [a, b] = joustChallengeState.rings, between = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    startJoustChallenge(JOUST, (ax, az) => Math.hypot(ax - between.x, az - between.z) > 4);
    expect(side()).toEqual(new Set([1]));
    // both are taken: the one with the least in the way
    startJoustChallenge(JOUST, (ax, az) => ax > x ? az > between.z : Math.hypot(ax - between.x, az - between.z) > 4);
    expect(side()).toEqual(new Set([-1]));
  });

  it('has its rings stand across the way one comes', () => {
    startJoustChallenge(JOUST);
    const { rings } = joustChallengeState;
    rings.slice(1).forEach((to, i) => {
      const from = rings[i], way = Math.atan2(to.x - from.x, to.z - from.z);
      expect(Math.cos(way - to.turn), `${i + 1}`).toBeGreaterThan(0.95);
    });
  });

  it('keeps the first ring gold until the player comes, and lights the next from that moment', () => {
    startJoustChallenge(JOUST); // at 1000
    const w = riding();
    onRing(w, 0, 2.3);
    tickJoust(w.st, 31_000, w.deps); // outside the ring's 2.2 m: not struck
    expect(joustChallengeState).toMatchObject({ hits: 0, ringIndex: 0 });
    onRing(w, 0, 2.1);
    tickJoust(w.st, 32_000, w.deps);
    expect(joustChallengeState).toMatchObject({ hits: 1, precisionSum: 1, ringIndex: 1, ringActivatedAt: 32_000, active: true });
    expect(w.calls).toEqual([['play', 'thud', 0.7]]);
  });

  it('counts a later ring by how soon the player is through: in full for 2.5 s, then less and less', () => {
    for (const [after, share] of [[100, 1], [2500, 1], [5250, 0.5], [7999, 0]]) {
      startJoustChallenge(JOUST);
      Object.assign(joustChallengeState, { ringIndex: 1, ringActivatedAt: 1000 });
      const w = riding();
      onRing(w, 1);
      tickJoust(w.st, 1000 + after, w.deps);
      expect(joustChallengeState).toMatchObject({ hits: 1, precisionSum: expect.closeTo(share, 2), ringIndex: 2 });
    }
  });

  it('passes a later ring not struck within 8 s, at nought', () => {
    startJoustChallenge(JOUST);
    Object.assign(joustChallengeState, { ringIndex: 1, ringActivatedAt: 1000 });
    const w = riding();
    tickJoust(w.st, 8999, w.deps);
    expect(joustChallengeState.ringIndex).toBe(1);
    tickJoust(w.st, 9000, w.deps);
    expect(joustChallengeState).toMatchObject({ hits: 0, precisionSum: 0, ringIndex: 2, ringActivatedAt: 9000 });
    expect(w.calls).toEqual([]);
  });

  it('is over with the fifth ring: gold and experience by the average over all five, rings never reached counting as nought', () => {
    startJoustChallenge(JOUST);
    Object.assign(joustChallengeState, { ringIndex: 4, hits: 2, precisionSum: 1.5, ringActivatedAt: 1000 });
    const w = riding();
    onRing(w, 4);
    tickJoust(w.st, 6250, w.deps); // half more: 2.0 over five rings is 0.4
    expect(joustChallengeState.active).toBe(false);
    expect(w.calls).toEqual([
      ['play', 'thud', 0.7], ['addItems', { gold: 24 }, 'grant'], ['addXp', 'combat', 28],
      ['notify', 'You ran through 3 of 5 rings. +24 gold.', true],
    ]);
  });

  it('is over at its deadline too, and pays nothing — but says so — when nothing was struck', () => {
    startJoustChallenge(JOUST);
    const w = riding();
    onRing(w, 0); // on the gold ring, and too late: the clock is tested first
    tickJoust(w.st, joustChallengeState.deadline, w.deps);
    expect(joustChallengeState).toMatchObject({ active: false, hits: 0 });
    expect(w.calls).toEqual([['notify', 'You ran through 0 of 5 rings. You can try again whenever you like.', true]]);
  });
});

// G-12a · golden, written and run on the unchanged base (wave 75.2's merge): which minigame each ground runs —
// ChallengeRunner's dispatch, by these predicates and buildChallenge.ts's one ground. Unchanged by the wave: the
// minigames moved behind each ground's 'Trials' entry, the dispatch did not move.
describe('golden: each challenge ground to its minigame', () => {
  it('I builds, II and V gather, III and VI defend, IV jousts — one minigame each', () => {
    const kinds = ['challenge-1', 'challenge-2', 'challenge-3', 'challenge-4', 'challenge-5', 'challenge-6'].map((id) => [
      id,
      [id === BUILD_CHALLENGE_ID && 'build', isGatherChallenge(id) && 'gather', isDefendChallenge(id) && 'defend', isJoustChallenge(id) && 'joust']
        .filter(Boolean).join(','),
    ]);
    expect(kinds).toEqual([
      ['challenge-1', 'build'], ['challenge-2', 'gather'], ['challenge-3', 'defend'],
      ['challenge-4', 'joust'], ['challenge-5', 'gather'], ['challenge-6', 'defend'],
    ]);
    for (const other of [null, 'template-01', 'arena', 'dungeon']) {
      expect([isGatherChallenge(other), isDefendChallenge(other), isJoustChallenge(other), other === BUILD_CHALLENGE_ID]).toEqual([false, false, false, false]);
    }
  });
});
