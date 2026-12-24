import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  destinationGroundY, getBakeOffset, getMountedRegion, groundVersion, groundYIn, homeGroundY, layHomeGround, mountGround,
  sampleTemplateGroundY, unmountGround, visitedGroundAt, visitedGroundBounds, visitedWalkable, watchGround,
} from './ground';
import { BATTLE_DOME, STORM_WORLD } from './data/world';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { getLocalWalkableRects } from './data/templateWalkableFootprint';

/** a level square of ground at height y, `half` metres to each side of (x, z) */
function plate(x: number, y: number, z: number, half: number): THREE.Group {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  m.position.set(x, y, z);
  return new THREE.Group().add(m);
}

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

  it("the Battle Dome's floor is level at the height of its middle, on a slope that falls away under it", () => {
    const slope = new THREE.Group().add(new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2).rotateZ(0.2), new THREE.MeshBasicMaterial()));
    slope.position.set(BATTLE_DOME.x, 10, BATTLE_DOME.z);
    mountGround(STORM_WORLD, slope);
    const low = BATTLE_DOME.x - BATTLE_DOME.radius + 1;
    expect(destinationGroundY(BATTLE_DOME.x, BATTLE_DOME.z)).toBeCloseTo(10.03, 6);
    expect(destinationGroundY(low, BATTLE_DOME.z)).toBeCloseTo(10.03, 6);
    expect(sampleTemplateGroundY(low, BATTLE_DOME.z)).toBeLessThan(9);
    const past = BATTLE_DOME.x - BATTLE_DOME.radius - 2;
    expect(destinationGroundY(past, BATTLE_DOME.z)).toBe(sampleTemplateGroundY(past, BATTLE_DOME.z));
  });
});

describe('where the player can walk', () => {
  const RUINS = 'template-08';

  it("is told of the place whose ground is laid alone, moved as far as its bake was", () => {
    const dest = WORLD_DESTINATION_BY_ID[RUINS], local = getLocalWalkableRects(RUINS)!, k = dest.worldScale! / 0.32;
    expect(visitedWalkable(RUINS)).toBeNull();
    mountGround(RUINS, null, new THREE.Vector3(-100, 5, 20));
    expect(getBakeOffset().toArray()).toEqual([-100, 5, 20]);
    const rects = visitedWalkable(RUINS)!;
    expect(rects).toHaveLength(local.length);
    expect(rects[0].minX).toBeCloseTo(dest.origin.x + local[0].minX * k - 100, 6);
    expect(rects[0].maxZ).toBeCloseTo(dest.origin.z + local[0].maxZ * k + 20, 6);
    expect(visitedWalkable(RUINS)).toBe(rects); // asked on every step a player or a raider takes: worked out once
    expect([visitedWalkable('template-02'), visitedWalkable(null)]).toEqual([null, null]);
    unmountGround();
    expect([visitedWalkable(RUINS), getBakeOffset().toArray()]).toEqual([null, [0, 0, 0]]);
  });

  it('is told of no place that has none drawn up: a circle bounds those', () => {
    for (const id of ['challenge-3', 'dungeon', 'arena']) {
      mountGround(id, null);
      expect(visitedWalkable(id)).toBeNull();
    }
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
