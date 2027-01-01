// What a settlement lays by the water: that it could be laid so, that nobody is caught in it, and that the water keeps within its banks.
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { clashes, falling } from '@/testing/bricks';
import { plate } from '@/testing/ground';
import { trapsIn } from '@/testing/traps';
import { mountGround, unmountGround } from '../ground';
import { collide } from '../playerPhysics/collide';
import { floorUnder } from '../playerPhysics/floor';
import { useGameStore } from '../store/gameStore';
import { layOut, type Build } from './builds';
import { BUILDABLE_BY_ID, sizeFor } from './buildables';
import { BEACON, FLOWS, LIGHTHOUSE, MAST, MOAT, QUAY, RIVER, RIVER_END, ROWBOAT, TOWN_BRIDGE, TRADE_SHIP, WHEEL, WHEEL_WIDE } from './harborBuilds';
import { shapeOf } from './shapes';
import { placesIn } from './worlds';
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

it('has water that stands between its bed and the top of its banks, and a river that a bridge spans', () => {
  const [wide, high, long] = layOut(RIVER).size;
  expect(FLOWS.y).toBeGreaterThan(high / 3);
  expect(FLOWS.y).toBeLessThan(high);
  expect([FLOWS.long, sizeFor('river_end', 0)[0]]).toEqual([expect.closeTo(long, 4), expect.closeTo(wide, 4)]);
  expect(sizeFor('town_bridge', 0)[1]).toBeGreaterThan(wide);
});

it('has room on the water for the ship and the boat, and for the wheel clear of the ground', () => {
  expect(sizeFor('trade_ship', 1)[0]).toBeLessThan(FLOWS.wide - 2);
  expect(sizeFor('rowboat', 1)[0]).toBeLessThan(FLOWS.wide - 2);
  expect(WHEEL_AT.y - WHEEL_WIDE / 2).toBeGreaterThan(0);
  expect(WHEEL_AT.y - WHEEL_WIDE / 2).toBeLessThan(FLOWS.y);
  expect([MAST < layOut(TRADE_SHIP).size[1] + 1, BEACON < layOut(LIGHTHOUSE).size[1]]).toEqual([true, true]);
});

describe('the bridge with torches', () => {
  const WORLD = 'template-08', { x: X, z: Z } = placesIn(WORLD).plot, GROUND = 2, st = () => useGameStore.getState();
  afterEach(() => { useGameStore.setState({ destination: null, buildings: [] }); unmountGround(); });
  /** how far one comes who walks straight on over it, in steps as the game's, and how high on the way (metres over the ground) */
  const cross = (from: number, to: number, x: number, riding: boolean) => {
    let at = { x: X + x, z: Z + from }, y = GROUND, high = 0;
    for (let gone = 0; gone < Math.abs(to - from); gone += 0.07) {
      const { nx, nz } = collide(st(), riding, { ...at, y }, at.x, at.z + 0.07 * Math.sign(to - from));
      at = { x: nx, z: nz };
      const floor = floorUnder(st(), nx, nz, y, riding).y;
      y = floor > y ? y + (floor - y) * 0.2 : floor;
      high = Math.max(high, y - GROUND);
    }
    return { end: at.z - Z, high };
  };

  it('is laid of bricks that are in nobody\'s way, and catches nobody', () => {
    expect(clashes(TOWN_BRIDGE.of.slice(1))).toEqual([]);
    expect(falling(TOWN_BRIDGE.of.slice(1)).filter((one) => !one.endsWith(' 11'))).toEqual([]); // (those are on the original's end)
    expect(trapsIn(shapeOf('town_bridge'))).toEqual([]);
  });

  it.each(['river', 'moat'])('takes one over a %s from either side, on foot and on horseback', (water) => {
    useGameStore.setState({ destination: WORLD, nodes: [], buildings: [
      { id: 'w', type: water, x: X, z: Z, rot: 1, y: GROUND, world: WORLD }, { id: 'b', type: 'town_bridge', x: X, z: Z + 1, rot: 0, y: GROUND, world: WORLD },
    ] });
    mountGround(WORLD, new THREE.Group().add(plate(X, GROUND, Z, 60)));
    for (const riding of [false, true]) {
      for (const [from, to] of [[11, -9], [-9, 11]]) {
        const { end, high } = cross(from, to, -0.2, riding), who = `${riding ? 'riding' : 'on foot'} from ${from}`;
        expect(Math.sign(to) * end, who).toBeGreaterThan(8.5);
        expect(high, who).toBeGreaterThan(1.2);
      }
    }
  });
});
