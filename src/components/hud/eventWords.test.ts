import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildChallengeState, startBuildChallenge } from '@/game/buildChallenge';
import { defendChallengeState, gatherChallengeState, joustChallengeState } from '@/game/challengeModes';
import { gameClock } from '@/game/clock';
import { CHALLENGE_DESTINATIONS } from '@/game/data/worlds';
import { raidPlan, resetDirectors } from '@/game/directors/state';
import { SURVIVE_DURATION_MS, dungeonState } from '@/game/dungeon';
import * as assault from '@/game/hideoutAssault';
import * as siege from '@/game/strongholdSiege';
import { useGameStore } from '@/game/store/gameStore';
import { startTrial } from '@/game/trials';
import { eventOf } from './eventWords';

const event = () => eventOf(useGameStore.getState());
const at = (destination: string | null) => useGameStore.setState({ destination });
const GROUND = CHALLENGE_DESTINATIONS.map((d) => d.id); // I to VI

beforeEach(() => useGameStore.setState(useGameStore.getInitialState(), true));
afterEach(() => {
  vi.restoreAllMocks();
  resetDirectors();
  dungeonState.layout = null;
  for (const trial of [buildChallengeState, gatherChallengeState, defendChallengeState, joustChallengeState]) trial.active = false;
});

it('says nothing as long as nothing is going on', () => {
  expect(event()).toBeNull();
  at('template-03');
  expect(event()).toBeNull();
  at(GROUND[0]);
  expect(event()).toBeNull();
});

describe('an honor', () => {
  it('is told before anything else', () => {
    raidPlan.incoming = 20;
    useGameStore.setState({ ceremony: { rank: 'Knight' } });
    expect(event()).toEqual({ title: 'Knight', words: 'King Leo bestows the honor upon you' });
    useGameStore.setState({ ceremony: { title: 'Champion of the Lists' } });
    expect(event()).toEqual({ title: 'Champion of the Lists', words: 'King Leo knights you, for the last of Richard’s challenges' });
  });
});

describe('raiders on their way', () => {
  beforeEach(() => Object.assign(raidPlan, { incoming: 24, sides: [Math.PI / 2, 0] }));

  it('are told at home, from where they come and how soon, and nobody is to miss it', () => {
    expect(event()).toEqual({ title: 'Raiders on the road', words: 'They come from the south and the east', until: 24, urgent: true });
    at('template-01');
    expect(event()).toBeNull(); // (away from home a notice says so)
    at(null);
    raidPlan.incoming = 0;
    expect(event()).toBeNull(); // they are here
  });

  it('go by their band’s name, once its hideout has been found', () => {
    raidPlan.source = { band: 'template-03' } as never;
    const band = (scouted: boolean) => useGameStore.setState({ hideouts: [{ destination: 'template-03', strength: 3, scouted, burntUntil: 0, lastGrowthDay: 0 }] as never });
    band(false);
    expect(event()!.title).toBe('Raiders on the road');
    band(true);
    expect(event()!.title).toBe('The Reed Wolves on the road');
  });
});

it('tells a siege, and then the storming of the camp', () => {
  const words = (title: string) => ({ title, words: 'whose, and how it stands' });
  vi.spyOn(assault, 'assaultWords').mockReturnValue(words('Cut down their sentries'));
  at('template-06');
  expect(event()).toEqual(words('Cut down their sentries'));
  vi.spyOn(siege, 'siegeWords').mockReturnValue(words('Batter down the gate'));
  expect(event()).toEqual(words('Batter down the gate'));
});

it('tells the stand in the Crypt while it lasts', () => {
  const room = { objective: 'survive', surviveDeadline: 0, cleared: false };
  dungeonState.layout = { rooms: [{ objective: 'combat', surviveDeadline: 0, cleared: false }, room] } as never;
  at('dungeon');
  expect(event()).toBeNull(); // nobody has come into it yet
  room.surviveDeadline = gameClock.now() + SURVIVE_DURATION_MS;
  gameClock.advance(12.5);
  expect(event()).toEqual({ title: 'Hold the line', words: 'They come until the time is up', left: 38, share: expect.closeTo(0.25, 9) });
  room.cleared = true;
  expect(event()).toBeNull();
});

describe('a trial', () => {
  it('of building', () => {
    at(GROUND[0]);
    startBuildChallenge();
    buildChallengeState.built = 2;
    gameClock.advance(10.2);
    expect(event()).toEqual({ title: 'Raise 6 pieces', words: '2 of 6 raised', left: 80, share: 2 / 6 });
  });

  it('of gathering', () => {
    at(GROUND[1]);
    startTrial(GROUND[1]);
    for (const point of gatherChallengeState.points.slice(0, 3)) point.collected = true;
    expect(event()).toEqual({ title: 'Gather the markers', words: '3 of 6 gathered', left: 75, share: 0.5 });
  });

  it('of the banner to be held: how much of it there still is', () => {
    at(GROUND[2]);
    startTrial(GROUND[2]);
    defendChallengeState.plotHp = 40;
    expect(event()).toEqual({ title: 'Hold the banner', words: 'Keep them away from it', left: 90, share: 0.4 });
  });

  it('of the rings', () => {
    at(GROUND[3]);
    startTrial(GROUND[3]);
    expect(event()).toEqual({ title: 'Tilt at the rings', words: 'Ring 1 of 5', left: 45, share: 0 });
    Object.assign(joustChallengeState, { ringIndex: 2, hits: 2, precisionSum: 1.64 });
    expect(event()).toMatchObject({ words: 'Ring 3 of 5, 82% precision', share: 0.4 });
    joustChallengeState.ringIndex = 5;
    expect(event()!.words).toMatch(/^Ring 5 of 5/);
  });

  it('is told only where it runs', () => {
    at(GROUND[0]);
    startBuildChallenge();
    at(GROUND[1]);
    expect(event()).toBeNull();
  });
});
