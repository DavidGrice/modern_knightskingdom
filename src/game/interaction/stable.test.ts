import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { ownToWorld, wrapAngle } from '@/lib/math';
import { STABLE_DOOR } from '../data/farmBuilds';
import { goToStall, stallOf } from '../stalls';
import { playerState } from '../playerState';
import { horses, mountHorse, registerHorse, resetRiding, ridingState, stabledHorses } from '../riding';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig, PlacedBuilding } from '../types';
import { findTarget } from './findTarget';
import { performAction } from './performAction';

// The stable and the horses in it: what is offered to whoever stands before them, and what comes of it.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const STABLE: PlacedBuilding = { id: 's1', type: 'stable', x: 150, y: 0, z: 150, rot: 1 };
/** a spot by the stable's own x and z, its front along +z */
const by = (u: number, v: number) => ownToWorld({ ...STABLE, turn: Math.PI / 2 }, u, v);

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], buildings: [STABLE], companionRecruited: false, falconTamed: true, notify: vi.fn() } as never);
  resetRiding();
  stabledHorses.ids = [];
  stabledHorses.assigned = {};
  playerState.pendingTeleport = null;
  for (const id of ['a', 'b']) {
    delete horses[id];
    registerHorse(id, 'l7339200', -50, 8);
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  resetRiding();
  stabledHorses.ids = [];
  stabledHorses.assigned = {};
  playerState.pendingTeleport = null;
  for (const id of ['a', 'b']) delete horses[id];
});

/** somebody at `from` who looks at `to`, `up` over the ground */
function player(from: { x: number; z: number }, to: { x: number; z: number }, up = 1.2) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(from.x, 1.6, from.z);
  camera.lookAt(to.x, up, to.z);
  camera.updateMatrixWorld(true);
  return { grounded: { current: true }, talkCooldown: { current: 0 }, vel: { current: new THREE.Vector3() }, yaw: { current: 0 }, camera, pos: { current: camera.position.clone() } };
}
const offered = (p: ReturnType<typeof player>) => findTarget({ camera: p.camera, pos: p.pos }, game());
/** both horses are in their stalls */
const stabled = () => {
  stabledHorses.ids = ['a', 'b'];
  for (const id of stabledHorses.ids) goToStall(horses[id], stallOf(id, game())!, 1);
};

describe('before the stable', () => {
  it('whoever looks at a horse in its stall is offered that horse, and at the door the way in', () => {
    stabled();
    for (const [id, u] of [['a', -0.525], ['b', 1.575]] as const) for (const up of [1.2, 1.7, 2.2]) {
      expect(offered(player(by(u, 3.2), by(u, 1.2), up)), `${id} ${up}`).toMatchObject({ kind: 'horse', id });
    }
    for (const u of [STABLE_DOOR.x, STABLE_DOOR.x - 0.6]) expect(offered(player(by(u, 3.2), by(STABLE_DOOR.x, STABLE_DOOR.z)))).toMatchObject({ kind: 'interior_enter', id: 's1' });
  });

  it('the way in is offered from as far as any door, at whatever size it was set down', () => {
    for (const far of [0.6, 2, 3.3]) expect(offered(player(by(STABLE_DOOR.x, STABLE_DOOR.z + far), by(STABLE_DOOR.x, STABLE_DOOR.z))), `${far}`).toMatchObject({ kind: 'interior_enter' });
    useGameStore.setState({ buildings: [{ ...STABLE, scale: 2 }] });
    const [u, v] = [STABLE_DOOR.x * 2, STABLE_DOOR.z * 2];
    for (const far of [0.6, 2, 3.3]) expect(offered(player(by(u, v + far), by(u, v), 2.2)), `twice as large, ${far}`).toMatchObject({ kind: 'interior_enter' });
  });

  it('a horse is not offered through a wall, nor one that a defender is out with', () => {
    stabled();
    for (const [u, v] of [[3.7, 0], [-3.6, 0], [-0.5, -3.5], [1.5, -3.5]]) for (const { id, x, z } of [horses.a, horses.b]) {
      expect(offered(player(by(u, v), { x, z }))?.kind, `${id} from ${u}, ${v}`).not.toBe('horse');
    }
    stabledHorses.assigned = { v1: 'a' };
    expect(offered(player(by(-0.5, 3.2), by(-0.5, 1.2)))).toMatchObject({ kind: 'interior_enter' });
  });

  it('with no horse in it, the way in is offered wherever they look at it', () => {
    for (const u of [STABLE_DOOR.x, -0.5, 1.5]) expect(offered(player(by(u, 3), by(u, 1)))).toMatchObject({ kind: 'interior_enter', id: 's1' });
  });
});

describe('a horse of the stable', () => {
  it('is mounted where one stands, or before the stable by whoever stood in the stall', () => {
    stabled();
    const outside = player(by(-0.5, 3.2), by(-0.5, 1.2));
    performAction(outside, offered(outside)!, game());
    expect([ridingState.horseId, playerState.pendingTeleport]).toEqual(['a', null]);
    // (and whichever horse it is that they get on)
    for (const id of ['a', 'wild']) {
      resetRiding();
      registerHorse('wild', 'l7339200', 150, 150);
      const within = player(by(-0.5, 0.9), by(-0.5, 0));
      performAction(within, { id, kind: 'horse', duration: 0, actionable: true, label: '' }, game());
      const { x, z, yaw } = playerState.pendingTeleport!, out = by(-0.525, 4.66);
      expect([ridingState.horseId, x, z]).toEqual([id, expect.closeTo(out.x, 1), expect.closeTo(out.z, 1)]);
      // (the front of the stable is to the east as it stands here: so they look, away from it)
      expect(wrapAngle(yaw! + Math.PI / 2)).toBeCloseTo(0, 6);
      playerState.pendingTeleport = null;
    }
    delete horses.wild;
  });

  it('goes to its stall when its rider gets off by the stable, the first time and every other, and stays where they left it elsewhere', () => {
    const ride = (id: string, u: number, v: number) => {
      mountHorse(id);
      performAction(player(by(u, v), by(u, 0)), { id, kind: 'dismount', duration: 0, actionable: true, label: '' }, game());
    };
    ride('a', 0, 5);
    expect(stabledHorses.ids).toEqual(['a']);
    expect(stallOf('a', game())).not.toBeNull();
    ride('a', 0, 40);
    expect([horses.a.mounted, stallOf('a', game())]).toEqual([false, null]);
    ride('a', 4, -3);
    expect(stabledHorses.ids).toEqual(['a']);
    expect(stallOf('a', game())).not.toBeNull();
    expect(game().notify).toHaveBeenCalledTimes(1); // (it is told once that it is stabled)
  });

  it('goes to its stall, too, when a defender has had it, and is nobody\'s any more when he lays down his arms', () => {
    stabled();
    horses.a.out = true; // (the player left it in the far meadow)
    game().setDefenderMount('v1', 'a');
    expect(horses.a.out).toBe(false);
    useGameStore.setState({ villagers: [{ id: 'v1', name: 'Wat', job: 'defender' }] });
    game().assignJob('v1', 'idle');
    expect([game().villagers[0].job, stabledHorses.assigned]).toEqual(['idle', {}]);
    // ...and is not given to him from under the player
    mountHorse('b');
    game().setDefenderMount('v1', 'b');
    expect(stabledHorses.assigned).toEqual({});
  });
});
