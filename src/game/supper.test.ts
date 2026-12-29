// Supper from the player's stores: who has it, what of, and what it does for them.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { tripSeconds } from './data/trips';
import { rollDay, wakeAtDawn } from './dayRollover';
import { worldEnv } from './env';
import { NO_GIFTS } from './mosaic/gifts';
import { useGameStore } from './store/gameStore';
import { FED_TRIPS, isFed, mealsIn, nextMeal, supperWords } from './supper';
import type { PlacedBuilding, Villager } from './types';
import { arriveByRoad, registerVillagerMob, resetVillagerMobs, villagerMobs } from './villagerMobs';

const WAT: Villager = { id: 'v1', name: 'Wat', job: 'miner' }, EDDA: Villager = { id: 'v2', name: 'Edda', job: 'builder' };
const ADA: Villager = { id: 'g1', name: 'Ada', job: 'defender' }, TILDA: Villager = { id: 's1', name: 'Tilda', job: 'miner', world: 'template-04' };
const FIRE: PlacedBuilding = { id: 'f1', type: 'campfire', x: 5, z: 5, rot: 0, built: 1 };
const stores = (inventory: ReturnType<typeof game>['inventory']) => useGameStore.setState({ inventory });
const ate = () => game().villagers.map((v) => v.ateOn);
const notices = () => game().notifications.map((n) => n.text).filter((words) => /supper/.test(words));

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [FIRE], villagers: [WAT, EDDA, ADA, TILDA], notifications: [] });
  Object.assign(worldEnv, { time: 0.9, dayCount: 9 });
  return () => { vi.restoreAllMocks(); resetVillagerMobs(); Object.assign(worldEnv, { time: 0.5, dayCount: 0 }); };
});

describe('what there is to eat', () => {
  it('is bread, then cooked fish, then pottage, and the last three of each stay the player\'s', () => {
    expect([nextMeal({}), nextMeal({ bread: 3, cooked_fish: 3, fish_stew: 9, wheat: 9 })]).toEqual([null, null]);
    expect([nextMeal({ bread: 4, cooked_fish: 9 }), nextMeal({ bread: 3, cooked_fish: 4, pottage: 9 }), nextMeal({ pottage: 4 })]).toEqual(['bread', 'cooked_fish', 'pottage']);
    expect(mealsIn({ bread: 5, cooked_fish: 2, pottage: 4 })).toBe(3);
  });
});

describe('a supper', () => {
  it('comes from the stores, once a day for each of them, and not for a guard or a settler', () => {
    stores({ bread: 9 });
    for (const { id } of [WAT, WAT, ADA, TILDA]) game().eatSupper(id);
    expect([ate(), game().inventory.bread]).toEqual([[9, undefined, undefined, undefined], 8]);
    expect(notices()).toEqual([expect.stringContaining('Whoever has eaten works a tenth faster')]);
    game().eatSupper('v2');
    expect(notices()).toHaveLength(1); // (told once)
  });

  it('is nothing for somebody who is still on the road', () => {
    stores({ bread: 9 });
    arriveByRoad('v1', 0, 80);
    game().eatSupper('v1');
    expect(ate()[0]).toBeUndefined();
    villagerMobs.v1.arriving = false;
    game().eatSupper('v1');
    expect(ate()[0]).toBe(9);
  });

  it('is had by the end of the day whether the player was there or not, and in the night they sleep away', () => {
    stores({ bread: 9 });
    game().eatSupper('v1');
    rollDay();
    expect([ate(), game().inventory.bread]).toEqual([[9, 9, undefined, undefined], 7]);
    worldEnv.time = 0.9;
    wakeAtDawn();
    expect([ate(), game().inventory.bread]).toEqual([[10, 10, undefined, undefined], 5]);
  });

  it('is not had without a fire at home', () => {
    stores({ bread: 9 });
    useGameStore.setState({ buildings: [{ ...FIRE, world: 'template-04' }, { ...FIRE, id: 'f2', built: 0.5 }] });
    rollDay();
    expect([game().inventory.bread, notices()]).toEqual([9, []]);
  });

  it('goes to as many as there is food for; the first evening without any is told, and only the first', () => {
    stores({ bread: 4, cooked_fish: 3 });
    rollDay();
    expect([ate().slice(0, 2), game().inventory.bread]).toEqual([[9, undefined], 3]);
    useGameStore.setState({ notifications: [] });
    rollDay();
    expect(notices()).toEqual([expect.stringContaining('There was no supper for your people')]);
    rollDay();
    expect(notices()).toHaveLength(1);
  });
});

describe('whoever has eaten', () => {
  const lord = { perks: [], gifts: NO_GIFTS };

  it('makes their trips in nine tenths of the time until the next day is over; whoever has not, as ever', () => {
    const fed = { ...WAT, ateOn: 9 }, whole = tripSeconds(WAT, lord);
    expect([9, 10, 11].map((day) => { worldEnv.dayCount = day; return tripSeconds(fed, lord) / whole; })).toEqual([FED_TRIPS, FED_TRIPS, 1]);
    worldEnv.dayCount = 2; // (a journey begun anew counts its days from the start)
    expect(isFed(fed)).toBe(false);
  });

  it('builds as much faster', () => {
    const work = (who: Villager) => {
      useGameStore.setState({ villagers: [who], buildings: [FIRE, { ...FIRE, id: 'w1', type: 'stonewall', built: 0 }] });
      worldEnv.time = 0.5;
      registerVillagerMob(who.id, FIRE.x + 1, FIRE.z);
      game().tickVillagers(1);
      return game().buildings[1].built!;
    };
    const plain = work(EDDA);
    expect(plain).toBeGreaterThan(0);
    expect(work({ ...EDDA, ateOn: 8 }) / plain).toBeCloseTo(1 / FED_TRIPS, 5);
  });
});

it('the Roster says how it stands', () => {
  const words = (villagers: Villager[], buildings: PlacedBuilding[], inventory = {}) => supperWords({ villagers, buildings, inventory });
  expect(words([ADA, TILDA], [FIRE])).toBeNull();
  expect(words([WAT], [])).toMatch(/^Build a Campfire at home/);
  expect(words([WAT], [FIRE], { bread: 3 })).toContain('There is nothing for them now, and 1 person comes to eat.');
  expect(words([WAT, EDDA], [FIRE], { bread: 4 })).toContain('There is enough for 1 supper now, and 2 people come to eat.');
});
