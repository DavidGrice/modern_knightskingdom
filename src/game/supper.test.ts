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
const TABLE: PlacedBuilding = { ...FIRE, id: 't1', type: 'long_table' }, TAVERN: PlacedBuilding = { ...FIRE, id: 'p1', type: 'tavern', x: 60 };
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

  it('is not had without a fire, a table or a tavern at home', () => {
    stores({ bread: 9 });
    useGameStore.setState({ buildings: [{ ...FIRE, world: 'template-04' }, { ...FIRE, id: 'f2', built: 0.5 }] });
    rollDay();
    expect([game().inventory.bread, notices()]).toEqual([9, []]);
    const wall = (id: string, x: number): PlacedBuilding => ({ ...TABLE, id, type: 'palisade', x, rot: 1 });
    useGameStore.setState({ buildings: [TABLE, wall('w1', TABLE.x - 2.1), wall('w2', TABLE.x + 2.1)] }); // (nobody gets to its benches)
    rollDay();
    expect([game().inventory.bread, supperWords(game())]).toEqual([9, expect.stringMatching(/^Build a Campfire or a Tavern at home/)]);
    for (const [there, left] of [[TABLE, 7], [TAVERN, 5]] as const) {
      useGameStore.setState({ buildings: [there] });
      rollDay();
      expect(game().inventory.bread).toBe(left);
    }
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
  // (nobody lives there, so nothing else makes them content: contentment.test.ts)
  const lord = { perks: [], gifts: NO_GIFTS, villagers: [], buildings: [], chronicle: [] };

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
    // (and it is one more thing that makes them content, besides the fire and the quiet days)
    expect(work({ ...EDDA, ateOn: 8 }) / plain).toBeCloseTo((1 / FED_TRIPS) * (0.98 / 0.97), 5);
  });
});

it('the Roster says how it stands', () => {
  const words = (villagers: Villager[], buildings: PlacedBuilding[], inventory = {}) => supperWords({ villagers, buildings, inventory });
  expect(words([ADA, TILDA], [FIRE])).toBeNull();
  expect(words([WAT], [])).toMatch(/^Build a Campfire or a Tavern at home, or a Long Table with room behind its benches,/);
  expect(words([WAT], [FIRE], { bread: 3 })).toContain('There is nothing for them now, and 1 person comes to eat.');
  expect(words([WAT, EDDA], [FIRE], { bread: 4 })).toContain('There is enough for 1 supper now, and 2 people come to eat.');
  const folk = Array.from({ length: 5 }, (_, i) => ({ ...WAT, id: `v${i}` }));
  expect([[], [FIRE], [TABLE, { ...FIRE, x: 30 }], [TABLE], [TABLE, { ...TABLE, id: 't2', x: 30 }]].map((pieces) => /has supper(.*?)[:.]/.exec(words(folk, pieces)!)![1]))
    .toEqual([' there every evening, from your stores', ' by the fire', ', 4 of them at your table and one by the fire', ' at your table, 4 at a time', ' at your tables']);
  expect(words([...folk, { ...WAT, id: 'v5' }], [TABLE, { ...FIRE, x: 30 }])).toContain(' has supper, 4 of them at your table and the others by the fire. ');
  expect(words([WAT, EDDA], [TABLE, { ...TABLE, id: 't2', x: 30 }])).toContain(' has supper at your table. '); // (they all sit at the first)
  const more = [...folk, ...folk.map((v) => ({ ...v, id: `${v.id}b` })), ...folk.map((v) => ({ ...v, id: `${v.id}c` }))];
  expect([[folk, [TAVERN, FIRE]], [more, [TAVERN]], [more, [TAVERN, TABLE]], [more.slice(0, 12), [TAVERN, TABLE]]].map(([who, pieces]) => /has supper(.*?)\./.exec(words(who as Villager[], pieces as PlacedBuilding[])!)![1])).toEqual([
    ' in your tavern', ' in your tavern: 8 at its tables and 7 on their feet', ' in your tavern: 8 at its tables, 4 at your table outside and 3 on their feet', ' in your tavern: 8 at its tables and 4 at your table outside',
  ]);
});
