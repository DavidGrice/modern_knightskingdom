// The scribe's house: the chronicle is read there, and more of it is kept while it stands.
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { REMEMBERED } from './chronicle';
import { worldEnv } from './env';
import { findTarget } from './interaction/findTarget';
import { performAction } from './interaction/performAction';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding } from './types';

const HOUSE: PlacedBuilding = { id: 's1', type: 'scribes_house', x: 60, z: 60, rot: 0, built: 1 };

afterEach(() => { vi.restoreAllMocks(); worldEnv.dayCount = 0; });

it("opens the chronicle to whoever stands in it before the desk, and keeps more than forty things that happened", () => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], villagers: [], buildings: [HOUSE], chronicle: [] });
  const camera = new THREE.PerspectiveCamera(), pos = { current: new THREE.Vector3(HOUSE.x, 1.6, HOUSE.z + 1.2) };
  camera.position.copy(pos.current);
  camera.lookAt(HOUSE.x, 1, HOUSE.z - 0.7);
  camera.updateMatrixWorld();
  const target = findTarget({ camera, pos }, game());
  expect(target).toMatchObject({ kind: 'lore', actionable: true, label: 'Read your chronicle' });
  performAction({ pos, grounded: { current: true }, talkCooldown: { current: 0 }, vel: { current: new THREE.Vector3() }, yaw: { current: 0 } }, target!, game());
  expect([game().panel, game().lorePage]).toEqual(['chronicle', 'late']);

  const happens = (many: number) => { for (let i = 0; i < many; i++) { worldEnv.dayCount++; game().recordEvent('raidWon'); } };
  happens(REMEMBERED + 10);
  expect(game().chronicle).toHaveLength(REMEMBERED + 10);
  useGameStore.setState({ buildings: [] });
  happens(3);
  expect(game().chronicle).toHaveLength(REMEMBERED + 10);
});
