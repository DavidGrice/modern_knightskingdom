// The player goes into a house, whose room lies in a corner of the map: the foes come to its door and wait there, and strike
// nobody through a wall.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { mulberry32 } from '@/lib/rng';
import { foe, piece, ring, stood } from '@/testing/foe';
import { combatState } from '../combat/state';
import { useEnemyStore } from '../combat';
import { enterSpawnFor, INTERIORS, pocketFor } from '../data/interiors';
import { registerDefender, resetDefenders } from '../defenders';
import { nightSkeletonDirector } from '../directors/nightSkeletons';
import { worldEnv } from '../env';
import { playerState } from '../playerState';
import { solidsIn } from '../solids';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig } from '../types';
import { wayOut } from '../wayOut';
import { newRouteFrame } from './movement';

const HERO: CharacterConfig = { name: 'Indoors', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const was = { x: playerState.x, y: playerState.y, z: playerState.z }, night = worldEnv.night;
// (the rooms lie in a row, by the names of their buildings: one of the first, which is no farther off than anybody gets)
const HOUSE = piece(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].find((id) => pocketFor('tavern', id).x < 180)!, 'tavern', 10, 0), ROOM = pocketFor('tavern', HOUSE.id);
let door = { x: 0, z: 0 };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(7));
  useGameStore.getState().newGame(HERO);
  useEnemyStore.getState().clear();
  resetDefenders(new Set());
  useGameStore.setState({ nodes: [], notify: () => {}, destination: null });
  goesInto([HOUSE]);
});
afterEach(() => {
  vi.restoreAllMocks();
  newRouteFrame(Infinity);
  resetDefenders(new Set());
  useGameStore.setState({ interior: null });
  Object.assign(playerState, was);
  worldEnv.night = night;
});

/** these pieces stand, and the player is in the room of the house */
function goesInto(pieces: Parameters<typeof stood>[0], gateOpen = {}): void {
  stood(pieces, gateOpen);
  useGameStore.setState({ interior: HOUSE.id });
  Object.assign(playerState, { ...enterSpawnFor(INTERIORS.tavern, ROOM), y: 0 });
  door = wayOut(HOUSE, solidsIn(null));
}
const fromDoor = ({ x, z }: { x: number; z: number }) => Math.hypot(x - door.x, z - door.z);

describe('while the player is in a house', () => {
  it('a raider comes to its door from any side, waits there looking at it, and strikes the player once they come out', () => {
    for (const [x, z] of [[10, 20], [10, -20], [-8, 2], [28, 3]]) {
      goesInto([HOUSE]);
      const him = foe(x, z, { raid: true }), hp = combatState.hp;
      expect(him.until(30, () => fromDoor(him.mob) < 3), `${x} ${z}`).toBeLessThan(30);
      him.frames(200);
      expect([him.mob.state, him.clips.at(-1), fromDoor(him.mob) < 3.1, combatState.hp]).toEqual(['wander', 'anim_r_restpose', true, hp]);
      expect(Math.cos(him.mob.yaw - Math.atan2(him.mob.x - door.x, him.mob.z - door.z))).toBeGreaterThan(0.99);
      useGameStore.setState({ interior: null });
      Object.assign(playerState, { ...door, y: 0 });
      expect(him.until(10, () => him.mob.state === 'attack'), `${x} ${z}`).toBeLessThan(10);
    }
  });

  it('nobody goes for them through the walls of the room, however near to it, and whoever was struck brings the others to the door', () => {
    for (const over of [{ kind: 'skeleton' as const }, { ranged: true }, { kind: 'caster' as const }]) {
      const near = foe(ROOM.x, ROOM.z - INTERIORS.tavern.halfZ - 1.5, over, { alertT: 12 }), hp = combatState.hp;
      const from = fromDoor(near.mob);
      near.frames(200);
      expect([over, near.mob.swings ?? 0, combatState.hp, fromDoor(near.mob) < from - 5]).toEqual([over, 0, hp, true]);
    }
  });

  it('whoever stands guard outside is fought all the same', () => {
    registerDefender('g1', door.x + 9, 0, door.z);
    const him = foe(door.x + 1, door.z + 1, { raid: true });
    expect(him.until(15, () => him.mob.state === 'attack')).toBeLessThan(15);
    expect(Math.hypot(him.mob.x - door.x - 9, him.mob.z - door.z)).toBeLessThan(2);
  });

  it('raiders shut out by a wall round the house batter their way to it', () => {
    goesInto([HOUSE, ...ring('palisade', 10, 0, 12, { gate: true })], { gate: false });
    const him = foe(10, 30, { raid: true });
    expect(him.until(60, () => him.mob.state === 'attack')).toBeLessThan(60);
    expect(him.frame.path.current.struck?.buildingId).toBe('gate');
  });

  it('skeletons rise round the house, and not round its room', () => {
    worldEnv.night = 1;
    const at: number[][] = [];
    for (let i = 0; i < 40; i++) nightSkeletonDirector(useGameStore.getState(), [], (_, x, z) => { at.push([x, z]); }, { current: 0 });
    expect([at.length, at.every(([x, z]) => Math.hypot(x - door.x, z - door.z) < 38.1)]).toEqual([40, true]);
  });
});
