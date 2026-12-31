// Which way a placed piece looks: where its front is on its model, and so how it has to be turned.
import { describe, expect, it } from 'vitest';
import { EAST, NORTH, SOUTH } from '../facing';
import { BUILDABLES, BUILDABLE_BY_ID, labAssetId } from './buildables';
import { engineOf } from './engines';
import { frontOf, halvesOf, lookOf, turnToLook } from './fronts';

const TYPES = BUILDABLES.map(({ id }) => id);
/** the way (x, z) that a yaw looks */
const way = (yaw: number) => [-Math.sin(yaw), -Math.cos(yaw)];
const near = (to: readonly number[]) => to.map((v) => expect.closeTo(v, 9));
/** ...and the way that something pointing (x, z) on a model points once that is turned (rotation.y) */
const turned = ([x, z]: readonly number[], turn: number) => [x * Math.cos(turn) + z * Math.sin(turn), z * Math.cos(turn) - x * Math.sin(turn)];

describe('the front of a placed piece', () => {
  it('is where its engine shoots, its cart goes, its door is, or its wall has its outside', () => {
    for (const type of TYPES) if (engineOf(type)) expect(frontOf(type), type).toBe(engineOf(type)!.front);
    // unturned, these look...
    const look = (yaw: number, types: string[]) => { for (const type of types) expect(way(lookOf(type, 0)), type).toEqual(near(way(yaw))); };
    // the axes of the Battering Cart and the bull's head of the Siege Ram Tower
    look(EAST, ['warcart', 'oc6096-1']);
    // the shafts of the Blade Cart; what leans on the rack; doors, weapons, bars and shields of the original's own buildings,
    // and the doors of the homestead's
    look(SOUTH, ['bladecart', 'weapons_rack', 'bed', 'stable', 'storehouse', 'stockpile', 'hut', 'tavern', 'infirmary', 'forge', 'market_stall', 'c5_jail', 'c6_jail', 'oc6094-1', 'oc6094-2', 'oc6094b5', 'oc6095-1', 'oc6098-6']);
    // battlements, and the end of the Mobile Mangonel that has no wheels
    look(NORTH, ['stonewall', 'mc005', 'mc006', 'mc009', 'oc6032b3']);
  });

  it('is the same on two pieces with the same model', () => {
    const fronts = new Map<string, number>();
    for (const type of TYPES) {
      const model = labAssetId(type);
      if (fronts.has(model)) expect(frontOf(type), type).toBe(fronts.get(model));
      fronts.set(model, frontOf(type));
    }
    expect(fronts.size).toBeLessThan(TYPES.length);
  });

  it('points where the piece is turned to look, and says where that is', () => {
    for (const type of TYPES) {
      const front = [Math.sin(frontOf(type)), Math.cos(frontOf(type))];
      for (const look of [NORTH, EAST, 0.7, -2.4]) {
        expect(turned(front, turnToLook(type, look)), type).toEqual(near(way(look)));
        expect(way(lookOf(type, turnToLook(type, look))), type).toEqual(near(way(look)));
      }
    }
  });

  it('is at the end of its length, and its breadth is across that', () => {
    for (const type of TYPES) {
      const [w, , d] = BUILDABLE_BY_ID[type].size, sideways = Math.abs(Math.sin(frontOf(type))) > 0.5;
      const { along, across } = halvesOf(type);
      expect([along, across], type).toEqual([expect.closeTo((sideways ? w : d) / 2, 2), expect.closeTo((sideways ? d : w) / 2, 2)]);
    }
    expect(halvesOf('oc6096-1').along).toBeGreaterThan(2 * halvesOf('oc6096-1').across); // (it is long, not wide)
  });
});
