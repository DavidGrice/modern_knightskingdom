// Coming out of a building one had gone into.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { ownToWorld, wrapAngle } from '@/lib/math';
import { sizeFor, spotOnPiece, standsAt } from './data/buildables';
import { STABLE_DOOR } from './data/farmBuilds';
import { INTERIORS } from './data/interiors';
import { JAILS } from './data/jails';
import { lookOf } from './data/fronts';
import { yawTo } from './facing';
import { frameOf } from './playerPhysics/body';
import { playerState } from './playerState';
import { roomFor } from './solidGeometry';
import { solidsIn } from './solids';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig, PlacedBuilding } from './types';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const piece = (type: string, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id: type, type, x: 10, y: 0, z: -10, rot: 0, built: 1, world: null, ...over });
/** where somebody comes out who goes into the first of these */
const comesOut = (...buildings: PlacedBuilding[]) => {
  useGameStore.setState({ buildings });
  game().enterInterior(buildings[0].id);
  expect(game().interior).toBe(buildings[0].id);
  game().exitInterior();
  return playerState.pendingTeleport as { x: number; z: number; yaw: number };
};

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], notify: vi.fn() } as never);
});

describe('whoever leaves a building', () => {
  it('stands before its door, however it is turned, and looks away from it', () => {
    for (const rot of [0, 1, 2, 3] as const) for (const [type, u, v] of [
      ['stable', STABLE_DOOR.x, STABLE_DOOR.z + 1], ['storehouse', 0, sizeFor('storehouse', 0)[1] / 2 + 1], ['tower', 0, sizeFor('tower', 0)[1] / 2 + 1],
    ] as const) {
      const b = piece(type, { rot }), out = comesOut(b), at = ownToWorld({ ...standsAt(b) }, u, v);
      expect(out, `${type} ${rot}`).toMatchObject({ x: expect.closeTo(at.x, 5), z: expect.closeTo(at.z, 5) });
      expect(Math.abs(wrapAngle(yawTo(out, ownToWorld(standsAt(b), u, 0)) - out.yaw))).toBeCloseTo(Math.PI, 5);
    }
    // ...and where prisoners are led in at a jail
    for (const rot of [0, 1, 2, 3] as const) for (const [type, { before }] of Object.entries(JAILS)) {
      const b = piece(type, { rot }), out = comesOut(b), door = spotOnPiece(standsAt(b), before.at(-1)!);
      expect(Math.hypot(out.x - door.x, out.z - door.z), `${type} ${rot}`).toBeLessThan(1);
    }
    // (a tower looks out of the castle, and its door is to the yard)
    expect(wrapAngle(comesOut(piece('tower')).yaw - lookOf('tower', 0) - Math.PI)).toBeCloseTo(0, 5);
  });

  it('comes out at another side of it, if something stands before its door', () => {
    const { r, step, tall } = frameOf(false);
    for (const type of Object.keys(INTERIORS).filter((id) => id !== 'keep')) for (const rot of [0, 1] as const) {
      const b = piece(type, { rot }), free = comesOut(b), wall = piece('palisade', { x: free.x, z: free.z, rot });
      const out = comesOut(b, wall);
      expect(Math.hypot(out.x - free.x, out.z - free.z), type).toBeGreaterThan(1);
      expect(roomFor(solidsIn(null), [], out.x, out.z, { r, low: step, high: tall }), type).toBe(true);
    }
  });

  it('is in the yard of his keep, and by where it stood if a building is gone', () => {
    expect(comesOut(piece('keep'))).toEqual({ x: 10, z: -4, yaw: 0 });
    useGameStore.setState({ buildings: [piece('stable')] });
    game().enterInterior('stable');
    useGameStore.setState({ buildings: [] });
    game().exitInterior();
    expect(playerState.pendingTeleport).toEqual({ x: 10, z: -4, yaw: 0 });
  });
});
