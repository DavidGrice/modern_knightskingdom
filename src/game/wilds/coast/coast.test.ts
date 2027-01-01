// The Amber Coast: what the sea leaves there, the wreck, and the race along the water.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { walkFrom } from '@/testing/bricks';
import { begin, game } from '@/testing/session';
import { gameClock } from '../../clock';
import { SELL_PRICES } from '../../data/trade';
import { MARIT_GIVES, ON_THE_COAST } from '../../encounters/keepers/coast';
import { worldEnv } from '../../env';
import { bricksSolidIn } from '../../ownPlaces';
import { playerState } from '../../playerState';
import { WADE, WATER } from '../../realm/country';
import { LOTS } from '../../realm/plan';
import { ridingState } from '../../riding';
import { roomFor, within } from '../../solidGeometry';
import { solidsIn } from '../../solids';
import { beginContest, contest, endContest, stepContest } from '../contest';
import { deedsHere, doDeed } from '../deeds';
import { STUD } from '../helpers';
import { wildY } from '../land';
import { strand } from './contest';
import { ARRIVAL, HUT, TIDE, WRECK } from './plan';
import { amberLeft, left, PIECES, WRECK_AGAIN } from './tide';

const PLACE = 'amber-coast', LOT = LOTS[PLACE], said: string[] = [];
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  said.length = 0;
  begin({ destination: PLACE, dayCount: 3, notify: (text: string) => { said.push(text); } });
  worldEnv.dayCount = 3;
  Object.assign(playerState, { x: LOT.x, z: LOT.z, riding: false });
  ridingState.active = false;
  endContest();
});

describe('the Amber Coast', () => {
  it('lets one walk into the hut, and through the hole in its side into the hold of the wreck', () => {
    const solids = bricksSolidIn(PLACE, 1, game().places).map((it) => ({ ...it, x: it.x - LOT.x, z: it.z - LOT.z })), ground = (x: number, z: number) => wildY(PLACE, (x + 0.5) * STUD, (z + 0.5) * STUD);
    const to = walkFrom(solids, { x: -300, z: -60, w: 440, d: 160 }, { x: Math.round(ARRIVAL.x / STUD), z: Math.round(ARRIVAL.z / STUD) }, ground);
    expect(to(HUT.x, HUT.z)).toBeDefined();
    expect(to(WRECK.x + 10, WRECK.z)).toBeDefined();
    expect(to(WRECK.x - 5, WRECK.z)).toBeDefined();
  });

  it('has amber at the edge of its water every morning, never twice in the same places, and none of it out of reach', () => {
    for (const [x, z] of TIDE) {
      const y = wildY(PLACE, x, z);
      expect(y, `${x} ${z}`).toBeGreaterThan(WATER - WADE * 0.4);
      expect(y, `${x} ${z}`).toBeLessThan(0.9);
      expect(roomFor(within(solidsIn(PLACE), LOT.x + x, LOT.z + z, 2), [], LOT.x + x, LOT.z + z, { r: 0.5, low: y + 0.2, high: y + 1.8 })).toBe(true);
    }
    for (let day = 1; day < 30; day++) expect(new Set(left(day)).size).toBe(PIECES);
    expect(left(3)).not.toEqual(left(4));
    const [first] = deedsHere(game());
    doDeed(first.t.id, game());
    expect(game().inventory.amber).toBeGreaterThan(0);
    expect(amberLeft(game().places, 3)).toHaveLength(PIECES - 1);
    expect(amberLeft(game().places, 4)).toHaveLength(PIECES);
  });

  it('has something in the hold of its wreck once in a week', () => {
    const wreck = (dayCount: number) => deedsHere({ ...game(), dayCount }).some(({ t }) => t.id === 'wreck');
    expect(wreck(3)).toBe(true);
    doDeed('wreck', game());
    expect([wreck(3), wreck(2 + WRECK_AGAIN), wreck(3 + WRECK_AGAIN)]).toEqual([false, false, true]);
    expect(said.at(-1)).toMatch(/^Between the ribs of the ship you find /);
  });

  it('has Marit, who gives more for amber than the merchant does', () => {
    begin({ destination: PLACE, inventory: { amber: 3 } });
    expect(ON_THE_COAST[0].pages!().hail().choices[0].does!()).toBe('sold');
    expect([game().inventory.gold, game().inventory.amber ?? 0, MARIT_GIVES > SELL_PRICES.amber! * 1.25]).toEqual([3 * MARIT_GIVES, 0, true]);
  });
});

describe('the race along the water', () => {
  /** rides from pole to pole, so many metres a second on the whole */
  function ride(pace: number): void {
    const { spots } = strand();
    beginContest(strand());
    let at = { x: spots[0].x - 25, z: spots[0].z };
    const now = vi.spyOn(gameClock, 'now');
    let time = gameClock.now();
    for (const { x, z } of spots) {
      const far = Math.hypot(x - at.x, z - at.z);
      for (let s = 0; s < far && contest.on; s += 1) {
        time += 1000 / pace;
        now.mockReturnValue(time);
        Object.assign(playerState, { x: LOT.x + at.x + ((x - at.x) * s) / far, z: LOT.z + at.z + ((z - at.z) * s) / far });
        stepContest();
      }
      at = { x, z };
    }
    now.mockRestore();
  }

  it('is won on horseback by whoever gallops for some of it, and by nobody at a trot', () => {
    ridingState.active = true;
    ride(6);
    expect([contest.on, game().places.won]).toEqual([null, []]);
    ride(8);
    expect([contest.on, game().places.won, game().inventory.gold]).toEqual([null, ['strand'], strand().first.gold]);
  });

  it('counts no pole for whoever is on foot', () => {
    ride(9);
    expect([contest.done, game().places.won]).toEqual([0, []]);
  });

  it('has nothing in the way from each pole to the next', () => {
    const { spots } = strand(), solids = solidsIn(PLACE);
    spots.slice(1).forEach(({ x, z }, i) => {
      const from = spots[i], far = Math.hypot(x - from.x, z - from.z);
      for (let s = 0; s <= far; s += 1) {
        const [px, pz] = [from.x + ((x - from.x) * s) / far, from.z + ((z - from.z) * s) / far], y = wildY(PLACE, px, pz);
        expect(y, `${px} ${pz}`).toBeGreaterThan(WATER - 0.2);
        expect(roomFor(within(solids, LOT.x + px, LOT.z + pz, 3), [], LOT.x + px, LOT.z + pz, { r: 1.6, low: y + 0.5, high: y + 2.8 }), `${px} ${pz}`).toBe(true);
      }
    });
  });

  it('is begun with Joscelin from the saddle', () => {
    const pages = () => ON_THE_COAST[1].pages!();
    expect(pages().hail().choices.map(({ words }) => words)).not.toContain('I am ready.');
    playerState.riding = true;
    pages().hail().choices[0].does!();
    expect(contest.on).toBe(strand());
  });
});
