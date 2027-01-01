// The Ember Isle: its fire, the dragon that hears whoever runs, what lies in its bed, and the ferry there and back.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isInFire } from '@/components/places/IsleFire';
import { audio } from '@/lib/audio';
import { walkFrom } from '@/testing/bricks';
import { begin, game } from '@/testing/session';
import { ferryman } from '../../encounters/keepers/ferryman';
import { worldEnv } from '../../env';
import { bricksSolidIn } from '../../ownPlaces';
import { playerState } from '../../playerState';
import { alongLine, longOf } from '../../realm/lines';
import { LOTS, placeOn } from '../../realm/plan';
import { FARE, sail } from '../../travel/ferry';
import { ON_THE_PIER, PUT_DOWN } from '../../travel/ferry.data';
import { journeyNow, stepJourney } from '../../travel/journey';
import { offerTo } from '../../travel/setOut';
import { deedsHere, doDeed } from '../deeds';
import { PLATE, STUD } from '../helpers';
import { wildY } from '../land';
import { HOARDS_AGAIN } from './deeds';
import { BURNS, CALM_AFTER, dragon, FORGETS, forgetDragon, HEARS, stepDragon, type News } from './dragon';
import { ARRIVAL, BED, BRIM, DRAGON, HOARD, ISLE, LANDING, PEAK, STREAMS } from './plan';

const PLACE = 'ember-isle', LOT = LOTS[PLACE], said: string[] = [];
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  said.length = 0;
  begin({ destination: PLACE, dayCount: 20, notify: (text: string) => { said.push(text); } });
  worldEnv.dayCount = 20;
  forgetDragon();
});

describe('the Ember Isle', () => {
  it('lets one walk from the landing stage to the dragon\'s bed, and round what lies in it', () => {
    const solids = bricksSolidIn(PLACE, 1, game().places).map((it) => ({ ...it, x: it.x - LOT.x, z: it.z - LOT.z })), ground = (x: number, z: number) => wildY(PLACE, (x + 0.5) * STUD, (z + 0.5) * STUD);
    const to = walkFrom(solids, { x: -230, z: -380, w: 330, d: 880 }, { x: Math.round(ARRIVAL.x / STUD), z: Math.round(ARRIVAL.z / STUD) }, ground);
    expect(to(Math.round((HOARD.x - 4) / STUD), Math.round((HOARD.z + 3) / STUD))).toBeCloseTo(BED.up * PLATE, 1);
    expect(to(LANDING.x + 5, LANDING.z + 40)).toBeCloseTo((LANDING.up + 1) * PLATE, 2);
  });

  it('has fire in its mountain that stays in there, and streams of it that go down to the sea', () => {
    for (let way = 0; way < 2 * Math.PI; way += 0.05) {
      const rim = Math.max(...[PEAK.bowl, PEAK.bowl + 2, PEAK.bowl + 4, PEAK.bowl + 6, PEAK.bowl + 8].map((r) => wildY(PLACE, PEAK.x + Math.sin(way) * r, PEAK.z + Math.cos(way) * r)));
      expect(rim).toBeGreaterThan(BRIM);
    }
    for (const line of STREAMS) {
      let was = Infinity;
      for (let s = PEAK.bowl + 8; s < longOf(line); s += 4) { const { x, z } = alongLine(line, s), y = wildY(PLACE, x, z); expect(y, `${x} ${z}`).toBeLessThan(was + 0.45); was = Math.min(was, y); }
      expect(was).toBeLessThan(0);
    }
  });

  it('burns whoever steps into it, and nobody on a way', () => {
    const [x, z] = STREAMS[0][3];
    expect(isInFire(x, wildY(PLACE, x, z), z)).toBe(true);
    expect(isInFire(x, wildY(PLACE, x, z) + 2, z)).toBe(false);
    for (const line of [ISLE.wayIn, ...ISLE.ways]) for (let s = 0; s < longOf(line); s += 1) { const at = alongLine(line, s); expect(isInFire(at.x, wildY(PLACE, at.x, at.z), at.z)).toBe(false); }
  });
});

describe('the dragon', () => {
  /** somebody goes from so far off to so near, that fast, and says what they heard of it */
  function come(from: number, to: number, pace: number): News[] {
    const news: News[] = [];
    for (let far = from; far > to; far -= pace * 0.05) { const one = stepDragon(0.05, { x: DRAGON.x + far, z: DRAGON.z }, far, pace); if (one) news.push(one); }
    return news;
  }
  const wait = (seconds: number, far: number, at = { x: DRAGON.x + far, z: DRAGON.z }): News[] => Array.from({ length: seconds * 20 }, () => stepDragon(0.05, at, far, 0)).filter((one): one is News => !!one);

  it('wakes for whoever comes running, but not for somebody who walks and stands still in between', () => {
    expect(come(HEARS + 5, 4, 7)).toContain('wakes');
    forgetDragon();
    expect(come(HEARS + 5, 18, 4)).not.toContain('wakes');
    wait(5, 18);
    expect(come(18, 4, 4)).not.toContain('wakes');
    expect(dragon.isAwake).toBe(false);
  });

  it('sleeps on for whoever is far off, however they run', () => {
    expect(come(90, HEARS + 1, 7)).toEqual([]);
    expect(dragon.wakes).toBe(0);
  });

  it('breathes at where they are once it is awake, which burns whoever stays there and nobody who has gone on', () => {
    come(HEARS + 5, 4, 7);
    expect(wait(4, 15)).toEqual(expect.arrayContaining(['breathes', 'burns']));
    forgetDragon();
    come(HEARS + 5, 4, 7);
    const news: (News | null)[] = [];
    for (let i = 0; i < 100; i++) news.push(stepDragon(0.05, { x: DRAGON.x + 15, z: DRAGON.z + i * 0.35 }, 20, 7));
    expect([news.includes('breathes'), news.includes('burns'), BURNS < 7 * 0.75]).toEqual([true, false, true]);
  });

  it('lies down again once they have been gone for a while', () => {
    come(HEARS + 5, 4, 7);
    expect(wait(CALM_AFTER + 1, FORGETS + 5)).toContain('sleeps');
    expect(dragon).toMatchObject({ isAwake: false, wakes: 0 });
  });

  it('has a bed that is worth it, once in some days, and hears it when gold slides', () => {
    doDeed('hoard', game());
    expect(game().inventory.gold).toBeGreaterThan(100);
    expect(dragon.wakes).toBeGreaterThan(0.3);
    expect([deedsHere(game()).length, deedsHere({ ...game(), dayCount: 20 + HOARDS_AGAIN }).length]).toEqual([0, 1]);
    dragon.isAwake = true;
    expect(deedsHere({ ...game(), dayCount: 60 })[0].t.actionable).toBe(false);
  });
});

describe('the ferry', () => {
  const cross = () => { for (let i = 0; i < 200 && journeyNow(); i++) stepJourney(0.05); };

  it('takes one over for some gold and back again, and for nothing if one has none left', () => {
    begin({ destination: 'lantern-harbor', inventory: { gold: FARE } });
    Object.assign(playerState, ON_THE_PIER);
    expect(sail('ember-isle')).toBeNull();
    cross();
    expect([game().destination, game().inventory.gold, game().visitedWorlds.includes(PLACE)]).toEqual([PLACE, 0, true]);
    expect(playerState.pendingTeleport).toMatchObject({ x: PUT_DOWN[PLACE].x, z: PUT_DOWN[PLACE].z });
    expect(ferryman('lantern-harbor')().hail().choices[0].words).toBe('I have nothing left. Will you take me home?');
    expect(sail('lantern-harbor')).toBeNull();
    cross();
    expect(game().destination).toBe('lantern-harbor');
    expect(sail('ember-isle')).toBe('poor');
  });

  it('puts one down on land in the right place, and is the only way there', () => {
    for (const [place, { x, z }] of Object.entries(PUT_DOWN)) {
      expect(placeOn(x, z)).toBe(place);
      expect(wildY(place as keyof typeof PUT_DOWN, x - LOTS[place as keyof typeof PUT_DOWN].x, z - LOTS[place as keyof typeof PUT_DOWN].z)).toBeGreaterThan(0.3);
    }
    begin({ destination: null });
    expect(offerTo(PLACE)).toMatchObject({ by: null, why: expect.stringContaining('ferry'), isUnseen: true });
    begin({ destination: PLACE, visitedWorlds: [PLACE] });
    expect(offerTo('template-01').why).toContain('ferry');
  });
});
