// Travelling by road: where the way goes, what one can go there by and what that costs, and what comes of it on the way.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { begin, game } from '@/testing/session';
import { CHALLENGE_DESTINATIONS, TEMPLATE_ARRIVAL_SPAWN } from '../data/worlds';
import { SIGNPOST } from '../data/world';
import { worldEnv } from '../env';
import { defenderOrders, registerDefender } from '../defenders';
import { playerState } from '../playerState';
import { onArrival } from '../realm/crossing';
import { challengeGateOf } from '../realm/challengeGates';
import { roadFar } from '../realm/country';
import { LOTS, placeOn, type RealmPlace } from '../realm/plan';
import { trailFar } from '../realm/trails';
import { horses, ridingState, stabledHorses } from '../riding';
import type { GameState } from '../store/gameStore';
import * as picker from '../encounters/picker';
import * as ground from '../ground';
import { boundFor, nextOnTheWay, showTheWay } from './bound';
import { beginJourney, journeyNow, longWay, passTime, stepJourney, veil } from './journey';
import { fareFor, offerTo, setOut, stoppedAt } from './setOut';
import { BY_SEA, HOME, wayTo } from './ways';

vi.mock('@/lib/audio', () => ({ audio: { play() {}, playVoice() {}, stopVoice() {}, setLoop() {} } }));

/** (all that a road goes to) */
const PLACES = (Object.keys(LOTS) as RealmPlace[]).filter((place) => place !== BY_SEA);
const at = (x: number, z: number) => Object.assign(playerState, { x, z, pendingTeleport: null });
const at_ = (place: RealmPlace) => { const { x, z } = TEMPLATE_ARRIVAL_SPAWN[place]; at(x, z); };
/** a journey to its end, or for so many seconds */
const go = (seconds = 10) => { for (let t = 0; t < seconds; t += 0.05) stepJourney(0.05); };
const horse = (more = {}) => { horses.h1 = { id: 'h1', x: playerState.x + 2, z: playerState.z, y: 0, yaw: 0, world: game().destination, mounted: false, url: '', ...more } as never; stabledHorses.ids.push('h1'); };
const start = (more: Partial<GameState> = {}) => {
  begin({ visitedWorlds: PLACES, inventory: { ...game().inventory, gold: 50 }, ...more });
  at(SIGNPOST.x, SIGNPOST.z + 2);
};

beforeEach(() => {
  vi.restoreAllMocks();
  stabledHorses.ids.length = 0;
  stabledHorses.assigned = {};
  for (const id in horses) delete horses[id];
  defenderOrders.overrides = {};
  start();
  Object.assign(ridingState, { active: false, horseId: null });
  Object.assign(worldEnv, { time: 0.4, dayCount: 3 });
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
});

describe('the way', () => {
  it('goes by the roads and trails, from every place to every other and home', () => {
    for (const from of PLACES) {
      at_(from);
      for (const to of [...PLACES.filter((it) => it !== from), HOME]) {
        const way = wayTo(to, from, playerState.x, playerState.z)!, [ex, ez] = way.at(-1)!;
        const goal = to === HOME ? { x: SIGNPOST.x, z: SIGNPOST.z + 3 } : TEMPLATE_ARRIVAL_SPAWN[to];
        expect([from, to, Math.hypot(ex - goal.x, ez - goal.z) < 6]).toEqual([from, to, true]);
        // (in the open country it never leaves the road)
        for (const [x, z] of way) if (placeOn(x, z) === null && Math.max(Math.abs(x), Math.abs(z)) > 80) expect([from, to, Math.min(roadFar(x, z), trailFar(x, z)) < 8]).toEqual([from, to, true]);
      }
    }
  });

  it('from anywhere in the country is that by the nearest road, and leads on and not back', () => {
    const whole = wayTo('template-06', null, SIGNPOST.x, SIGNPOST.z)!, half = whole[Math.floor(whole.length / 2)];
    const rest = wayTo('template-06', null, half[0], half[1])!;
    expect(longWay(rest)).toBeLessThan(longWay(whole));
    expect(longWay(rest)).toBeGreaterThan(200);
  });

  it("to one of Richard's grounds ends before its gate", () => {
    for (const { id } of CHALLENGE_DESTINATIONS) {
      const [x, z] = wayTo(id, null, SIGNPOST.x, SIGNPOST.z)!.at(-1)!, gate = challengeGateOf(id)!;
      expect(Math.hypot(x - gate.x, z - gate.z)).toBeLessThan(5);
    }
  });
});

describe('what there is to go by', () => {
  it('is the cart at a signpost, for coins by how far it is, and nothing away from one', () => {
    const near = offerTo('template-01'), all = PLACES.map((id) => offerTo(id));
    expect(near).toMatchObject({ by: 'cart', fare: fareFor(near.metres) });
    for (const { fare } of all) expect(fare >= 2 && fare <= 15).toBe(true);
    at(60, -40);
    expect(offerTo('template-01')).toMatchObject({ by: null, why: expect.stringContaining('signposts') });
    start({ destination: 'template-02' });
    at_('template-02');
    expect(offerTo(HOME).by).toBe('cart');
  });

  it('is not the cart for whoever cannot pay', () => {
    start({ inventory: { ...game().inventory, gold: 1 } });
    expect(offerTo('template-01')).toMatchObject({ by: null, why: expect.stringContaining('gold, which you do not have') });
    expect(setOut('template-01')).toBe(false);
    expect([game().inventory.gold, journeyNow()]).toEqual([1, null]);
  });

  it('is a horse of their own near by, from anywhere and for nothing, and faster', () => {
    const cart = offerTo('template-06');
    at(60, -40);
    horse();
    const ride = offerTo('template-06');
    expect([ride.by, ride.fare]).toEqual(['ride', 0]);
    expect(ride.takes).toBeLessThan(cart.takes * 0.7);
    horses.h1.world = 'template-02';
    expect(offerTo('template-06').by).toBeNull();
    horses.h1.world = null;
    stabledHorses.assigned.someone = 'h1';
    expect(offerTo('template-06').by).toBeNull();
  });

  it('is nothing to where one has never been, nor out of a house or a closed place', () => {
    start({ visitedWorlds: [] });
    expect(offerTo('template-06')).toMatchObject({ by: null, isUnseen: true });
    start({ interior: 'b1' });
    expect(offerTo('template-06').by).toBeNull();
    start({ destination: 'challenge-1' });
    expect(offerTo('template-06').by).toBeNull();
    start({ visitedWorlds: [] });
    expect([offerTo('challenge-5').by, offerTo('challenge-5').isUnseen]).toEqual([null, undefined]);
  });
});

describe('a journey', () => {
  it('goes dark, lets the hours go by, and ends where it should', () => {
    vi.spyOn(ground, 'isLaid').mockReturnValue(true);
    const { takes, metres } = offerTo('template-06'), before = worldEnv.dayCount + worldEnv.time, arrivals: (string | null)[] = [];
    onArrival(({ place }) => arrivals.push(place));
    expect(setOut('template-06')).toBe(true);
    const seen = [];
    for (let i = 0; i < 40 && journeyNow(); i++) { seen.push(veil()); stepJourney(0.05); }
    expect([Math.max(...seen) > 0.85, seen[0], journeyNow(), veil()]).toEqual([true, 0, null, 0]);
    expect(worldEnv.dayCount + worldEnv.time - before).toBeCloseTo(takes / worldEnv.dayLength, 5);
    expect([game().destination, game().inventory.gold, arrivals]).toEqual(['template-06', 50 - fareFor(metres), ['template-06']]);
    // (and they look at the place, whichever way the road comes)
    const { x, z, yaw } = playerState.pendingTeleport!, goal = TEMPLATE_ARRIVAL_SPAWN['template-06'];
    expect(Math.hypot(x - goal.x, z - goal.z)).toBeLessThan(6);
    expect(yaw).toBe(goal.yaw);
  });

  it('counts a day that turns over on the way', () => {
    worldEnv.time = 0.95;
    passTime(worldEnv.dayLength * 0.1);
    expect([worldEnv.dayCount, worldEnv.time]).toEqual([4, expect.closeTo(0.05, 5)]);
  });

  it('is ridden along the road, at first and at last', () => {
    const way = wayTo('template-06', null, SIGNPOST.x, SIGNPOST.z)!, long = longWay(way);
    beginJourney({ by: 'ride', way, goes: long, takes: 10, arrive: () => true });
    const spots: { x: number; z: number }[] = [];
    for (let i = 0; i < 400 && journeyNow(); i++) { const on = stepJourney(1 / 60); if (on) spots.push(on); }
    const steps = spots.slice(1).map((on, i) => Math.hypot(on.x - spots[i].x, on.z - spots[i].z)), jumps = steps.filter((step) => step > 0.4);
    expect([jumps.length, jumps[0] > 200]).toEqual([1, true]); // (a jump only while it is dark)
    expect(Math.hypot(spots[0].x - way[0][0], spots[0].z - way[0][1])).toBeLessThan(0.1);
    expect(Math.hypot(spots.at(-1)!.x - way.at(-1)![0], spots.at(-1)!.z - way.at(-1)![1])).toBeLessThan(0.5);
  });

  it('to somebody ends before them', () => {
    start({ visitedWorlds: PLACES });
    setOut('template-01', 'john');
    go();
    expect([game().destination, playerState.pendingTeleport !== null]).toEqual(['template-01', true]);
  });

  it('is over with the session', () => {
    setOut('template-06');
    begin();
    expect([journeyNow(), veil()]).toEqual([null, 0]);
  });
});

describe('somebody in the way', () => {
  const way = () => wayTo('template-06', null, SIGNPOST.x, SIGNPOST.z)!;
  it('stops a rider now and then, out in the open, and less often one whose guards ride along', () => {
    vi.spyOn(picker, 'tension').mockReturnValue(2);
    let n = 0;
    const dice = () => ((n = (n * 16807 + 11) % 2147483647) / 2147483647), many = (guards: number) => { n = 5; return Array.from({ length: 2000 }, () => stoppedAt(way(), guards, dice)).filter((s) => s !== null); };
    const alone = many(0), three = many(2);
    expect([alone.length > 100 && alone.length <= 420, three.length < alone.length / 2.5]).toEqual([true, true]);
  });

  it('does not stop who has nothing to take', () => {
    vi.spyOn(picker, 'tension').mockReturnValue(0);
    expect(stoppedAt(way(), 0, () => 0)).toBeNull();
  });

  it('is met there, and the time and the way are only so much of the whole; and a guard who follows is there too', () => {
    vi.spyOn(picker, 'tension').mockReturnValue(3);
    horse();
    const ada = { id: 'g1', name: 'Ada', job: 'defender' } as GameState['villagers'][number];
    start({ villagers: [ada] });
    horse();
    stabledHorses.assigned.g1 = 'h2';
    defenderOrders.overrides.g1 = 'follow';
    const guard = registerDefender('g1', 0, 0, 0), whole = offerTo('template-06').takes, before = worldEnv.dayCount + worldEnv.time;
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    expect(setOut('template-06')).toBe(true);
    go();
    const here = playerState.pendingTeleport!, passed = (worldEnv.dayCount + worldEnv.time - before) * worldEnv.dayLength;
    expect([game().destination, placeOn(here.x, here.z), passed > 0 && passed < whole * 0.8]).toEqual([null, null, true]);
    expect(Math.hypot(guard.x - here.x, guard.z - here.z)).toBeLessThan(50);
  });
});

describe('the way that is shown', () => {
  it('is out by the gate, along the road and in, and over once they are there', () => {
    showTheWay('template-06');
    const far = (it: { x: number; z: number } | null, x: number, z: number) => Math.hypot(it!.x - x, it!.z - z);
    expect(far(nextOnTheWay('template-06', null, 0, 0), 0, 0)).toBeLessThan(60);
    const way = wayTo('template-06', null, SIGNPOST.x, SIGNPOST.z)!, [x, z] = way.find(([px, pz]) => Math.hypot(px, pz) > 320)!;
    const next = nextOnTheWay('template-06', null, x, z);
    expect([far(next, x, z) > 60 && far(next, x, z) < 115, roadFar(next!.x, next!.z) < 4]).toEqual([true, true]);
    game().comeTo('template-06');
    expect(boundFor()).toBeNull();
  });
});
