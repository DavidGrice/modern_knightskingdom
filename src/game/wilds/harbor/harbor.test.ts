// The Lantern Harbor: one can walk all over its quay, its pier and its ships, and the captain's trade makes nobody rich for nothing.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { walkFrom } from '@/testing/bricks';
import { begin, game } from '@/testing/session';
import { combatState } from '../../combat/state';
import { SELL_PRICES } from '../../data/trade';
import { BED, IN_THE_HARBOR, SUPPER } from '../../encounters/keepers/harbor';
import { worldEnv } from '../../env';
import { bricksSolidIn } from '../../ownPlaces';
import { WATER } from '../../realm/country';
import { LOTS } from '../../realm/plan';
import { deedsHere, doDeed } from '../deeds';
import { PLATE, STUD } from '../helpers';
import { wildY } from '../land';
import { ARRIVAL, deckOf, HOUSES, LANTERNS, LIGHTHOUSE, PIER, SHIPS, TOWN } from './plan';
import { cargo, SHOWS, TAKES, WARES, waresLeft } from './trade';

const PLACE = 'lantern-harbor', LOT = LOTS[PLACE], said: string[] = [];
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  said.length = 0;
  begin({ destination: PLACE, dayCount: 3, notify: (text: string) => { said.push(text); } });
  worldEnv.dayCount = 3;
});

describe('the Lantern Harbor', () => {
  it('lets one walk along the quay and out on the pier to its end, aboard both ships, and into every house', () => {
    const solids = bricksSolidIn(PLACE, 1, game().places).map((it) => ({ ...it, x: it.x - LOT.x, z: it.z - LOT.z }));
    // (nobody walks on the water, or on what lies under it)
    const ground = (x: number, z: number) => { const y = wildY(PLACE, (x + 0.5) * STUD, (z + 0.5) * STUD); return y > WATER ? y : null; };
    const to = walkFrom(solids, { x: -120, z: -90, w: 370, d: 280 }, { x: Math.round(ARRIVAL.x / STUD), z: Math.round(ARRIVAL.z / STUD) }, ground), top = (TOWN.up + 1) * PLATE;
    expect(to(PIER.x + PIER.w - 3, PIER.z + 5)).toBeCloseTo(top, 2);
    expect(to(98, 100)).toBeCloseTo(top, 2);
    expect(to(98, -60)).toBeCloseTo(top, 2);
    expect(to(SHIPS.trader.x + 12, SHIPS.trader.z)).toBeCloseTo(deckOf('trader'), 2);
    expect(to(SHIPS.ferry.x - 8, SHIPS.ferry.z)).toBeCloseTo(deckOf('ferry'), 2);
    for (const { x, z } of HOUSES) expect(to(x, z), `the house at ${x} ${z}`).toBeCloseTo(top, 2);
    expect(to(LIGHTHOUSE.x, LIGHTHOUSE.z)).toBeDefined();
  });

  it('has deep water under its ships, and its lanterns on the land and the pier', () => {
    for (const { x, z, up } of Object.values(SHIPS)) for (const dx of [-20, 0, 20]) expect(wildY(PLACE, (x + dx) * STUD, z * STUD)).toBeLessThan(up * PLATE);
    expect(new Set(LANTERNS.map(({ x, z }) => `${x} ${z}`)).size).toBe(LANTERNS.length);
  });

  it('has three nets with fish in them, full again the next morning', () => {
    expect(deedsHere(game())).toHaveLength(3);
    doDeed('net 1', game());
    expect(game().inventory.fish).toBeGreaterThan(1);
    expect([deedsHere(game()).length, deedsHere({ ...game(), dayCount: 4 }).length]).toEqual([2, 3]);
  });
});

describe('Captain Yrsa', () => {
  const pages = () => IN_THE_HARBOR[0].pages!();

  it('sells nothing that brings more than it costs, however well one haggles, and wants nothing that she has', () => {
    for (const { item, qty, price } of WARES) expect(price, item).toBeGreaterThan((SELL_PRICES[item] ?? 0) * qty * 1.15);
    for (let day = 0; day < 60; day++) {
      const { wares, wants, pays } = cargo(day);
      expect(new Set(wares.map(({ item }) => item)).size).toBe(SHOWS);
      expect(wares.map(({ item }) => item)).not.toContain(wants);
      expect(pays).toBeGreaterThan(SELL_PRICES[wants]!);
    }
  });

  it('sells each ware once in a day', () => {
    const [first] = cargo(3).wares;
    begin({ destination: PLACE, inventory: { gold: first.price } });
    worldEnv.dayCount = 3;
    expect(pages().wares().choices[0].does!()).toBe('wares');
    expect([game().inventory.gold, game().inventory[first.item]]).toEqual([0, first.qty]);
    expect([waresLeft(game().places, 3).length, waresLeft(game().places, 4).length]).toEqual([SHOWS - 1, SHOWS]);
    expect(pages().wares().choices[0].does!()).toBe('poor');
  });

  it('takes so much of what she wants, once in a day', () => {
    const { wants, pays } = cargo(3);
    begin({ destination: PLACE, inventory: { [wants]: TAKES + 7 } });
    worldEnv.dayCount = 3;
    expect(pages().wants().choices[0].does!()).toBe('done');
    expect([game().inventory[wants], game().inventory.gold]).toEqual([7, Math.round(TAKES * pays)]);
    expect(pages().wants().choices.map(({ words }) => words)).toHaveLength(2);
  });
});

it('Widow Tansy has a supper for whoever is worn out, and a bed until the morning', () => {
  begin({ destination: PLACE, inventory: { gold: SUPPER + BED } });
  worldEnv.dayCount = 3;
  combatState.hp = 2;
  const pages = () => IN_THE_HARBOR[1].pages!();
  expect(pages().hail().choices[0].does!()).toBe('eaten');
  expect(combatState.hp).toBe(combatState.maxHp);
  worldEnv.time = 0.9;
  pages().hail().choices[0].does!();
  expect([game().dayCount, game().inventory.gold]).toEqual([4, 0]);
});
