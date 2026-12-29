import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  destinationGroundY, getMountedRegion, groundOnTheWay, groundVersion, groundYIn, homeGroundY, layHomeGround, mountGround,
  onGround, plainLevel, roomOnVisitedGround, sampleTemplateGroundY, unmountGround, visitedGroundAt, visitedGroundBounds,
  visitedValley, watchGround,
} from './ground';
import { BATTLE_DOME, STORM_WORLD } from './data/world';
import { TEMPLATE_ARRIVAL_SPAWN } from './data/worlds';
import { block, plate } from '@/testing/ground';

afterEach(() => {
  layHomeGround(null);
  unmountGround();
});

describe('the homestead', () => {
  it('is level at 0 but for its raised land, and never lower, for that land is sunk into the meadow round its foot', () => {
    expect(homeGroundY(3, 4)).toBe(0);
    layHomeGround(new THREE.Group().add(plate(0, 6, 0, 10), plate(30, -1.5, 0, 10)));
    expect([homeGroundY(3, 4), homeGroundY(30, 0), homeGroundY(60, 0)]).toEqual([6, 0, 0]);
    layHomeGround(null);
    expect(homeGroundY(3, 4)).toBe(0);
  });
});

describe('the place being visited', () => {
  it('has a height where its ground is, and none where it is not', () => {
    expect([visitedGroundAt(0, 0), getMountedRegion()]).toEqual([null, null]);
    mountGround('arena', plate(0, 12, 0, 10));
    expect([visitedGroundAt(9, 9), visitedGroundAt(11, 0), getMountedRegion()]).toEqual([12, null, 'arena']);
    expect(visitedGroundBounds()).toEqual({ minX: -10, maxX: 10, minZ: -10, maxZ: 10 });
    unmountGround();
    expect([visitedGroundAt(9, 9), visitedGroundBounds(), getMountedRegion()]).toEqual([null, null, null]);
  });

  it("holds whoever steps past its edge at the last height found, until another place's is laid", () => {
    mountGround('arena', plate(0, 12, 0, 10));
    expect(sampleTemplateGroundY(50, 0)).toBe(0); // nothing found yet
    expect([sampleTemplateGroundY(5, 0), sampleTemplateGroundY(50, 0)]).toEqual([12, 12]);
    mountGround('dungeon', plate(0, 3, 0, 10));
    expect(sampleTemplateGroundY(50, 0)).toBe(0);
    sampleTemplateGroundY(5, 0);
    unmountGround();
    expect(sampleTemplateGroundY(5, 0)).toBe(0);
  });

  it('can stand with no ground laid at all', () => {
    mountGround('challenge-1', null);
    expect([getMountedRegion(), visitedGroundAt(0, 0), sampleTemplateGroundY(0, 0)]).toEqual(['challenge-1', null, 0]);
  });

  it("is where the asker says: a home building's ground is the homestead's, another's the place's", () => {
    layHomeGround(plate(0, 4, 0, 10));
    mountGround('arena', plate(0, 12, 0, 10));
    expect([groundYIn(null, 0, 0), groundYIn(undefined, 0, 0), groundYIn('arena', 0, 0)]).toEqual([4, 4, 12]);
  });

  it('has no gap where two pieces of it meet with a hair\'s breadth between them', () => {
    const east = plate(10.05, 6, 0, 10), west = plate(-10.05, 6, 0, 10), far = plate(100, 40, 0, 10);
    mountGround('arena', new THREE.Group().add(east, west, far));
    expect([visitedGroundAt(0, 3), sampleTemplateGroundY(100, 0), sampleTemplateGroundY(0, 3)]).toEqual([null, 40, 6]);
  });

  it("the Battle Dome's floor is level at the height of its middle, on a slope that falls away under it", () => {
    mountGround(STORM_WORLD, plate(BATTLE_DOME.x, 10, BATTLE_DOME.z, 100, 0.2));
    const low = BATTLE_DOME.x - BATTLE_DOME.radius + 1;
    expect(destinationGroundY(BATTLE_DOME.x, BATTLE_DOME.z)).toBeCloseTo(10.03, 6);
    expect(destinationGroundY(low, BATTLE_DOME.z)).toBeCloseTo(10.03, 6);
    expect(sampleTemplateGroundY(low, BATTLE_DOME.z)).toBeLessThan(9);
    const past = BATTLE_DOME.x - BATTLE_DOME.radius - 2;
    expect(destinationGroundY(past, BATTLE_DOME.z)).toBe(sampleTemplateGroundY(past, BATTLE_DOME.z));
    // nor is there any at the same spot of the world beside hers, which reaches as far
    mountGround('template-05', plate(BATTLE_DOME.x, 10, BATTLE_DOME.z, 100, 0.2));
    expect(destinationGroundY(low, BATTLE_DOME.z)).toBe(sampleTemplateGroundY(low, BATTLE_DOME.z));
  });
});

describe('the ground on the way from one spot to another', () => {
  /** how far along it is met, from 0 to 1 */
  const on = (world: string | null, a: number[], b: number[]) => groundOnTheWay(world, a[0], a[1], a[2], b[0], b[1], b[2]);

  it("is home's raised land, or the meadow, whichever comes first", () => {
    expect([on(null, [0, 4, 0], [0, -4, 10]), on(null, [0, 4, 0], [0, 1, 10]), on(null, [0, 0, 0], [0, 4, 0])]).toEqual([0.5, null, 0]);
    layHomeGround(new THREE.Group().add(block(20, 0, 5, 5, 6, -2)));
    expect([on(null, [0, 3, 0], [30, 3, 0]), on(null, [0, 7, 0], [30, 7, 0]), on(null, [0, 3, 0], [12, 3, 0])]).toEqual([expect.closeTo(0.5, 5), null, null]);
    expect(on(null, [0, 1, 0], [30, -2, 0])).toBeCloseTo(1 / 3, 9); // down on the meadow before the hill
  });

  it("is another world's own, 15 m up, with nothing at height 0; and none where it is not laid", () => {
    layHomeGround(block(20, 0, 5, 5, 6));
    mountGround('arena', plate(0, 15, 0, 60));
    expect([on('arena', [0, 20, 0], [0, 10, 0]), on('arena', [0, 16, 0], [30, 16, 0]), on('arena', [100, 1, 0], [100, -1, 0])]).toEqual([0.5, null, null]);
    expect([on('dungeon', [0, 20, 0], [0, 10, 0]), on(null, [0, 20, 0], [0, 10, 0])]).toEqual([null, null]);
  });

  it('is under the feet of whoever stands there', () => {
    layHomeGround(block(20, 0, 5, 5, 6));
    mountGround('arena', plate(0, 15, 0, 60));
    const at = { x: 20, z: 1 };
    expect([onGround(null, at), onGround(undefined, at), onGround('arena', at)]).toEqual([6, 6, 15].map((y) => ({ x: 20, y, z: 1 })));
  });
});

describe('where people can live', () => {
  const RUINS = 'template-08', arrival = TEMPLATE_ARRIVAL_SPAWN[RUINS];

  it('is the valley round the spot where a traveller arrives, once the ground there is laid', () => {
    expect(visitedValley(RUINS)).toBeNull();
    mountGround(RUINS, plate(arrival.x, 5, arrival.z, 30));
    const valley = visitedValley(RUINS)!;
    expect([valley.holds(arrival.x + 20, arrival.z), valley.holds(arrival.x + 40, arrival.z)]).toEqual([true, false]);
    expect(visitedValley(RUINS)).toBe(valley); // it is no small matter: worked out once
    expect([visitedValley('template-02'), visitedValley(null)]).toEqual([null, null]);
    unmountGround();
    expect(visitedValley(RUINS)).toBeNull();
  });

  it('is told of no place that names no such spot, nor where there is no ground at it', () => {
    for (const id of ['challenge-3', 'dungeon', 'arena']) {
      mountGround(id, plate(0, 5, 0, 30));
      expect(visitedValley(id)).toBeNull();
    }
    mountGround(RUINS, plate(arrival.x + 100, 5, arrival.z, 30));
    expect(visitedValley(RUINS)).toBeNull();
    mountGround(RUINS, null);
    expect(visitedValley(RUINS)).toBeNull();
  });
});

describe('the plain that goes on to the horizon', () => {
  /** a mountain 90 m high in the middle of a meadow at `level`, as an open world's is (game/missingGround.ts) */
  const world = (level: number) => new THREE.Group().add(plate(0, level, 0, 200), plate(0, 90, 0, 20), plate(-150, level - 30, 150, 10));

  it("is the homestead's meadow at home, and in an open world the one round its mountains", () => {
    expect(plainLevel()).toBe(0);
    layHomeGround(plate(0, 6, 0, 10));
    expect(plainLevel()).toBe(0); // (whatever land is raised there)
    mountGround('template-03', world(14.5));
    expect(plainLevel()).toBeCloseTo(14.5, 6);
    mountGround('template-08', world(-2));
    expect(plainLevel()).toBeCloseTo(-2, 6); // (another place, another plain)
    unmountGround();
    expect(plainLevel()).toBe(0);
  });

  it('is not there where the land ends: at a challenge ground, in the arena, in the Crypt, nor before the ground is laid', () => {
    for (const place of ['challenge-1', 'arena', 'dungeon']) {
      mountGround(place, world(0));
      expect([place, plainLevel()]).toEqual([place, null]);
    }
    mountGround('template-03', null);
    expect(plainLevel()).toBeNull();
  });
});

describe('room for somebody on the ground there', () => {
  it('is wherever nothing of it that is higher reaches them, and anywhere while none is laid', () => {
    expect(roomOnVisitedGround(0, 0, 0.45, 0)).toBe(true);
    mountGround('template-03', new THREE.Group().add(plate(0, 5, 0, 50), block(10, 0, 1, 1, 9, 5)));
    expect([8, 8.5, 8.6, 10, 11.4, 11.5].map((x) => roomOnVisitedGround(x, 0, 0.45, 5.5))).toEqual([true, true, false, false, false, true]);
    expect(roomOnVisitedGround(10, 0, 0.45, 9)).toBe(true); // (up on it)
  });
});

describe('what stands on the ground and never moves', () => {
  it('is told whenever a piece of ground has come or gone, and the version is another one then', () => {
    const told = vi.fn(), version = groundVersion();
    const stop = watchGround(told);
    layHomeGround(plate(0, 4, 0, 10));
    mountGround('arena', plate(0, 12, 0, 10));
    unmountGround();
    expect(told).toHaveBeenCalledTimes(3);
    expect(groundVersion()).toBe(version + 3);
    homeGroundY(0, 0);
    sampleTemplateGroundY(0, 0);
    expect(groundVersion()).toBe(version + 3); // asking changes nothing
    stop();
    mountGround('arena', null);
    expect(told).toHaveBeenCalledTimes(3);
  });
});
