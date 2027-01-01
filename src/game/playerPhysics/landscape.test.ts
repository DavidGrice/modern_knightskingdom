import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { block, plate, slope } from '@/testing/ground';
import { PLAYER_RADIUS } from '@/game/data/world';
import { TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { destinationGroundY, mountGround, unmountGround, visitedValley } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import { collide } from './collide';
import { floorUnder } from './floor';

// The player afoot in a visited world: they go as far as its land does, and what stands in it stops them, but for what is
// low enough to step over.

const WORLD = 'template-02', FLOOR = 12;
const { x: X, z: ARRIVES } = TEMPLATE_ARRIVAL_SPAWN[WORLD], Z = ARRIVES + 30; // (away from the signpost there)
const st = () => useGameStore.getState();
const near = (value: number, digits = 3) => expect.closeTo(value, digits);

/** a world made of these pieces, everything in it given from near where they arrive */
function land(...pieces: THREE.Object3D[]): void {
  const root = new THREE.Group().add(...pieces);
  root.position.set(X, FLOOR, Z);
  mountGround(WORLD, root);
}
const field = () => plate(0, 0, 0, 40);
/** `metres` on foot from (x, z) along (dx, dz), their feet `up` off the ground wherever they are: where they end, and how
 *  high the ground is there */
function walk(x: number, z: number, dx: number, dz: number, metres: number, up = 0): { x: number; z: number; y: number } {
  const step = 0.07 / Math.hypot(dx, dz);
  let nx = X + x, nz = Z + z;
  for (let gone = 0; gone < metres; gone += 0.07) {
    ({ nx, nz } = collide(st(), false, { x: nx, y: destinationGroundY(nx, nz) + up, z: nz }, nx + dx * step, nz + dz * step));
  }
  return { x: nx - X, z: nz - Z, y: destinationGroundY(nx, nz) - FLOOR };
}

beforeEach(() => useGameStore.setState({ destination: WORLD, buildings: [], nodes: [], claimedWorlds: {} }));
afterEach(() => {
  unmountGround();
  useGameStore.setState({ destination: null });
});

describe('how far one can walk in a visited world', () => {
  it('is over all of its land, out of the valley, over a mountain and down behind it, and on past its end into the open country', () => {
    land(slope(-60, 20, -30, 30, 0), slope(20, 60, -30, 30, 0, 60), slope(60, 90, -30, 30, 60, 0));
    expect(visitedValley(WORLD)!.holds(X + 45, Z)).toBe(false);
    expect(walk(0, 0, 1, 0, 44).y).toBeCloseTo(36, 0); // (a slope of three metres to two)
    expect(walk(0, 0, 1, 0, 89)).toEqual({ x: near(89, 0), z: near(0), y: near(2, 0) });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const end = walk(-9, 0, dx, dz, 200);
      expect([end.x, end.z]).toEqual([near(-9 + dx * 200, 0), near(dz * 200, 0)]);
    }
  });

  it('is up a slope as steep as nine metres to four, and no steeper', () => {
    for (const [grade, high] of [[1, 10], [2, 20], [2.25, 22.5], [2.6, 0], [6, 0]]) {
      land(slope(-40, 10, -10, 10, 0), slope(10, 20, -10, 10, 0, grade * 10), slope(20, 40, -10, 10, grade * 10));
      expect(walk(0, 0, 1, 0, 60).y, `${grade} to one`).toBeCloseTo(high, 0);
      // and down any
      expect(walk(30, 0, -1, 0, 30).y, `${grade} to one, down`).toBeCloseTo(0, 5);
    }
  });

  it('is no matter of its land where that is no open one: a circle round its middle, whatever lies outside it', () => {
    const { id, origin, radius } = WORLD_DESTINATION_BY_ID['challenge-1'];
    mountGround(id, plate(origin.x, 0, origin.z, radius * 2));
    useGameStore.setState({ destination: id });
    const to = collide(st(), false, { x: origin.x + radius - 0.05, y: 0, z: origin.z }, origin.x + radius + 0.05, origin.z);
    expect(to).toEqual({ nx: near(origin.x + radius, 9), nz: origin.z });
  });

  it('is told by nothing before its land is there: they stand where the journey put them', () => {
    const stay = () => expect(collide(st(), false, { x: X, y: 0, z: Z }, X + 9, Z)).toEqual({ nx: near(X + 9, 9), nz: Z });
    stay();
    mountGround('template-03', plate(X, 0, Z, 5)); // (the one before it, say)
    stay();
  });
});

describe('what stands in the landscape of a visited world', () => {
  it('stops whoever walks into it, and lets them slide along: they were lifted up onto the top of it', () => {
    land(field(), block(9.6, 0, 0.3, 12, 5));
    expect(walk(0, 0, 1, 0, 14)).toEqual({ x: near(9.3 - PLAYER_RADIUS), z: near(0), y: near(0) });
    const along = walk(0, 0, 1, 0.5, 20);
    expect([along.x, along.y]).toEqual([near(9.3 - PLAYER_RADIUS), near(0)]);
    expect(along.z).toBeGreaterThan(8);
    expect(walk(0, 14, 1, 0, 20).x).toBeGreaterThan(19); // past its end
  });

  it('is stepped up onto when it is no higher than a brick or the bank of a river, and else only with a jump', () => {
    for (const [high, onFoot, jumping] of [[0.96, true, true], [1.02, true, true], [1.3, false, true], [2.4, false, false]] as const) {
      // a field so high from 10 m to the east on, and a slope that leads up to it in the south
      land(field(), block(16, 0, 6, 12, high), slope(2, 10, 4, 12, 0, high));
      const up = (jump: number) => walk(0, -4, 1, 0, 16, jump).y > high / 2;
      expect([high, up(0), up(0.6)]).toEqual([high, onFoot, jumping]);
      expect(walk(0, 8, 1, 0, 16).y).toBeCloseTo(high, 5);
    }
  });

  it('lets them down off an edge, but not where there is no room for them at its foot', () => {
    /** level land as far as 10 m to the east, 3 m below it a ditch so wide, and past that a wall */
    const ditch = (wide: number) => land(slope(-40, 10, -30, 30, 0), slope(10, 40, -30, 30, -3), block(10 + wide + 5, 0, 5, 30, 2, -3));
    ditch(PLAYER_RADIUS * 2 + 0.1);
    expect(walk(0, 0, 1, 0, 14)).toEqual({ x: near(10.5, 1), z: near(0), y: near(-3) });
    for (const wide of [PLAYER_RADIUS * 2 - 0.1, PLAYER_RADIUS]) {
      ditch(wide);
      const end = walk(0, 0, 1, 0, 14);
      expect([end.x <= 10, end.x > 9.9, end.y], `${wide} m`).toEqual([true, true, near(0)]);
    }
  });

  it('holds nobody whose feet are still far below: they come up to the ground some frames after it is laid', () => {
    land(field());
    expect(collide(st(), false, { x: X, y: 0, z: Z }, X + 0.1, Z)).toEqual({ nx: X + 0.1, nz: Z });
  });

  it('is let be at a challenge ground, whose land is level: what stands there is solid by itself', () => {
    const { id, origin } = WORLD_DESTINATION_BY_ID['challenge-1'];
    mountGround(id, new THREE.Group().add(plate(origin.x, 0, origin.z, 40), block(origin.x + 3, origin.z, 2, 12, 5)));
    useGameStore.setState({ destination: id });
    expect(collide(st(), false, { x: origin.x + 0.6, y: 0, z: origin.z }, origin.x + 1.1, origin.z)).toEqual({ nx: near(origin.x + 1.1, 9), nz: origin.z });
  });
});

describe('the ground under their feet there', () => {
  const floorAt = (x: number, z: number) => floorUnder(st(), X + x, Z + z, FLOOR, false).y - FLOOR;

  it('goes over a crack no wider than their shoulders reach, and down into anything wider', () => {
    /** two pieces of land with so much between them, and the depths under it */
    const cracked = (wide: number) => land(slope(-20, -wide / 2, -20, 20, 0), slope(wide / 2, 20, -20, 20, 0.2), slope(-20, 20, -20, 20, -2.3));
    cracked(PLAYER_RADIUS);
    for (const x of [-0.22, -0.1, 0, 0.22]) expect(floorAt(x, 3)).toBeCloseTo(0, 5); // as high as the lower of its edges
    cracked(3);
    expect(floorAt(0, 3)).toBeCloseTo(-2.3, 5);
  });

  it('is not the top of the walls to either side of them', () => {
    land(field(), block(-0.6, 0, 0.2, 5, 3), block(0.6, 0, 0.2, 5, 3));
    expect(floorAt(0, 0)).toBeCloseTo(0, 5);
  });
});
