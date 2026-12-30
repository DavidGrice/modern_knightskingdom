import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { layHomeGround, mountGround, unmountGround } from '@/game/ground';
import { EDGE, FACE } from '@/game/brickwork/arena';
import { INTERIORS, pocketFor, WALLS_OUT } from '@/game/data/interiors';
import { ARENA_ORIGIN } from '@/game/data/worlds';
import { leaveEngine, manEngine } from '@/game/crew';
import { engineAt } from '@/game/engines';
import { firstMet, roomFor } from '@/game/solidGeometry';
import { solidsIn } from '@/game/solids';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding } from '@/game/types';
import { plate } from '@/testing/ground';
import { placeCamera } from './cameraRig';

/** where the chase camera is, for a player who stands at the foot of a slope of 30 degrees that rises to the east behind
 *  him, and looks west and `down` (radians) */
function behind(x: number, y: number, z: number, down: number): THREE.Vector3 {
  const camera = new THREE.PerspectiveCamera();
  placeCamera(useGameStore.getState(), camera, { current: new THREE.Vector3(x, y + 1.7, z) }, { current: Math.PI / 2 }, { current: down }, 1);
  return camera.position;
}
const RISE = Math.tan(Math.PI / 6);

describe('the chase camera', () => {
  afterEach(() => { layHomeGround(null); unmountGround(); });

  it.each([['at home', null, 0, 0, 0], ['in another world', 'template-08', 3100, 12, 1000]] as const)('stays above the hillside behind the player: %s', (_, destination, x, y, z) => {
    useGameStore.setState({ cameraMode: 'third', destination });
    const slope = plate(x, y, z, 40, RISE);
    if (destination) mountGround(destination, slope); else layHomeGround(slope);
    for (const pitch of [0.4, 0, -0.4]) { // looking up at the sky, ahead, and down
      const at = behind(x, y, z, pitch), ground = y + (at.x - x) * RISE;
      expect(at.x - x).toBeGreaterThan(3);
      expect(at.y - ground).toBeGreaterThan(0.349);
    }
    expect(behind(x, y, z, 0.4).y - y).toBeCloseTo((behind(x, y, z, 0.4).x - x) * RISE + 0.35, 3); // (it would be under it)
  });

  it('is nowhere near the clouds while the ground of the world he goes to is not there yet', () => {
    useGameStore.setState({ cameraMode: 'third', destination: 'template-08' });
    mountGround('template-04', plate(3100, 60, 1000, 40)); // the ground of the one he left, as if it reached to there
    expect(behind(3100, 0, 1000, 0).y).toBeLessThan(4);
  });
});

describe('what is behind the player', () => {
  const wall = (id: string, x: number, z: number, rot: PlacedBuilding['rot']): PlacedBuilding => ({ id, type: 'stonewall', x, z, rot, built: 1 });
  const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1);
  /** where the camera is after `dt` seconds, for a player at (x, z) */
  const look = (x: number, z: number, yaw: number, pitch = 0, dt = 1): THREE.Vector3 => {
    placeCamera(useGameStore.getState(), camera, { current: new THREE.Vector3(x, 1.6, z) }, { current: yaw }, { current: pitch }, dt);
    return camera.position;
  };
  beforeEach(() => { useGameStore.setState({ cameraMode: 'third', destination: null, interior: null, buildings: [], keep: null }); });
  afterEach(() => { useGameStore.setState({ interior: null, buildings: [] }); });

  it('keeps it within the arena, whichever part of its wall is behind them', () => {
    useGameStore.setState({ destination: 'arena' });
    const { x, z } = ARENA_ORIGIN, wall = solidsIn('arena');
    for (let i = 0; i < 90; i++) {
      const round = i / 90 * 2 * Math.PI, [px, pz] = [x + Math.sin(round) * (EDGE - 1), z + Math.cos(round) * (EDGE - 1)];
      const { x: cx, y: cy, z: cz } = look(px, pz, round);
      expect([i, firstMet(wall, px, 1.6, pz, cx - px, cy - 1.6, cz - pz)]).toEqual([i, Infinity]);
      const far = Math.hypot(cx - x, cz - z);
      expect([i, far > EDGE - 1, far < FACE]).toEqual([i, true, true]); // (they look inwards, so it is behind them)
    }
  });

  it('keeps the camera on their side of a wall, and lets it go back by and by when the wall is gone', () => {
    const free = look(0, 0, Math.PI / 2).x;
    expect(free).toBeCloseTo(4.6, 3);
    useGameStore.setState({ buildings: [wall('w', 2, 0, 1)] });
    const near = look(0, 0, Math.PI / 2, 0, 1 / 60).x, stone = firstMet(solidsIn(null), 0, 1.4, 0, 4, 0.7, 0) * 4;
    expect(stone).toBeLessThan(2.1);
    expect(near).toBeGreaterThan(stone - 0.4);
    expect(near).toBeLessThan(stone - 0.2);
    useGameStore.setState({ buildings: [] });
    const back = [1, 2, 3].map(() => look(0, 0, Math.PI / 2, 0, 0.1).x);
    expect(back[0]).toBeGreaterThan(near);
    expect(back[0]).toBeLessThan(free - 1);
    expect(back[2]).toBeGreaterThan(back[1]);
    expect(look(0, 0, Math.PI / 2).x).toBeCloseTo(free, 6);
  });

  it('never cuts into a wall with the edge of the picture, wherever they stand by one and whichever way they look', () => {
    useGameStore.setState({ buildings: [wall('a', 0, 0, 0), wall('b', 4, 2, 1)] });
    const solids = solidsIn(null), cut: number[][] = [];
    let looked = 0;
    for (let x = -4; x <= 6; x += 0.5) for (let z = -3; z <= 5; z += 0.5) {
      if (!roomFor(solids, [], x, z, { r: 0.38, low: 0.55, high: 1.8 })) continue;
      for (let i = 0; i < 16; i++) for (const pitch of [-0.5, 0, 0.5]) {
        look(x, z, i * Math.PI / 8, pitch);
        camera.updateMatrixWorld();
        looked++;
        for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
          const at = new THREE.Vector3(u, v, -1).unproject(camera);
          if (firstMet(solids, at.x, at.y, at.z, 0, 0, 0) === 0) cut.push([x, z, i, pitch]);
        }
      }
    }
    expect(looked).toBeGreaterThan(10_000);
    expect(cut).toEqual([]);
  });

  it('keeps it in the room they are in', () => {
    const house: PlacedBuilding = { id: 'house', type: 'storehouse', x: 0, z: 0, rot: 0, built: 1 };
    useGameStore.setState({ buildings: [house], interior: 'house' });
    const { x, z } = pocketFor(house.type, house.id), { halfX, halfZ, height } = INTERIORS.storehouse;
    for (const [dx, dz] of [[0, 0], [1, 2], [-1, -2]]) for (let i = 0; i < 16; i++) for (const pitch of [-0.9, 0, 0.5]) {
      const at = look(x + dx, z + dz, i * Math.PI / 8, pitch);
      expect(Math.abs(at.x - x)).toBeLessThan(halfX + WALLS_OUT);
      expect(Math.abs(at.z - z)).toBeLessThan(halfZ + WALLS_OUT);
      expect(at.y).toBeLessThan(height);
    }
  });

  it('is not the engine they are at', () => {
    const engine: PlacedBuilding = { id: 'e', type: 'oc4806b2', x: 0, z: 0, rot: 0, built: 1 };
    useGameStore.setState({ buildings: [engine] });
    engineAt(engine);
    expect(look(0, 0, Math.PI / 2).x).toBeLessThan(4);
    manEngine(engine.id, { x: 0, y: 0, z: 0, grounded: true });
    expect(look(0, 0, Math.PI / 2).x).toBeCloseTo(4.6, 3);
    leaveEngine();
  });
});
