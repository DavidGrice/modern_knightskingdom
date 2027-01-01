// By the gate of the castle on Richard's first challenge ground: what the player has begun to build there is worked, and
// the bridge and the gate are for whoever does not look at it.
import * as THREE from 'three';
import { beforeEach, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { CAMPAIGN, CAMPAIGN_BEATS } from '../data/campaign';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding } from '../types';
import { findTarget } from './findTarget';

const GROUND = 'challenge-1', { origin } = WORLD_DESTINATION_BY_ID[GROUND], bridge = CAMPAIGN[GROUND].gates!.drawbridge;
const x = origin.x + bridge.x, z = origin.z + bridge.z;
const site: PlacedBuilding = { id: 'mine', type: 'stonewall', x: x + 2.5, y: 0, z, rot: 1, built: 0, world: GROUND };

/** what is offered to somebody who stands where the bridge is worked from and looks to the east, or to the west */
function offered(toEast: boolean) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, 1.6, z);
  camera.lookAt(x + (toEast ? 5 : -5), 1.4, z);
  camera.updateMatrixWorld(true);
  return findTarget({ camera, pos: { current: camera.position.clone() } }, game())!;
}

beforeEach(() => { begin({ nodes: [], buildings: [site], villagers: [], companionRecruited: false, destination: GROUND }); });

it('while the challenge waits on the bridge', () => {
  useGameStore.setState({ campaign: { [GROUND]: CAMPAIGN_BEATS[GROUND].findIndex((b) => 'wait' in b && 'act' in b.wait && b.wait.act === 'drawbridge') } });
  expect(offered(true)).toMatchObject({ id: 'mine', kind: 'construct' });
  expect(offered(false)).toMatchObject({ id: 'drawbridge', actionable: true });
});

it('while it waits on something else', () => {
  useGameStore.setState({ campaign: {} });
  expect(offered(true)).toMatchObject({ id: 'mine', kind: 'construct' });
  expect(offered(false)).toMatchObject({ id: 'castle_gate', actionable: false });
});
