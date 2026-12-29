import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { VILLAGE_HUTS } from '../data/world';
import { firstInTheWay, inSight } from '../navgrid';
import { layHomeGround, mountGround, unmountGround } from '../ground';
import { roomFor } from '../solidGeometry';
import { solidsIn } from '../solids';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding } from '../types';
import { block, plate } from '@/testing/ground';

const RUINS = 'template-08';
/** a castle wall across the way north: 8 m wide, 5.28 m high, and in its middle 0.4 m thick */
const wall = (id: string, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type: 'stonewall', x: 0, z, rot: 0, built: 1, ...over });
const build = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings });
/** how many metres along the way from a to b the first thing stands in it, to the millimetre */
const metres = (a: number[], b: number[], region: string | null = null) => {
  const t = firstInTheWay(a[0], a[1], a[2], b[0], b[1], b[2], region);
  return t === null ? null : +(t * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])).toFixed(3);
};

afterEach(() => {
  build();
  layHomeGround(null);
  unmountGround();
});

describe('the first thing in the way', () => {
  it('is the nearest of what stands there, from whichever side one comes, and none that is passed by or not reached', () => {
    build(wall('far', -20), wall('near', -10));
    expect([metres([0, 1.2, 0], [0, 1.2, -40]), metres([0, 1.2, -40], [0, 1.2, 0])]).toEqual([9.8, 19.8]);
    expect(metres([0, 1.2, 0], [0, 1.2, -8])).toBeNull();
    expect(metres([6, 1.2, 0], [6, 1.2, -40])).toBeNull();
    expect(metres([0, 9, 0], [0, 9, -40])).toBeNull();
    // over the near one's top, and down on the far one
    expect(metres([0, 12, 0], [0, 1, -20])).toBe(+(19.8 * Math.hypot(20, 11) / 20).toFixed(3));
    build(wall('near', -10, { built: 0.5 }), wall('elsewhere', -12, { world: RUINS }));
    expect(metres([0, 1.2, 0], [0, 1.2, -40])).toBeNull(); // (only half built, and one of another world)
  });

  it('is met where it is drawn, if it stands askew', () => {
    const isHut = (x: number, z: number) => VILLAGE_HUTS.some((hut) => hut.x === x && hut.z === z);
    const hut = solidsIn(null).find(({ x, z, sin, cos }) => isHut(x, z) && Math.abs(sin * cos) > 0.1)!, eye = { r: 0, low: 1.2, high: 1.2 };
    for (let i = 0; i < 10; i++) {
      const at = (i / 10) * Math.PI * 2, x = hut.x + Math.cos(at) * 12, z = hut.z + Math.sin(at) * 12;
      // straight at a spot a little off its middle: a look's length found by feeling along it
      const [tx, tz] = [hut.x + 0.4, hut.z - 0.3], away = Math.hypot(tx - x, tz - z);
      let felt = 0;
      while (roomFor([hut], [], x + ((tx - x) * felt) / away, z + ((tz - z) * felt) / away, eye)) felt += 0.001;
      expect(Math.abs(metres([x, 1.2, z], [tx, 1.2, tz])! - felt), `from ${at}`).toBeLessThan(0.003);
    }
  });

  it("is the ground, where it rises: a hill at home, and another world's own", () => {
    expect(metres([0, 3, 0], [0, 3, -40])).toBeNull();
    expect(metres([0, 3, 0], [4, 0, 0])).toBe(5); // down on the meadow
    layHomeGround(new THREE.Group().add(block(0, -20, 5, 5, 6)));
    expect([metres([0, 3, 0], [0, 3, -40]), metres([0, 7, 0], [0, 7, -40])]).toEqual([15, null]);
    // the walls of another world, up on its ground
    mountGround(RUINS, plate(0, 15, 0, 60));
    build(wall('w', -10, { world: RUINS, y: 15 }));
    expect([metres([0, 16.2, 0], [0, 16.2, -40], RUINS), metres([0, 16.2, 0], [0, 16.2, -8], RUINS), metres([0, 20, 0], [0, 10, 0], RUINS)])
      .toEqual([9.8, null, 5]);
  });
});

describe('whether one of two sees the other', () => {
  const at = (x: number, y: number, z: number) => ({ x, y, z });

  it('goes from chest to chest, wherever the two stand', () => {
    layHomeGround(new THREE.Group().add(block(0, -20, 5, 5, 6)));
    const [south, north, up] = [at(0, 0, -8), at(0, 0, -32), at(0, 6, -20)];
    // the hill is between them; and neither sees over its edge up to somebody in the middle of it, nor he down to them
    expect([inSight(south, north), inSight(south, up), inSight(up, south)]).toEqual([false, false, false]);
    expect(inSight(at(0, 0, 40), at(0, 6, -15.2))).toBe(true); // he has come to the edge
    expect(inSight(south, at(16, 0, -20))).toBe(true); // past its corner
  });

  it('goes over what one leans out over: what is close before them and no higher than their eyes, and not over a house', () => {
    /** seen past a thing of so many metres' height that stands so far before them */
    const past = (type: string, far: number) => {
      build({ id: 'b1', type, x: 0, z: -far, rot: 0, built: 1 });
      return inSight(at(0, 0, 0), at(0, 0, -20));
    };
    // two bricks one on the other, 1.26 m high together; a corner of walls, 3.84 m; and a Castle Wall, whose merlons are 5.28 m up
    expect([past('gen_28_l3014500', 0.9), past('gen_28_l3014500', 4)]).toEqual([true, false]);
    expect([past('mc001', 2), past('stonewall', 0.9)]).toEqual([false, false]);
  });

  it('is stopped by a wall in another world, however high the ground there is', () => {
    mountGround(RUINS, plate(0, 15, 0, 60));
    build(wall('w', -10, { world: RUINS, y: 15 }));
    // (it was asked at 1.2 m over height 0 everywhere, deep below the ground there and everything on it)
    expect(inSight(at(0, 15, 0), at(0, 15, -20), RUINS)).toBe(false);
    expect(inSight(at(6, 15, 0), at(6, 15, -20), RUINS)).toBe(true);
    // up on a tower one looks over it; and it stops nobody at home
    expect(inSight(at(0, 15 + 12, 0), at(0, 15, -20), RUINS)).toBe(true);
    expect(inSight(at(0, 0, 0), at(0, 0, -20))).toBe(true);
  });
});
