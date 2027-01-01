// The doors and windows among the original's bricks open and shut as the Barred Door and the Window do.
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { findTarget } from './interaction/findTarget';
import { collide } from './playerPhysics/collide';
import { useGameStore } from './store/gameStore';
import { standsOpen } from './types';

const AT = { x: 150, z: 150 }, DOOR = 'gen_12_l407100';
const put = (type: string) => useGameStore.setState({ buildings: [{ id: 'it', type, ...AT, y: 0, rot: 0, built: 1, world: null }] });
const open = () => standsOpen(game().buildings[0], game().gateOpen);
/** whether somebody walks through it who starts before the middle of what it leaves free */
const through = () => {
  let x = AT.x - 0.05, z = AT.z + 2;
  for (let i = 0; i < 60; i++) ({ nx: x, nz: z } = collide(game(), false, { x, y: 0, z }, x, z - 0.08));
  return z < AT.z - 1;
};
const offered = () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(AT.x, 1.6, AT.z + 2);
  camera.lookAt(AT.x, 0.6, AT.z);
  camera.updateMatrixWorld(true);
  return findTarget({ camera, pos: { current: camera.position.clone() } }, game())?.label;
};

beforeEach(() => begin({ nodes: [], buildings: [], villagers: [], companionRecruited: false, falconTamed: true, gateOpen: {} }));

describe('a door among the bricks', () => {
  it('is shut, as it always stood, until somebody opens it', () => {
    put(DOOR);
    expect([open(), through(), offered()]).toEqual([false, false, 'Open the door']);
    game().toggleGate('it');
    expect([open(), through(), offered(), game().notifications.at(-1)!.text]).toEqual([true, true, 'Close the door', 'You open the door.']);
    game().toggleGate('it');
    expect([open(), through()]).toEqual([false, false]);
  });
  it.each(['gen_14_l453201', 'gen_16_l453202'])('and so are the windows: %s', (type) => {
    put(type);
    expect(offered()).toBe('Open the window');
    game().toggleGate('it');
    expect([open(), offered()]).toEqual([true, 'Close the window']);
  });
  it('while those that have a name stand open at first', () => {
    for (const type of ['door', 'window', 'gate']) { put(type); expect(open(), type).toBe(true); }
  });
});
