import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { block, plate, slope } from '@/testing/ground';
import { PLAYER_RADIUS } from '@/game/data/world';
import { TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { destinationGroundY, mountGround, unmountGround, visitedValley } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import { collide } from './collide';
import { floorUnder } from './floor';

// The player afoot in a visited world: what stands in its landscape stops him, and he steps over what is low.

const WORLD = 'template-02', FLOOR = 12;
const { x: X, z: Z } = TEMPLATE_ARRIVAL_SPAWN[WORLD];
const st = () => useGameStore.getState();
const near = (value: number, digits = 3) => expect.closeTo(value, digits);

/** a world made of these pieces, everything in it given from where he arrives */
function land(...pieces: THREE.Object3D[]): void {
  const root = new THREE.Group().add(...pieces);
  root.position.set(X, FLOOR, Z);
  mountGround(WORLD, root);
}
const field = () => plate(0, 0, 0, 40);
/** `metres` on foot from (x, z) along (dx, dz), his feet `up` off the ground wherever he is: where he ends, and how high
 *  the ground is there */
function walk(x: number, z: number, dx: number, dz: number, metres: number, up = 0): { x: number; z: number; y: number } {
  const step = 0.07 / Math.hypot(dx, dz);
  let nx = X + x, nz = Z + z;
  for (let gone = 0; gone < metres; gone += 0.07) {
    ({ nx, nz } = collide(st(), false, { x: nx, y: destinationGroundY(nx, nz) + up, z: nz }, nx + dx * step, nz + dz * step));
  }
  return { x: nx - X, z: nz - Z, y: destinationGroundY(nx, nz) - FLOOR };
}

beforeEach(() => useGameStore.setState({ destination: WORLD, buildings: [], nodes: [] }));
afterEach(() => {
  unmountGround();
  useGameStore.setState({ destination: null });
});

describe('what stands in the landscape of a visited world', () => {
  it('stops whoever walks into it, and lets him slide along: he was lifted up onto the top of it', () => {
    // a wall 0.6 m thick, and so between two of the points the valley is worked out at: that does not end at it
    land(field(), block(9.6, 0, 0.3, 12, 5));
    expect(visitedValley(WORLD)!.holds(X + 9.6, Z)).toBe(true);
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

  it('lets him down off an edge, but not where there is no room for him at its foot', () => {
    /** Level land to the east as far as `edge`, and 3 m below it a ledge that ends at 12 m. A slope leads down to that in
     *  the south, so that it is part of the valley, whose border runs along at 11.15 m. */
    const terrace = (edge: number) => land(
      slope(-40, edge, -40, 10, 0), slope(-40, 4, 10, 40, 0), slope(4, 12, 10, 20, 0, -3), slope(edge, 12, -10, 10, -3),
    );
    terrace(10.5);
    expect(walk(0, 0, 1, 0, 14)).toEqual({ x: near(11.15, 1), z: near(0), y: near(-3) });
    terrace(10.8);
    expect(walk(0, 0, 1, 0, 14)).toEqual({ x: near(10.8, 0), z: near(0), y: near(0) });
  });

  it('holds nobody whose feet are still far below: he comes up to the ground some frames after it is laid', () => {
    land(field());
    expect(collide(st(), false, { x: X, y: 0, z: Z }, X + 0.1, Z)).toEqual({ nx: X + 0.1, nz: Z });
  });

  it('is let be at a challenge ground, where one gets up onto things by walking at them', () => {
    const { id, origin } = WORLD_DESTINATION_BY_ID['challenge-1'];
    mountGround(id, new THREE.Group().add(plate(origin.x, 0, origin.z, 40), block(origin.x + 3, origin.z, 2, 12, 5)));
    useGameStore.setState({ destination: id });
    expect(collide(st(), false, { x: origin.x + 0.6, y: 0, z: origin.z }, origin.x + 1.1, origin.z)).toEqual({ nx: origin.x + 1.1, nz: origin.z });
  });
});

describe('the ground under his feet there', () => {
  const EYE = 1.6;
  const floorAt = (x: number, z: number) => floorUnder(st(), new THREE.Vector3(X + x, FLOOR + EYE, Z + z), false, EYE) - FLOOR;

  it('goes over a crack no wider than his shoulders reach, and down into anything wider', () => {
    /** two pieces of land with so much between them, and the depths under it */
    const cracked = (wide: number) => land(slope(-20, -wide / 2, -20, 20, 0), slope(wide / 2, 20, -20, 20, 0.2), slope(-20, 20, -20, 20, -2.3));
    cracked(PLAYER_RADIUS);
    for (const x of [-0.22, -0.1, 0, 0.22]) expect(floorAt(x, 3)).toBeCloseTo(0, 5); // as high as the lower of its edges
    cracked(3);
    expect(floorAt(0, 3)).toBeCloseTo(-2.3, 5);
  });

  it('is not the top of the walls to either side of him', () => {
    land(field(), block(-0.6, 0, 0.2, 5, 3), block(0.6, 0, 0.2, 5, 3));
    expect(floorAt(0, 0)).toBeCloseTo(0, 5);
  });
});
