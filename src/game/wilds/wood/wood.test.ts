// The Hollow Wood: the village in its trees can be walked through from the stairs on, and the contest under it can be won.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eventOf } from '@/components/hud/eventWords';
import { audio } from '@/lib/audio';
import { walkFrom } from '@/testing/bricks';
import { begin, game } from '@/testing/session';
import { gameClock } from '../../clock';
import { stepBolt, type Bolt } from '../../combat/projectiles';
import { IN_THE_WOOD } from '../../encounters/keepers/wood';
import { worldEnv } from '../../env';
import { firstInTheWay } from '../../navgrid';
import { bricksSolidIn } from '../../ownPlaces';
import { playerState } from '../../playerState';
import { LOTS } from '../../realm/plan';
import { beginContest, contest, endContest, stepContest } from '../contest';
import { deedsHere, doDeed } from '../deeds';
import { PLATE, STUD } from '../helpers';
import { wildY } from '../land';
import { ARCHERS, QUIVER } from './contest';
import { GROWS } from './deeds';
import { ARRIVAL, DECK, HOLLOW, OLD_TREES, platform, STAIRS, STAND } from './plan';

const PLACE = 'hollow-wood', LOT = LOTS[PLACE], EYE = HOLLOW.up * PLATE + 1.5, said: string[] = [];
/** the player stands on the round floor */
const FROM = { x: LOT.x + STAND.x * STUD, y: EYE, z: LOT.z + STAND.z * STUD };
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  said.length = 0;
  begin({ destination: PLACE, dayCount: 3, notify: (text: string) => { said.push(text); } });
  worldEnv.dayCount = 3;
  Object.assign(playerState, { x: FROM.x, y: HOLLOW.up * PLATE, z: FROM.z });
  endContest();
});

/** an arrow goes to a spot, as straight as one that flies very fast */
function shoot({ x, y, z }: { x: number; y: number; z: number }): void {
  const to = { x: LOT.x + x - FROM.x, y: y - EYE, z: LOT.z + z - FROM.z }, bolt = { id: 1, kind: 'arrow', world: PLACE, pos: { ...FROM }, vel: { x: to.x * 10, y: to.y * 10 + 0.1, z: to.z * 10 }, age: 0, damage: 5 } as unknown as Bolt;
  for (let i = 0; i < 12 && !stepBolt(bolt, 0.01); i++);
}

describe('the Hollow Wood', () => {
  it('has a village up in its trees, and one gets from the way up the stairs to each of its platforms and into its houses', () => {
    const solids = bricksSolidIn(PLACE, 1, game().places).map((it) => ({ ...it, x: it.x - LOT.x, z: it.z - LOT.z })), ground = (x: number, z: number) => wildY(PLACE, (x + 0.5) * STUD, (z + 0.5) * STUD);
    // (once on the ground alone, and once up the stairs: there is no ground beside those, so that nobody goes on under the platforms)
    const goes = (on: (x: number, z: number) => number | null) => walkFrom(solids, { x: -70, z: -250, w: 290, d: 220 }, { x: Math.round(ARRIVAL.x / STUD), z: Math.round(ARRIVAL.z / STUD) }, on);
    const below = goes(ground), to = goes((x, z) => (x < STAIRS.x ? ground(x, z) : null)), up = (DECK + 1) * PLATE;
    for (const { x, z, r, opens, seed, hut } of OLD_TREES) {
      expect(platform(r, opens, 30, seed).lost).toBe(0);
      expect(to(x + 7, z + 7), `${x} ${z}`).toBeCloseTo(up, 2);
      if (hut) expect(to(x + (hut === 'east' ? 11 : 0), z + (hut === 'north' ? -11 : 0))).toBeCloseTo(up, 2);
    }
    for (const { name, at } of IN_THE_WOOD) for (const { x, z, high } of at.slice(0, 1)) expect((high ? to : below)(x, z), name).toBeCloseTo(high ? up : wildY(PLACE, x * STUD, z * STUD), 1);
  });

  it('has old yews to cut wood for bows from, that take some days to grow it again', () => {
    doDeed('yew 1', game());
    expect([game().inventory.wood, game().inventory.plank]).toEqual([4, 1]);
    expect(deedsHere(game()).map(({ t }) => t.actionable)).toEqual([true, false, true]);
    expect(deedsHere({ ...game(), dayCount: 3 + GROWS }).every(({ t }) => t.actionable)).toBe(true);
  });
});

describe("the archers' contest", () => {
  it('has marks that can all be seen from the round floor', () => {
    for (const { x, y, z } of ARCHERS.spots) expect(firstInTheWay(FROM.x, FROM.y, FROM.z, LOT.x + x, y, LOT.z + z, PLACE), `${x} ${y} ${z}`).toBeNull();
  });

  it('is won by whoever hits them all one after the other, with a purse for the first time and a smaller one once a day', () => {
    const win = () => { beginContest(ARCHERS); for (const spot of ARCHERS.spots) shoot(spot); };
    beginContest(ARCHERS);
    shoot(ARCHERS.spots[1]); // (that one is not up yet)
    expect(contest.done).toBe(0);
    shoot(ARCHERS.spots[0]);
    expect(eventOf(game())).toMatchObject({ title: "The archers' contest", words: '1 of 10 marks', share: 0.1 });
    for (const spot of ARCHERS.spots.slice(1)) shoot(spot);
    const { gold: had = 0 } = game().inventory;
    expect([contest.on, game().places.won, had]).toEqual([null, ['archers'], ARCHERS.first.gold]);
    win();
    expect(game().inventory.gold).toBe(had);
    worldEnv.dayCount = 4;
    win();
    expect([game().inventory.gold, game().places.won]).toEqual([had + ARCHERS.again.gold!, ['archers']]);
  });

  it('is over when the time is up, or when one walks away from it', () => {
    beginContest(ARCHERS);
    stepContest();
    expect(contest.on).toBe(ARCHERS);
    contest.deadline = gameClock.now() - 1;
    stepContest();
    expect([contest.on, said.at(-1)]).toEqual([null, 'The time is up, with 0 of 10 marks. Try it again.']);
    beginContest(ARCHERS);
    playerState.x = LOT.x - LOT.halfX;
    stepContest();
    expect([contest.on, said.at(-1)]).toEqual([null, 'You leave the contest.']);
  });

  it('is begun with Master Fulk, who lends arrows to whoever has too few, but only to somebody with a bow', () => {
    const pages = () => IN_THE_WOOD[0].pages!();
    expect(pages().hail().choices.map(({ words }) => words)).not.toContain('I will shoot.');
    begin({ destination: PLACE, inventory: { longbow: 1, arrow: 2 } });
    pages().hail().choices[0].does!();
    expect([contest.on, game().inventory.arrow]).toEqual([ARCHERS, QUIVER]);
  });

  it('is told of nowhere else once it is over', () => { expect(eventOf(game())).toBeNull(); });
});

describe('Dame Isolde', () => {
  it('gives a falcon to whoever has none, for a fish', () => {
    const pages = () => IN_THE_WOOD[1].pages!();
    begin({ destination: PLACE, inventory: { fish: 1 } });
    expect(pages().hail().choices[0].does!()).toBe('yours');
    expect([game().falconTamed, game().inventory.fish ?? 0]).toEqual([true, 0]);
    expect(pages().hail().choices).toHaveLength(2);
  });
});
