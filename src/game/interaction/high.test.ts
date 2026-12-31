// What stands up on something else, or on raised land, is offered to whoever looks at it there.
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { slope } from '@/testing/ground';
import { layHomeGround } from '../ground';
import { horses, registerHorse } from '../riding';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding, ResourceNodeState } from '../types';
import { findTarget } from './findTarget';

const AT = { x: 150, z: 150 };
const piece = (id: string, type: string, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, ...AT, y: 0, rot: 0, built: 1, world: null, ...more });
/** what is offered to somebody who stands with their eyes `eyes` high, 2.4 m before it, and looks at a spot `up` high of it */
function offered(up: number, eyes = 1.6) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(AT.x, eyes, AT.z + 2.4);
  camera.lookAt(AT.x, up, AT.z);
  camera.updateMatrixWorld(true);
  const t = findTarget({ camera, pos: { current: camera.position.clone() } }, game());
  return t && `${t.kind} ${t.id}`;
}
const stand = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings });

beforeEach(() => {
  begin({ nodes: [], buildings: [], villagers: [], companionRecruited: false, falconTamed: true });
  return () => layHomeGround(null);
});

describe('what stands high up', () => {
  // (the spot of it that one looks at, by how it is offered)
  it.each([['door', 'gate', 1.4], ['window', 'gate', 0.5], ['warcart', 'push_cart', 1.6], ['cannon', 'cannon', 1]] as const)('%s: is offered there, and not down on the ground', (type, kind, up) => {
    stand(piece('it', type, { y: 7 }));
    expect([offered(7 + up, 8.6)?.startsWith(kind) || offered(7 + up, 8.6) === 'man_engine it', offered(up)]).toEqual([true, null]);
    stand(piece('it', type));
    expect(offered(up)).not.toBeNull();
  });

  it('a site: the one that is looked at, of two that stand one on the other', () => {
    stand(piece('lower', 'mc006', { built: 0 }), piece('upper', 'mc006', { built: 0, y: 5.28 }));
    expect([offered(1), offered(6.6), offered(6.6, 6.9)]).toEqual(['construct lower', 'construct upper', 'construct upper']);
  });

  it('a horse, a tree and a rock on raised land', () => {
    layHomeGround(new THREE.Group().add(slope(AT.x - 20, AT.x + 20, AT.z - 20, AT.z + 20, 6)));
    for (const id of Object.keys(horses)) delete horses[id];
    registerHorse('h', 'x', AT.x, AT.z);
    expect([offered(7.1, 7.6), offered(1.1)]).toEqual(['horse h', null]);
    delete horses.h;
    for (const kind of ['tree', 'rock'] as const) {
      useGameStore.setState({ nodes: [{ id: 'n', kind, ...AT, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null } as ResourceNodeState] });
      expect([offered(7, 7.6), offered(1)], kind).toEqual([`${kind} n`, null]);
    }
  });
});
