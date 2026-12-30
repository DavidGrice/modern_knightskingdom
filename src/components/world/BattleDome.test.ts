import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);

import { PLATE } from '@/game/brickwork/floors';
import { useEnemyStore } from '@/game/combat';
import { NPC_BY_ID } from '@/game/data/npcs';
import { BATTLE_DOME, STORM_WORLD } from '@/game/data/world';
import { yawTo } from '@/game/facing';
import { destinationGroundY, mountGround, unmountGround } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import { wrapAngle } from '@/lib/math';
import { plate } from '@/testing/ground';
import { rowsOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import BattleDome from './BattleDome';

let mounted: Mounted | null = null;
beforeEach(async () => {
  useGameStore.setState({ destination: STORM_WORLD });
  mountGround(STORM_WORLD, plate(BATTLE_DOME.x, 15, BATTLE_DOME.z, 60));
  mounted = await mountScene(createElement(BattleDome));
  mounted.scene.updateMatrixWorld(true);
});
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  unmountGround();
  useEnemyStore.getState().clear();
});

describe("Storm's Battle Dome", () => {
  it('has its sand a hair under the floor they fight on, and over the ground', () => {
    const batches: THREE.InstancedMesh[] = [];
    mounted!.scene.traverse((o) => { if (o instanceof THREE.InstancedMesh) batches.push(o); });
    const plates = batches.flatMap((batch) => rowsOf(batch).map(([x, y, z]) => new THREE.Vector3(x, y, z).applyMatrix4(batch.matrixWorld)));
    expect(plates.length).toBeGreaterThan(40);
    for (const { x, y, z } of plates) {
      expect(Math.hypot(x - BATTLE_DOME.x, z - BATTLE_DOME.z)).toBeLessThan(BATTLE_DOME.radius + 0.4);
      expect(y + PLATE).toBeLessThan(destinationGroundY(x, z));
      expect(y + PLATE).toBeGreaterThan(15);
    }
  });

  it('has a courtier at the stand who looks at the middle of the ring, and after the player while there is a duel', async () => {
    const courtier = mounted!.scene.getObjectByName('A courtier')!;
    const at = courtier.getWorldPosition(new THREE.Vector3());
    /** how far he looks past `to`, in degrees (his face is on +z) */
    const past = (to: { x: number; z: number }) => {
      courtier.updateWorldMatrix(true, false);
      const way = new THREE.Vector3(0, 0, 1).transformDirection(courtier.matrixWorld);
      return Math.abs(THREE.MathUtils.radToDeg(wrapAngle(Math.atan2(-way.x, -way.z) - yawTo(at, to))));
    };
    Object.assign(playerState, { x: BATTLE_DOME.x + 6, z: BATTLE_DOME.z + 5 });
    await mounted!.frames(120);
    expect(past(BATTLE_DOME)).toBeLessThan(2);
    const { storm } = NPC_BY_ID;
    await mounted!.change(() => { useEnemyStore.getState().spawn('storm', storm.x, storm.z, false); });
    await mounted!.frames(120);
    expect(past(playerState)).toBeLessThan(2);
  });

  it('is drawn at the Sister Keep alone', async () => {
    await mounted!.change(() => { useGameStore.setState({ destination: null }); });
    expect(mounted!.scene.children).toHaveLength(0);
  });
});
