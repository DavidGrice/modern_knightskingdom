// What a settlement lays by the water: that it could be laid so, that nobody is caught in it, and that the water keeps within its banks.
import { describe, expect, it } from 'vitest';
import { clashes, falling } from '@/testing/bricks';
import { trapsIn } from '@/testing/traps';
import { layOut, type Build } from './builds';
import { BUILDABLE_BY_ID, sizeFor } from './buildables';
import { BEACON, FLOWS, LIGHTHOUSE, MAST, MOAT, QUAY, RIVER, RIVER_END, ROWBOAT, TRADE_SHIP, WHEEL, WHEEL_WIDE } from './harborBuilds';
import { shapeOf } from './shapes';
import { HARBOR_HOUSE, WATERMILL, WHEEL_AT } from './townBuilds';

const PIECES: Record<string, Build> = { river: RIVER, river_end: RIVER_END, moat: MOAT, quay: QUAY, trade_ship: TRADE_SHIP, rowboat: ROWBOAT, lighthouse: LIGHTHOUSE, harbor_house: HARBOR_HOUSE, watermill: WATERMILL };

describe('what a settlement lays by the water', () => {
  it.each(Object.entries({ ...PIECES, wheel: WHEEL }))('%s is laid as bricks are: none is in another, none hangs in the air, and each has its color', (_, build) => {
    expect(clashes(build.of)).toEqual([]);
    expect(falling(build.of)).toEqual([]);
    expect(build.of.filter(({ colour }) => !colour)).toEqual([]);
  });

  it.each(Object.entries(PIECES))('%s is what is built, and catches nobody', (id, build) => {
    expect(BUILDABLE_BY_ID[id].made).toBe(build);
    expect(build.of.length).toBeLessThan(700);
    expect(trapsIn(shapeOf(id))).toEqual([]);
  });
});

it('has water that stands between its bed and the top of its banks, and a river that a bridge of the original spans', () => {
  const [wide, high, long] = layOut(RIVER).size;
  expect(FLOWS.y).toBeGreaterThan(high / 3);
  expect(FLOWS.y).toBeLessThan(high);
  expect([FLOWS.long, sizeFor('river_end', 0)[0]]).toEqual([expect.closeTo(long, 4), expect.closeTo(wide, 4)]);
  expect(sizeFor('oc6096b5', 0)[1]).toBeGreaterThan(wide);
});

it('has room on the water for the ship and the boat, and for the wheel clear of the ground', () => {
  expect(sizeFor('trade_ship', 1)[0]).toBeLessThan(FLOWS.wide - 2);
  expect(sizeFor('rowboat', 1)[0]).toBeLessThan(FLOWS.wide - 2);
  expect(WHEEL_AT.y - WHEEL_WIDE / 2).toBeGreaterThan(0);
  expect(WHEEL_AT.y - WHEEL_WIDE / 2).toBeLessThan(FLOWS.y);
  expect([MAST < layOut(TRADE_SHIP).size[1] + 1, BEACON < layOut(LIGHTHOUSE).size[1]]).toEqual([true, true]);
});
