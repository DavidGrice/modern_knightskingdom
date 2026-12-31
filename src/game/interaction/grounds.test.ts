// The boundary stone of a resource ground sells its deed where one sees it stand.
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { GROUNDS, stoneOf } from '../data/grounds';
import { MAX_LAND_TIER } from '../data/landTiers';
import { findTarget } from './findTarget';

/** what is offered to somebody who looks at (x, z) from so far off */
function offered({ x, z }: { x: number; z: number }, dx: number, dz: number) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x + dx, 1.6, z + dz);
  camera.lookAt(x, 1.2, z);
  camera.updateMatrixWorld(true);
  const t = findTarget({ camera, pos: { current: camera.position.clone() } }, game());
  return t && [t.kind, t.id, t.actionable];
}

beforeEach(() => { begin({ nodes: [], buildings: [], villagers: [], companionRecruited: false, falconTamed: true, landTier: 0, inventory: { gold: 9999 } }); });

describe('the stone at the gate of a ground', () => {
  it.each(GROUNDS.map(({ id }) => id))('is used where it stands, from all round it: %s', (id) => {
    const ground = GROUNDS.find((g) => g.id === id)!, stone = stoneOf(ground), sells = ground.tier === 1; // (the next deed, and not the one after it)
    for (const [dx, dz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) expect(offered(stone, dx, dz)).toEqual(['buy_ground', id, sells]);
    expect(offered(stone, 6, 0)).toBeNull();
  });

  it('says whose it is once they have the deed, and is nowhere else along the fence', () => {
    game().buyLand();
    const quarry = GROUNDS.find(({ id }) => id === 'quarry')!, stone = stoneOf(quarry);
    expect([game().landTier, offered(stone, 1.5, 0)]).toEqual([1, ['buy_ground', 'quarry', false]]);
    expect(offered({ x: quarry.x, z: quarry.z - quarry.halfZ }, 0, -1.5)).toBeNull();
    expect(GROUNDS.every(({ tier }) => tier <= MAX_LAND_TIER)).toBe(true);
  });
});
