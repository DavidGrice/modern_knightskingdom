// The open country on the map: what lies round the player, wherever they are in it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pieceOf } from '@/lib/land';
import { begin, game } from '@/testing/session';
import { BRIDGE } from '../realm/country';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import { mapHere, wholeOf } from './atlas';
import { marksHere } from './marks';

beforeEach(() => { begin({ nodes: [], buildings: [], villagers: [] }); });
afterEach(() => { Object.assign(playerState, { x: 0, z: 0 }); begin(); });
const kindAt = (x: number, z: number) => pieceOf(mapHere(game(), 'far').land, { minX: x - 20, maxX: x + 20, minZ: z - 20, maxZ: z + 20 }).kindAt(x, z);

describe('the map out in the open country', () => {
  it('has its river, its shore and the sea, its woods and its roads', () => {
    Object.assign(playerState, { x: BRIDGE.x, z: BRIDGE.z });
    expect([kindAt(324, 0), kindAt(BRIDGE.x + 60, BRIDGE.z + 40)]).toEqual(['water', 'grass']);
    expect(mapHere(game()).land.trees.length).toBeGreaterThan(50);
    expect(mapHere(game()).land.ways.some(({ line }) => line.some(([x, z]) => Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < 15))).toBe(true);
    Object.assign(playerState, { x: -2150, z: 300 });
    expect(kindAt(-2400, 300)).toBe('water');
  });

  it('stays the very same for whoever goes a few steps, and the large one shows all of it', () => {
    Object.assign(playerState, { x: 480, z: 320 });
    const map = mapHere(game()), { land } = map;
    playerState.x += 30;
    expect(mapHere(game()).land).toBe(land);
    const { minX, maxX, minZ, maxZ } = wholeOf(map, null);
    expect([minX < 480 - 200, maxX > 510 + 200, minZ < 320 - 200, maxZ > 320 + 200]).toEqual([true, true, true, true]);
    playerState.x += 300;
    expect(mapHere(game()).land).not.toBe(land);
    Object.assign(playerState, { x: 0, z: 0 });
    expect(wholeOf(mapHere(game()), null)).toEqual({ minX: -200, maxX: 200, minZ: -200, maxZ: 200 });
  });

  it('names the signposts and the gates that are near, but not at home, where there is one of its own', () => {
    const called = (x: number, z: number) => marksHere(useGameStore.getState(), { x, z, reach: 160 }).flatMap(({ called: it }) => (it ? [it.name] : []));
    expect(called(300, 0)).toEqual(expect.arrayContaining(['Challenge Ground I', 'Challenge Ground II']));
    expect(called(1000, 150)).toEqual(expect.arrayContaining(['To the Tourney Grounds', 'Challenge Ground VI']));
    expect(called(0, 0).filter((name) => /^To the|^Challenge/.test(name))).toEqual([]);
  });
});
