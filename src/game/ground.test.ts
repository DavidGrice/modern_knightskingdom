import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  destinationGroundY, getMountedRegion, goByFloorOf, groundOnTheWay, groundVersion, groundYIn, homeGroundY, isBeneath, isInRock, isLaid,
  keepOffVisitedGround, layHomeGround, layLand, mountGround, onGround, plainLevel, roomOnVisitedGround, sampleTemplateGroundY, standIn, surveyHome, surveyVisited, takeUpLand,
  unmountGround, visitedGroundAt, visitedGroundBounds, visitedValley, watchGround,
} from './ground';
import { BATTLE_DOME, STORM_WORLD } from './data/world';
import { TEMPLATE_ARRIVAL_SPAWN } from './data/worlds';
import { countryY } from './realm/country';
import { LOTS } from './realm/plan';
import { block, plate, slope } from '@/testing/ground';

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

  it("a shot stops at the Battle Dome's floor, where that lies over the slope; and in no other world is it there", () => {
    const { x, z, radius } = BATTLE_DOME, steep = plate(x, 10, z, 100, 0.2), down = (region: string, at: number, to = 0) => {
      const t = groundOnTheWay(region, at, 20, z, at, to, z);
      return t === null ? null : +(20 - t * (20 - to)).toFixed(2);
    };
    mountGround(STORM_WORLD, steep);
    const west = x - radius + 1, east = x + radius - 1, out = x - radius - 5;
    // (the ground falls to the west, under the floor, and rises over it to the east)
    expect([down(STORM_WORLD, west), down(STORM_WORLD, x), down(STORM_WORLD, east), down(STORM_WORLD, out)])
      .toEqual([10.03, 10.03, +(10 + (radius - 1) * 0.2).toFixed(2), +(10 - (radius + 5) * 0.2).toFixed(2)]);
    expect(down(STORM_WORLD, west, 11)).toBeNull();
    mountGround('template-05', steep);
    expect(down('template-05', west)).toBe(+(10 - (radius - 1) * 0.2).toFixed(2));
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

describe('a place with one floor over another', () => {
  // a mine 60 m wide whose floor is at -4, under a hill that is 10 m high and leaves its west side open
  const under = () => plate(0, -4, 0, 30), hill = () => slope(-10, 30, -30, 30, 10), at = (y: number, x = 5) => { goByFloorOf(x, y, 0); return isBeneath(); };

  it('has the height of the floor that the player is on, wherever one asks, and up on the hill of the other where that has none', () => {
    mountGround('dungeon', under(), hill());
    expect([visitedGroundAt(5, 0), visitedGroundAt(-20, 0), visitedGroundAt(40, 0)]).toEqual([10, -4, null]);
    expect(at(-4)).toBe(true);
    expect([visitedGroundAt(5, 0), visitedGroundAt(25, 9), sampleTemplateGroundY(5, 0), destinationGroundY(5, 0)]).toEqual([-4, -4, -4, -4]);
    expect(at(10)).toBe(false);
    expect([visitedGroundAt(5, 0), visitedGroundAt(-20, 0)]).toEqual([10, -4]);
  });

  it('takes whoever sinks a step into the hill for one on it, and whoever is lower for one beneath it, and lets nobody jump up through it', () => {
    mountGround('dungeon', under(), hill());
    expect([9.4, 12, 8.6, 8.4, 3, 8.4].map((y) => at(y))).toEqual([false, false, false, true, true, true]);
  });

  it('knows it a step before they come under the hill or onto it, and a few steps after they left that they are in the open', () => {
    mountGround('dungeon', under(), hill());
    expect([at(-4, -20), at(-4, -13), at(-4, -10.5), at(-4, -13), at(-4, -20), at(-4, -13), at(10, -10.5)]).toEqual([false, false, true, true, false, false, false]);
  });

  it('takes whoever stands at the bottom of a shaft for one beneath the hill, though it is open over them', () => {
    // (three metres to each side)
    mountGround('dungeon', under(), new THREE.Group().add(slope(-10, 2, -30, 30, 10), slope(8, 30, -30, 30, 10), slope(2, 8, -30, -3, 10), slope(2, 8, 3, 30, 10)));
    expect([at(-4, 5), at(-4, 4), visitedGroundAt(5, 0), visitedGroundAt(20, 0)]).toEqual([true, true, -4, -4]);
    // and whoever looks down it from its edge, or from over it, for one on top
    expect([at(10, 1), at(10, 5), visitedGroundAt(20, 0)]).toEqual([false, false, 10]);
  });

  it('has the hill in the way of nobody who is beneath it: neither of a body nor of a shot', () => {
    const steep = () => new THREE.Group().add(hill(), block(20, 0, 1, 30, 16, 10));
    mountGround('dungeon', under(), steep());
    const shot = () => groundOnTheWay('dungeon', 5, 12, 0, 5, 2, 0), wall = () => [keepOffVisitedGround(18.8, 0, 0.4, 11)?.x, roomOnVisitedGround(18.8, 0, 0.4, 11)];
    expect([shot(), ...wall()]).toEqual([expect.closeTo(0.2, 6), expect.closeTo(18.6, 5), false]);
    at(-4);
    expect([shot(), ...wall()]).toEqual([null, 18.8, true]);
  });

  it('is rock down there wherever the mine has no floor, and that is no ground, however high the hill is over it', () => {
    // (a gallery 10 m wide, and the hill over all of it)
    mountGround('dungeon', plate(0, -4, 0, 5), slope(-30, 30, -30, 30, 10));
    expect([isInRock(9, 0), visitedGroundAt(9, 0)]).toEqual([false, 10]); // from up there it is the hill
    at(-4, 0);
    expect([isInRock(9, 0), isInRock(3, 0), isInRock(40, 0)]).toEqual([true, false, false]);
    expect([sampleTemplateGroundY(3, 0), visitedGroundAt(9, 0), sampleTemplateGroundY(9, 0)]).toEqual([-4, null, -4]);
  });

  it('lets a shot from the open fly in under the hill, and stops one that comes down on it', () => {
    mountGround('dungeon', under(), hill());
    const shot = (y: number, to: number) => groundOnTheWay('dungeon', -20, y, 0, 20, to, 0);
    at(-4, -20);
    expect([shot(-2, -2), shot(9, 9), shot(16, 4)]).toEqual([null, null, expect.closeTo(0.5, 6)]);
    expect(shot(-2, -6)).toBeCloseTo(0.5, 6); // (down on the floor of the mine)
  });

  it('is gone with the place: the next one has a single floor', () => {
    mountGround('dungeon', under(), hill());
    at(-4);
    mountGround('arena', plate(0, 12, 0, 10));
    expect([isBeneath(), visitedGroundAt(5, 0), at(-4)]).toEqual([false, 12, false]);
    mountGround('dungeon', under(), hill());
    at(-4);
    unmountGround();
    expect([isBeneath(), visitedGroundAt(5, 0)]).toEqual([false, null]);
  });
});

describe('the ground from straight above, for a map', () => {
  /** how high it is there, at one of its spots a metre apart */
  const at = (survey: ReturnType<typeof surveyHome>, x: number, z: number) => survey!.heights[(z - survey!.z0) * survey!.cols + x - survey!.x0];

  it('is that of the homestead, and that of the place being visited, once they are laid', () => {
    expect([surveyHome(), surveyVisited()]).toEqual([null, null]);
    layHomeGround(plate(0, 4, 0, 10));
    mountGround('arena', plate(100, 12, 0, 10));
    expect([at(surveyHome(), 3, 4), at(surveyVisited(), 103, 4)]).toEqual([4, 12]);
    unmountGround();
    expect(surveyVisited()).toBeNull();
  });

  it('is the upper of two floors or the lower, by where the player is, or as one asks', () => {
    mountGround('jewel-deeps', plate(0, -4, 0, 30), plate(0, 10, 0, 20));
    expect([surveyVisited(), surveyVisited(true), surveyVisited(false)].map((survey) => at(survey, 5, 5))).toEqual([10, -4, 10]);
    goByFloorOf(5, -4, 0);
    expect([surveyVisited(), surveyVisited(true), surveyVisited(false)].map((survey) => at(survey, 5, 5))).toEqual([-4, -4, 10]);
  });

  it('goes on past the end of the upper one on the lower, as whoever is up there does', () => {
    mountGround('jewel-deeps', plate(0, -4, 0, 30), plate(0, 10, 0, 20));
    for (const [x, z] of [[5, 5], [25, 5], [-29, -29], [19, 21]]) expect(at(surveyVisited(), x, z)).toBe(visitedGroundAt(x, z));
    expect([at(surveyVisited(), 25, 5), at(surveyVisited(true), 25, 5)]).toEqual([-4, -4]);
    mountGround('jewel-deeps', null, plate(0, 10, 0, 20));
    expect([at(surveyVisited(), 5, 5), surveyVisited(true)]).toEqual([10, null]);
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

  it("is the homestead's meadow at home and all over the realm, whatever land one is in", () => {
    expect(plainLevel()).toBe(0);
    layHomeGround(plate(0, 6, 0, 10));
    expect(plainLevel()).toBe(0); // (whatever land is raised there)
    mountGround('template-03', world(14.5));
    expect(plainLevel()).toBe(0); // (past its square lies the open country)
    mountGround('challenge-1', world(-3));
    expect(plainLevel()).toBeCloseTo(-3, 6);
    unmountGround();
    expect(plainLevel()).toBe(0);
  });

  it('is not there where the land ends: in the arena, in the Crypt', () => {
    for (const place of ['arena', 'dungeon']) {
      mountGround(place, world(0));
      expect([place, plainLevel()]).toEqual([place, null]);
    }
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

describe('the lands of the realm', () => {
  afterEach(() => {
    standIn(null);
    Object.keys(LOTS).forEach(takeUpLand);
  });
  const [A, B] = [LOTS['template-01'], LOTS['template-02']];

  it('lie there all at once, each in its own square, with the open country between them', () => {
    layLand('template-01', plate(A.x, 12, A.z, 100));
    layLand('template-02', plate(B.x, 30, B.z, 100));
    expect([homeGroundY(A.x, A.z), homeGroundY(B.x, B.z), homeGroundY(3, 4), homeGroundY(560, -300)]).toEqual([12, 30, 0, countryY(560, -300)]);
    expect([groundYIn('template-01', A.x, A.z), groundYIn('template-02', B.x, B.z)]).toEqual([12, 30]);
    expect([getMountedRegion(), isLaid('template-01'), isLaid('template-03')]).toEqual([null, true, false]);
    // (as level as the country beside it where one is not laid yet)
    expect(homeGroundY(LOTS['template-03'].x, LOTS['template-03'].z)).toBe(0);
    takeUpLand('template-02');
    expect(homeGroundY(B.x, B.z)).toBe(0);
  });

  it('are one ground to whoever goes from one place to the next: no spot is higher or lower for the place they are in', () => {
    layLand('template-01', plate(A.x, 12, A.z, 460));
    layLand('template-02', plate(B.x, 30, B.z, 100));
    const spots = [[A.x, A.z], [A.x - 300, A.z + 200], [560, -300], [B.x, B.z], [3, 4], [1900, 700]], from = (place: string | null) => {
      standIn(place);
      return spots.map(([x, z]) => groundYIn(place, x, z));
    };
    const there = from(null);
    expect([from('template-01'), from('template-02')]).toEqual([there, there]);
  });

  it('are taken up by whoever comes to them, laid before that or after', () => {
    standIn('template-01');
    expect(getMountedRegion()).toBeNull();
    layLand('template-01', plate(A.x, 12, A.z, 100));
    expect([getMountedRegion(), visitedGroundAt(A.x, A.z)]).toEqual(['template-01', 12]);
    layLand('template-02', plate(B.x, 30, B.z, 100));
    standIn('template-02');
    expect([getMountedRegion(), visitedGroundAt(B.x, B.z), visitedGroundAt(A.x, A.z)]).toEqual(['template-02', 30, null]);
    standIn(null);
    expect([getMountedRegion(), isLaid('template-02')]).toEqual([null, true]);
  });

  it('stop a shot from one of them into the country, and from there into the next', () => {
    layLand('template-01', plate(A.x, 12, A.z, 460));
    const west = A.x - A.halfX, out = west - 60, y = countryY(out, A.z);
    expect(groundOnTheWay(null, out, y + 4, A.z, out, y - 4, A.z)).toBeCloseTo(0.5, 2);
    // over the edge, and down on the land there
    expect(groundOnTheWay(null, out, 30, A.z, A.x - 440, 10, A.z)).toBeGreaterThan(0.85);
    expect(groundOnTheWay(null, out, 30, A.z, A.x - 440, 14, A.z)).toBeNull();
    standIn('template-01');
    expect(groundOnTheWay('template-01', A.x - 440, 14, A.z, out, 30, A.z)).toBeNull();
    expect(groundOnTheWay('template-01', A.x, 14, A.z, A.x, 10, A.z)).toBeCloseTo(0.5, 6);
  });
});
