// The way home from another place: only for a key that is held at a challenge ground, where a step too far from something would
// else end what one is doing there, and not at all in the worlds of the realm.
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { COURT_END, COURT_START } from '../data/cast/presence';
import { NPC_BY_ID } from '../data/npcs';
import { CAMPAIGN } from '../data/campaign';
import { worldEnv } from '../env';
import { useGameStore } from '../store/gameStore';
import { findTarget } from './findTarget';

/** what is offered to somebody who stands at (x, z) and looks along -z */
function offered(x: number, z: number) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, 1.6, z);
  camera.lookAt(x, 1.4, z - 5);
  camera.updateMatrixWorld(true);
  const t = findTarget({ camera, pos: { current: camera.position.clone() } }, game());
  return t && [t.kind, t.duration > 0];
}

beforeEach(() => {
  begin({ nodes: [], buildings: [], villagers: [], companionRecruited: false });
  worldEnv.time = (COURT_START + COURT_END) / 2;
});

describe('the way home', () => {
  it('is a key that is held, at every one of the challenge grounds', () => {
    for (const ground of Object.keys(CAMPAIGN)) {
      useGameStore.setState({ destination: ground });
      expect(offered(9e3, 9e3), ground).toEqual(['travel_return', true]);
    }
  });

  it('is not offered in an open world, near somebody of the court or far off: one walks out of it, or takes to the road', () => {
    const king = NPC_BY_ID.king;
    useGameStore.setState({ destination: king.world!, completedQuests: [king.revealAfterQuest!] });
    expect(offered(king.x, king.z + 2)).toEqual(['npc', false]);
    for (const far of [5, 200]) expect(offered(king.x + far, king.z + far)?.[0]).not.toBe('travel_return');
  });
});
