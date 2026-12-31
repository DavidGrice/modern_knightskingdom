// The people of the game's own places: who is there when, where they stand and go, and what they have to say.
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TemplateWorld from '@/components/world/TemplateWorld';
import { audio } from '@/lib/audio';
import { answer, goTo, roadGoesOn, talk } from '@/testing/road';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin, game } from '@/testing/session';
import { hollowAt } from '../../brickwork/rock';
import { living } from '../../chess/board';
import { matchFrom } from '../../chess/match';
import { STONES } from '../../crafting/jewels';
import { CHAMBERS, heightOf, STUD } from '../../deeps/plan';
import { worldEnv } from '../../env';
import { doorOf, mazeOf } from '../../gardens/maze';
import { goByFloorOf, groundYIn, isBeneath } from '../../ground';
import { wayfarers } from '../../interaction/wayfarers';
import { inSight } from '../../nav/lineOfSight';
import { getNavGrid } from '../../nav/registry';
import { theDeeps } from '../../ownPlaces';
import { playerState } from '../../playerState';
import { roomFor, topUnder, within } from '../../solidGeometry';
import { solidsIn } from '../../solids';
import { runSessionResetHooks } from '../../store/sessionHooks';
import { footing } from '../../walking';
import { PLAYER_RADIUS } from '../../data/world';
import { useSubtitle } from '../../subtitles';
import { useRoad } from '../folk';
import { isMet } from '../passers';
import type { Folk } from '../types';
import { KEEPERS, spotOf } from '.';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('@/components/world/useRippleTexture', async () => {
  const { Texture } = await import('three');
  return { useRippleTexture: () => new Texture() };
});
vi.mock('@/components/world/LabFlame', () => ({ default: () => null }));
vi.mock('@/components/places/IsleDragon', () => ({ default: () => null }));
vi.mock('@/lib/minifigRig', async (original) => ({
  ...(await original<object>()), assembleRiggedMinifig: async () => (await import('@/testing/figure')).bareRig(),
}));

let mounted: Mounted;
const said: string[] = [];
const names = () => useRoad.getState().folk.map(({ name }) => name).sort();
const called = (name: string) => useRoad.getState().folk.find((f) => f.name === name)!;
const at = (world: string, x: number, z: number) => spotOf(world, { x, z });
/** how the hour and the weather are */
const now = (day: number, night = 0, rain = 0) => Object.assign(worldEnv, { dayCount: day, night, rain, time: 0.4 });

async function come(world: string, x: number, z: number): Promise<void> {
  runSessionResetHooks();
  begin({ destination: world, dayCount: 3, notify: (text: string) => { said.push(text); } });
  now(3);
  goTo(at(world, x, z));
  mounted = await mountScene(createElement(TemplateWorld));
}
const solidAbout = (world: string, x: number, z: number, r: number, feet: number) => !roomFor(within(solidsIn(world), x, z, 1), [], x, z, { r, low: feet + 0.6, high: feet + 1.7 });
/** Whether there is a spot before somebody where the player can stand, and from which they see one another. */
function canBeMet(world: string, folk: Folk): boolean {
  const feet = groundYIn(world, folk.x, folk.z) + (folk.lift ?? 0);
  return Array.from({ length: 16 }, (_, i) => i * Math.PI / 8).some((way) => {
    const spot = { x: folk.x + Math.sin(way) * 2, z: folk.z + Math.cos(way) * 2 };
    if (solidAbout(world, spot.x, spot.z, PLAYER_RADIUS, feet) || Math.max(groundYIn(world, spot.x, spot.z), topUnder(solidsIn(world), spot.x, spot.z, 0.1, feet + 0.3)) < feet - 0.3) return false;
    goTo(spot, folk);
    playerState.y = feet;
    return isMet(world, folk);
  });
}
/** the player is at a stud of the mine, on its floor */
function inTheMine(x: number, z: number, to?: { x: number; z: number }): void {
  const spot = at('jewel-deeps', x, z);
  goTo(spot, to);
  playerState.y = heightOf(hollowAt(theDeeps().rock, x, z)![0]);
  goByFloorOf(spot.x, playerState.y, spot.z);
}

beforeEach(() => {
  said.length = 0;
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
});
afterEach(async () => {
  await mounted.unmount();
  runSessionResetHooks();
  begin();
  vi.restoreAllMocks();
});

describe("in the Queen's Gardens", () => {
  beforeEach(() => come('queens-gardens', 0, 110));

  it('they stand and walk where there is room for them, round after round', () => {
    const grid = getNavGrid('queens-gardens'), solids = solidsIn('queens-gardens');
    for (const { name, at: stops, seat } of KEEPERS['queens-gardens']) {
      const spots = stops.map((stop) => spotOf('queens-gardens', stop));
      if (seat === undefined) {
        for (const { x, z, lift = 0 } of spots) {
          const ground = groundYIn('queens-gardens', x, z), top = topUnder(solids, x, z, 0.1, Infinity);
          expect(solidAbout('queens-gardens', x, z, 0.25, ground + lift), `${name} ${x} ${z}`).toBe(false);
          // (they stand on top of whatever there is, and not in it)
          expect(Math.max(ground, top), name).toBeLessThan(ground + lift + 0.3);
          expect(Math.max(ground, top), name).toBeGreaterThan(ground + lift - 0.3);
        }
      }
      if (spots.length > 1) spots.forEach((spot, i) => {
        const next = spots[(i + 1) % spots.length];
        grid.recentre((spot.x + next.x) / 2, (spot.z + next.z) / 2); // (a window of it is too small for a round)
        expect(grid.reachable(spot.x, spot.z, next.x, next.z), `${name}, stop ${i}`).toBe(true);
      });
    }
    grid.recentre(playerState.x, playerState.z);
    roadGoesOn(0.5);
    const amabel = called('Lady Amabel'), turns = new Set<number>();
    for (let i = 0; i < 300; i++) {
      roadGoesOn(1);
      const [x, z] = [amabel.x - at('queens-gardens', 0, 62).x, amabel.z - at('queens-gardens', 0, 62).z];
      expect(Math.hypot(x, z)).toBeGreaterThan(17 * STUD);
      expect(Math.hypot(x, z)).toBeLessThan(26 * STUD);
      turns.add(Math.round(Math.atan2(x, z) / (Math.PI / 4)));
    }
    expect(turns.size).toBeGreaterThan(7);
  });

  it('one can stand before every one of them, and they see one another: she on the terrace is up there', () => {
    roadGoesOn(0.5);
    const { folk } = useRoad.getState();
    expect(folk).toHaveLength(KEEPERS['queens-gardens'].length);
    for (const one of folk) expect(canBeMet('queens-gardens', one), one.name).toBe(true);
    const elinor = called('Elinor');
    expect(elinor.lift).toBeGreaterThan(5);
    footing('queens-gardens', elinor, 1);
    expect(elinor.lift).toBeGreaterThan(5);
    // up there she can be talked to, and not through the wall from below
    const heights = wayfarers('queens-gardens').filter(({ t }) => t.id === elinor.id).map(({ y }) => y);
    expect(heights).toEqual([expect.closeTo(groundYIn('queens-gardens', elinor.x, elinor.z) + elinor.lift! + 1.3)]);
  });

  it('they are all there by day, and leave by night when nobody sees it, but for the warden', () => {
    roadGoesOn(0.5);
    expect(names()).toEqual(KEEPERS['queens-gardens'].map(({ name }) => name).sort());
    now(3, 0.9);
    const amabel = called('Lady Amabel');
    goTo({ x: amabel.x, z: amabel.z + 8 }, amabel);
    roadGoesOn(0.5);
    expect(names()).toContain('Lady Amabel'); // (one looks at her)
    goTo(at('queens-gardens', 0, 220), at('queens-gardens', 0, 240));
    roadGoesOn(1);
    expect(names()).toEqual(['Sir Godfrey']);
    now(4);
    roadGoesOn(1);
    expect(names()).toHaveLength(KEEPERS['queens-gardens'].length);
    // and nobody of them comes along when the player goes home
    begin({ destination: null });
    goTo({ x: 0, z: 0 });
    roadGoesOn(0.5);
    expect(names()).toEqual([]);
  });

  it('the head gardener tells what the maze is about, and on which side of his room the King has his door today', () => {
    roadGoesOn(0.5);
    const linnet = called('Dame Linnet');
    linnet.offers!.take();
    expect(talk()).toMatchObject({ where: "The Queen's Gardens", who: { name: 'Dame Linnet' } });
    expect(talk()!.words).toContain('King Leo stands in the middle');
    answer('How does one');
    expect(talk()!.words).toContain('left hand');
    answer('Have you any advice');
    expect(talk()!.words).toContain(`on the ${['north', 'east', 'south', 'west'][doorOf(mazeOf(3))]} side`);
    answer('Good day');
    expect(talk()).toBeNull();
  });

  it('she calls whoever comes by to look for the King, but nobody who has found him: those she calls for their purse', () => {
    const comesBy = () => {
      runSessionResetHooks();
      goTo(at('queens-gardens', 0, 110));
      roadGoesOn(0.5);
      const linnet = called('Dame Linnet');
      canBeMet('queens-gardens', linnet);
      useSubtitle.setState({ line: null });
      roadGoesOn(0.3);
      return useSubtitle.getState().line?.text ?? null;
    };
    expect(comesBy()).toBe('Come and find the King!');
    game().findKing(3);
    expect(comesBy()).toContain('I have something for you.');
    game().takeThanks();
    expect(comesBy()).toBeNull();
  });

  it('...and hands out what the Queen has left for whoever finds him, once, also to who only turns away', () => {
    roadGoesOn(0.5);
    const { offers } = called('Dame Linnet'), gold = () => game().inventory.gold ?? 0, before = gold();
    game().findKing(3);
    offers!.take();
    expect(talk()!.words).toMatch(/^You found the King!/);
    talk()!.leave();
    expect(gold()).toBe(before + 40);
    offers!.take();
    expect(talk()!.words).toContain('the hedges have made way');
    talk()!.leave();
    expect(gold()).toBe(before + 40);
  });

  it('Old Wystan says how the game stands that is being played there, by who has lost what', () => {
    roadGoesOn(0.5);
    const board = living.board!, ask = (moves: string, over: typeof board.over = null) => {
      Object.assign(board, { match: matchFrom(moves), over });
      called('Old Wystan').offers!.take();
      answer('Who is winning');
      const { words } = talk()!;
      talk()!.leave();
      return words;
    };
    expect(ask('')).toContain('Nobody yet');
    expect(ask('e2e4 d7d5 e4d5 d8d5')).toBe('Nobody. White has lost one and black one. Both of me are quite pleased with it.');
    expect(ask('e2e4 d7d5 e4d5 d8d5 b1c3 a7a6 c3d5')).toMatch(/^White, and by a good deal\. White has lost one and black two\./);
    expect(ask('e2e4 e7e5 d1h5 g7g6 a2a3 g6h5')).toMatch(/^Black, and by a good deal\. White has lost one and black nobody\./);
    expect(ask('f2f3 e7e5 g2g4 d8h4', { winner: 'black' })).toBe('That one is over. Black has won, and I had it coming.');
    expect(ask('e2e4', { winner: null })).toContain('nobody has won it');
    called('Old Wystan').offers!.take();
    answer('Tell me about');
    answer('Does nobody');
    expect(talk()!.words).toContain('bows');
    answer('Do they stand');
    expect(talk()!.words).toContain('By night they sit down');
    answer('Good day');
    expect(talk()).toBeNull();
  });

  it('Old Wystan plays against the player: as well as they ask for, on the side they choose, and they can give up', () => {
    roadGoesOn(0.5);
    const board = living.board!, wystan = () => called('Old Wystan').offers!.take();
    wystan();
    answer('I would like to play');
    expect(talk()!.words).toContain('a purse');
    answer('Like a squire');
    answer('Black');
    expect(talk()!.words).toContain('They go to their places');
    expect([board.yours, board.isBeginning, game().places.chess]).toEqual([{ side: 'black', against: 'squire' }, true, { side: 'black', against: 'squire', moves: '' }]);
    answer('Good day');
    // (nothing has been played yet that one could give up)
    wystan();
    expect([talk()!.words, talk()!.choices.map(({ words }) => words)]).toEqual([expect.stringContaining('on their way'), ['How do I send them?', 'Who is winning?', 'Good day to you.']]);
    talk()!.leave();
    // (who plays white is one, and who plays black the other)
    const says = (moves: string, over: typeof board.over = null) => {
      Object.assign(board, { match: matchFrom(moves), over, isBeginning: false });
      wystan();
      answer('Who is winning');
      const { words } = talk()!;
      talk()!.leave();
      return words;
    };
    expect(says('')).toContain('only just begun');
    expect(says('e2e4 e7e5 d1h5 g7g6 a2a3 g6h5')).toMatch(/^You are, and by a good deal\. You have lost nobody and I have lost one\./);
    expect(says('e2e4 d7d5 e4d5 d8d5 b1c3 a7a6 c3d5')).toMatch(/^I am, and by a good deal\. You have lost two and I have lost one\./);
    expect(says('f2f3 e7e5 g2g4 d8h4')).toMatch(/^You have\./);
    expect(says('e2e4', { winner: 'white', yours: { side: 'black', against: 'squire' } })).toMatch(/^I have\./);
    // he stays in the rain as long as that game is on, and goes home when it is over
    Object.assign(board, { match: matchFrom('e2e4'), over: null });
    now(3, 0, 1);
    goTo(at('queens-gardens', 0, 60));
    roadGoesOn(3);
    expect(names()).toContain('Old Wystan');
    expect(board.isYourMove).toBe(true);
    wystan();
    expect(talk()!.words).toContain('It is your move');
    answer('I give up');
    answer('No, I play on');
    expect(board.isYourMove).toBe(true);
    wystan();
    answer('I give up');
    answer('Yes');
    expect(board.isYourMove).toBe(false);
    wystan();
    expect(talk()!.words).toContain('What a game!');
  });

  it('everybody else has something to say, and another thing first on the next day', () => {
    roadGoesOn(0.5);
    for (const { name, says } of KEEPERS['queens-gardens']) {
      if (!says) continue;
      const { offers } = called(name), first = [0, 1].map((later) => {
        now(3 + later);
        offers!.take();
        const { words } = talk()!;
        for (let i = 0; i < says.length; i++) { talk()!.choices[0].act(); const more = talk()?.choices.find((c) => /else/.test(c.words)); if (more) more.act(); }
        talk()?.leave();
        return words;
      });
      expect(new Set(first).size, name).toBe(Math.min(2, says.length));
      expect(talk()).toBeNull();
    }
  });
});

describe('in the Jewel Deeps', () => {
  beforeEach(() => come('jewel-deeps', 6, 66));

  it('there is one in the quarry, and the miners are there for whoever is under the hill, and for nobody else', () => {
    roadGoesOn(0.5);
    expect(names()).toEqual(['Gerda']);
    inTheMine(-24, -30);
    expect(isBeneath()).toBe(true);
    getNavGrid('jewel-deeps').rebuild();
    roadGoesOn(0.5);
    expect(names()).toEqual(KEEPERS['jewel-deeps'].map(({ name }) => name).sort());
    // up on the hill, right over them, there is nobody
    const hill = at('jewel-deeps', -64, -33);
    goTo(hill);
    goByFloorOf(hill.x, 40, hill.z);
    expect(isBeneath()).toBe(false);
    roadGoesOn(0.5);
    expect(names()).toEqual(['Gerda']);
  });

  it('one can stand before every one of them, and they see one another', () => {
    roadGoesOn(0.5);
    const gerda = called('Gerda');
    expect(canBeMet('jewel-deeps', gerda)).toBe(true);
    roadGoesOn(0.5);
    expect(gerda.gesture?.clip).toMatch(/greet/);
    inTheMine(-24, -30);
    getNavGrid('jewel-deeps').rebuild();
    roadGoesOn(0.5);
    const { folk } = useRoad.getState();
    expect(folk).toHaveLength(KEEPERS['jewel-deeps'].length);
    for (const one of folk) {
      expect(canBeMet('jewel-deeps', one), one.name).toBe(true);
      if (one.seat === undefined) expect(solidAbout('jewel-deeps', one.x, one.z, 0.25, groundYIn('jewel-deeps', one.x, one.z)), one.name).toBe(false);
    }
  });

  it('nobody is seen to come or go from the mouth of the mine, where they do', () => {
    inTheMine(26, -42);
    const grid = getNavGrid('jewel-deeps');
    grid.recentre(playerState.x, playerState.z);
    grid.rebuild();
    roadGoesOn(0.5);
    const { folk } = useRoad.getState();
    for (let i = 0; i < 120; i++) {
      roadGoesOn(1);
      for (const x of [-28, -24, -20]) {
        for (const z of [-12, -2]) {
          const { x: px, z: pz } = at('jewel-deeps', x, z), eye = { x: px, y: groundYIn('jewel-deeps', px, pz), z: pz };
          for (const one of folk.filter(({ name }) => name !== 'Gerda' && (name === 'Old Barnaby' || !i))) {
            expect(inSight(eye, { x: one.x, y: groundYIn('jewel-deeps', one.x, one.z), z: one.z }, 'jewel-deeps'), `${one.name} from ${x} ${z}`).toBe(false);
          }
        }
      }
    }
  });

  it('who sits on a bench turns only so far to whoever talks to them', () => {
    inTheMine(26, -42);
    getNavGrid('jewel-deeps').rebuild();
    roadGoesOn(0.5);
    const pim = called('Pim');
    goTo({ x: pim.x, z: pim.z - 1.6 }, pim); // (behind his back)
    pim.offers!.take();
    roadGoesOn(3);
    expect(Math.cos(pim.yaw - pim.post)).toBeGreaterThan(0.55);
    talk()!.leave();
    roadGoesOn(3);
    expect(pim.yaw).toBeCloseTo(pim.post, 1);
  });

  it('the miners stand on the floor of their chamber with the rock before them, and strike it', () => {
    const { rock } = theDeeps(), miners = KEEPERS['jewel-deeps'].filter(({ tool }) => tool);
    expect(miners).toHaveLength(STONES.length);
    for (const { name, at: [{ x, z, yaw = 0 }] } of miners) {
      const space = (far: number) => hollowAt(rock, Math.floor(x - Math.sin(yaw) * far), Math.floor(z - Math.cos(yaw) * far)), floor = space(0)![0];
      expect(Object.values(CHAMBERS).some((room) => room.floor === floor && Math.hypot((x - room.x) / room.rx, (z - room.z) / room.rz) < 1.1), name).toBe(true);
      const { x: wx, z: wz } = at('jewel-deeps', x, z);
      expect(roomFor(within(solidsIn('jewel-deeps'), wx, wz, 1), [], wx, wz, { r: 0.3, low: heightOf(floor) + 0.3, high: heightOf(floor) + 1.7 }), name).toBe(true);
      const reach = [1, 1.5, 2, 2.5, 3, 3.5].find((far) => { const there = space(far); return !there || there[0] > floor + 2 || there[1] < floor + 4; });
      expect(reach, name).toBeGreaterThan(1.4);
    }
    inTheMine(CHAMBERS.ruby.x + 10, CHAMBERS.ruby.z);
    getNavGrid('jewel-deeps').rebuild();
    roadGoesOn(12);
    const colby = called('Colby'), strikes = vi.mocked(audio.playAt).mock.calls.filter(([, x, z]) => Math.hypot(x - colby.x, z - colby.z) < 0.01).length;
    expect(strikes).toBeGreaterThan(1);
    expect(colby.gesture?.clip ?? 'anim_g_swordswish').toBe('anim_g_swordswish');
    // talked to, he looks at the player, and at the rock again when it is over
    goTo({ x: colby.x, z: colby.z - 2 }, colby);
    colby.offers!.take();
    roadGoesOn(3);
    expect(Math.cos(colby.yaw)).toBeGreaterThan(0.7);
    talk()!.leave();
    roadGoesOn(3);
    expect(Math.cos(colby.yaw)).toBeLessThan(-0.95);
  });

  it('he who sees to the torches goes from one to the next, through the rock nowhere', () => {
    inTheMine(26, -42);
    const grid = getNavGrid('jewel-deeps'), { rock } = theDeeps(), seen = new Set<string>();
    grid.recentre(playerState.x, playerState.z);
    grid.rebuild();
    roadGoesOn(0.5);
    const barnaby = called('Old Barnaby'), { x: ox, z: oz } = at('jewel-deeps', 0, 0), stops = KEEPERS['jewel-deeps'].find(({ name }) => name === 'Old Barnaby')!.at;
    for (let i = 0; i < 400; i++) {
      roadGoesOn(0.5);
      const [x, z] = [(barnaby.x - ox) / STUD, (barnaby.z - oz) / STUD];
      expect(hollowAt(rock, Math.floor(x), Math.floor(z)), `${x} ${z}`).not.toBeNull();
      stops.forEach((stop, n) => { if (Math.hypot(stop.x - x, stop.z - z) < 3.2) seen.add(`${n}`); });
    }
    expect(seen.size).toBe(stops.length);
  });

  it('Gerda says where something glints today, and that it takes a pickaxe', async () => {
    roadGoesOn(0.5);
    const { offers } = called('Gerda'), dig = () => { offers!.take(); answer('May I dig'); const { words } = talk()!; talk()!.leave(); return words; };
    expect(dig()).toContain('Bring a pickaxe, and it is yours. Today somebody saw a glint by the rubies, the sapphires, the emeralds and the diamonds.');
    await mounted.change(() => game().addItems({ pickaxe: 1 }, 'grant'));
    await mounted.change(() => game().digJewel('emerald'));
    expect(dig()).toContain('You have a pickaxe, so it is yours. Today somebody saw a glint by the rubies, the sapphires and the diamonds.');
    await mounted.change(() => { for (const stone of STONES) game().digJewel(stone); });
    expect(dig()).toContain('Nothing glints down there today. Look in again in three days.');
    await mounted.change(() => game().setDayCount(4));
    expect(dig()).toContain('Look in again in two days.');
    await mounted.change(() => game().setDayCount(5));
    expect(dig()).toContain('Look in again tomorrow.');
    await mounted.change(() => game().setDayCount(6));
    expect(dig()).toContain('Today somebody saw a glint by the rubies');
  });
});
