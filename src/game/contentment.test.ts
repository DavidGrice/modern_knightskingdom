// What makes the player's people content, and what it does for their work.
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { contentmentOf, contentTimes, courageOf } from './contentment';
import { HAPPENINGS } from './data/happenings';
import { tripSeconds } from './data/trips';
import { raidActive } from './directors/state';
import { worldEnv } from './env';
import { nameOfWorld } from './encounters/ways';
import { useGameStore } from './store/gameStore';
import type { Happening, PlacedBuilding, Villager } from './types';

const WAT: Villager = { id: 'v1', name: 'Wat', job: 'miner' }, EDDA: Villager = { id: 'v2', name: 'Edda', job: 'builder' };
const SETTLEMENT = 'template-04', TILDA: Villager = { id: 's1', name: 'Tilda', job: 'miner', world: SETTLEMENT };
const ADA: Villager = { id: 'g1', name: 'Ada', job: 'defender' };
const piece = (type: string, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id: type, type, x: type === 'long_table' ? 40 : 30, z: 30, rot: 0, built: 1, ...more });
const live = (what: { buildings?: PlacedBuilding[]; villagers?: Villager[]; chronicle?: Happening[] }) => useGameStore.setState(what);
const HUT = 'a hut of their own', SUPPER = 'supper', SEAT = 'a seat at a long table', FIRE = 'a fire in the evening', QUIET = 'quiet days', FEAST = 'a feast';
const has = (who: Villager) => contentmentOf(who, game())?.has;

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [], villagers: [WAT, EDDA, TILDA, ADA], chronicle: [] });
  Object.assign(worldEnv, { time: 0.5, dayCount: 9 });
  return () => { vi.restoreAllMocks(); Object.assign(worldEnv, { time: 0.5, dayCount: 0 }); };
});

describe('somebody is content', () => {
  it('with what they have, and would like the rest', () => {
    expect(contentmentOf(WAT, game())).toMatchObject({ has: [QUIET], lacks: [HUT, SUPPER, SEAT, FIRE, FEAST] });
    live({ buildings: [piece('hut', { owner: 'v1' }), piece('long_table'), piece('campfire')], villagers: [{ ...WAT, ateOn: 8 }, EDDA, ADA] });
    expect(contentmentOf(WAT, game())).toMatchObject({ has: [HUT, SUPPER, SEAT, FIRE, QUIET], lacks: [FEAST] });
    expect(contentmentOf(EDDA, game())).toMatchObject({ has: [SEAT, FIRE, QUIET], lacks: [HUT, SUPPER, FEAST] });
    expect(contentmentOf({ id: 'nobody' }, game())).toBeNull();
  });

  it('with a hut only if it is theirs, and with nothing that is not built or stands elsewhere', () => {
    live({ buildings: [piece('hut'), piece('bed', { owner: 'v1' }), piece('campfire', { built: 0.5 }), piece('long_table', { world: SETTLEMENT })] });
    expect(has(WAT)).toEqual([QUIET]);
  });

  it('with a seat, as many as there are: those who came first, and no guard among them', () => {
    const folk = Array.from({ length: 5 }, (_, i): Villager => ({ ...WAT, id: `f${i}` }));
    live({ villagers: [ADA, TILDA, ...folk], buildings: [piece('long_table')] });
    const seated = () => folk.map((v) => has(v)!.includes(SEAT));
    expect(seated()).toEqual([true, true, true, true, false]);
    live({ buildings: [piece('long_table'), piece('long_table', { id: 't2', x: 50 })] });
    expect(seated()).toEqual([true, true, true, true, true]);
    live({ buildings: [piece('long_table'), piece('palisade', { x: 38, rot: 1 })] }); // (nobody gets to the bench on that side)
    expect(seated()).toEqual([true, true, false, false, false]);
  });

  it('with a tavern: it has a fire of its own, and seats for eight more', () => {
    const folk = Array.from({ length: 13 }, (_, i): Villager => ({ ...WAT, id: `f${i}` }));
    live({ villagers: [ADA, TILDA, ...folk], buildings: [piece('tavern')] });
    const seated = () => folk.filter((v) => has(v)!.includes(SEAT)).length;
    expect([has(folk[0]), has(folk[12]), has(TILDA), seated()]).toEqual([[SEAT, FIRE, QUIET], [FIRE, QUIET], [QUIET], 8]);
    live({ buildings: [piece('tavern'), piece('long_table', { x: 60 })] });
    expect(seated()).toBe(12);
    live({ buildings: [piece('tavern', { built: 0.5 })] });
    expect(has(folk[0])).toEqual([QUIET]);
  });

  it('with quiet days: none on the day of an attack on the place where they live or on the next, and none for three days after a loss', () => {
    /** for how many days after it the days are not quiet for Wat at home, and for Tilda in the settlement */
    const shakes = (kind: Happening['kind'], name?: string) => {
      live({ chronicle: [{ kind, day: 8, name }] });
      return [WAT, TILDA].map((v) => [8, 9, 10, 11, 12].findIndex((day) => { worldEnv.dayCount = day; return has(v)!.includes(QUIET); }) - 1);
    };
    expect([shakes('captainTaken'), shakes('settlementLost', nameOfWorld('template-01'))]).toEqual([[-1, -1], [-1, -1]]);
    expect([shakes('raidWon'), shakes('dragonRouted'), shakes('cedricLeft')]).toEqual([[1, -1], [1, -1], [1, -1]]);
    expect([shakes('raidLost'), shakes('fell')]).toEqual([[3, -1], [3, -1]]);
    expect([shakes('settlementWon', nameOfWorld(SETTLEMENT)), shakes('settlementLost', nameOfWorld(SETTLEMENT))]).toEqual([[-1, 1], [-1, 3]]);
    expect(shakes('of a newer game' as never)).toEqual([-1, -1]);
    // (at home or in Tilda's settlement, wherever such a thing happens)
    const upset = (Object.keys(HAPPENINGS) as Happening['kind'][]).flatMap((kind) => { const days = Math.max(...shakes(kind, nameOfWorld(SETTLEMENT))); return days < 0 ? [] : [[kind, days]]; });
    expect(Object.fromEntries(upset)).toEqual({
      raidWon: 1, raidLost: 3, settlementWon: 1, settlementLost: 3, fell: 3, dragonRouted: 1, dragonLeft: 1, blackDragonRouted: 1, blackDragonLeft: 1,
      cedricRouted: 1, cedricLeft: 1, brokeOut: 1, settlementFallen: 3, settlementRetaken: 1,
    });
  });

  it('and with none while an attack on the homestead is under way, which the Chronicle has only when it is over', () => {
    onTestFinished(() => { raidActive.current = false; });
    raidActive.current = true;
    expect([WAT, TILDA].map((v) => has(v)!.includes(QUIET))).toEqual([false, true]);
    raidActive.current = false;
    expect(has(WAT)).toContain(QUIET);
  });

  it('with the last feast, on its day and the next two', () => {
    live({ chronicle: [{ kind: 'feast', day: 7 }] });
    const merry = (day: number) => { worldEnv.dayCount = day; return [has(WAT), contentTimes(WAT, game())]; };
    expect([7, 9, 10].map(merry)).toEqual([[[QUIET, 'the last feast'], 0.94], [[QUIET, 'the last feast'], 0.94], [[QUIET], 0.99]]);
    worldEnv.dayCount = 7;
    expect([has(TILDA), has(ADA)]).toEqual([[QUIET], ['the last feast']]); // (it was not Tilda's)
  });

  it('in a settlement without the player\'s supper and tables, which are not theirs', () => {
    live({ buildings: [piece('campfire', { world: SETTLEMENT }), piece('hut', { world: SETTLEMENT, owner: 's1' }), piece('long_table')] });
    expect(contentmentOf(TILDA, game())).toMatchObject({ has: [HUT, FIRE, QUIET], lacks: [] });
  });
});

it('each of these things makes them a hundredth faster, a twentieth in all, and to lack them all makes nobody slower', () => {
  live({ chronicle: [{ kind: 'raidLost', day: 9 }] });
  const none = tripSeconds(WAT, game());
  expect(contentTimes(WAT, game())).toBe(1);
  live({ buildings: [piece('campfire')] });
  expect(tripSeconds(WAT, game()) / none).toBeCloseTo(0.99, 6);
  live({ buildings: [piece('campfire'), piece('long_table'), piece('hut', { owner: 'v1' })], villagers: [{ ...WAT, ateOn: 9 }], chronicle: [] });
  expect(contentTimes(WAT, game())).toBeCloseTo(0.95, 6);
  expect(contentTimes(ADA, game())).toBe(1);
});

describe('a guard', () => {
  const BED = 'a bed of their own', WARM = 'a fire to warm their hands at', HEALER = 'an infirmary';
  it('asks for other things than the others, and strikes harder for each that is there', () => {
    expect(contentmentOf(ADA, game())).toMatchObject({ has: [], lacks: [BED, 'a fire at night', HEALER, FEAST] });
    expect(courageOf(ADA, game())).toBe(1);
    live({ buildings: [piece('bed', { owner: 'g1' }), piece('campfire'), piece('infirmary', { x: 60 })], chronicle: [{ kind: 'feast', day: 8 }] });
    expect(contentmentOf(ADA, game())).toMatchObject({ has: [BED, WARM, HEALER, 'the last feast'], lacks: [] });
    expect(courageOf(ADA, game())).toBeCloseTo(1.11, 6);
    // (one that is not finished helps nobody; a hut is not for guards)
    live({ buildings: [piece('hut', { owner: 'g1' }), piece('infirmary', { built: 0.9 })], chronicle: [{ kind: 'raidLost', day: 9 }] });
    expect(contentmentOf(ADA, game())!.has).toEqual([]);
    expect(courageOf(ADA, game())).toBe(1);
  });
});
