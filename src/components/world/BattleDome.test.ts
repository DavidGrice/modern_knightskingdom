import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { useEnemyStore } from '@/game/combat';
import { NPC_BY_ID } from '@/game/data/npcs';
import { BATTLE_DOME, STORM_WORLD } from '@/game/data/world';
import { inFrontOf, yawTo } from '@/game/facing';
import { destinationGroundY, mountGround, unmountGround } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import { wrapAngle } from '@/lib/math';
import { plate } from '@/testing/ground';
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

/** the panels of the ring, each with the way it lies from the middle: 0 north, growing to the east */
const walls = () => {
  const all: { wall: THREE.Mesh; bearing: number }[] = [];
  mounted!.scene.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry.type === 'BoxGeometry') {
      const p = o.getWorldPosition(new THREE.Vector3());
      all.push({ wall: o, bearing: Math.atan2(p.x - BATTLE_DOME.x, BATTLE_DOME.z - p.z) });
    }
  });
  return all.sort((a, b) => a.bearing - b.bearing);
};

describe("Storm's Battle Dome", () => {
  it('is a ring of walls that turn their faces to its middle, with one way in, on the north', () => {
    const ring = walls(), gaps = ring.map(({ bearing }, i) => {
      const next = ring[(i + 1) % ring.length].bearing;
      const wide = (next - bearing + 2 * Math.PI) % (2 * Math.PI);
      return { wide, middle: wrapAngle(bearing + wide / 2) };
    });
    expect(ring.length).toBeGreaterThan(12);
    for (const { wall, bearing } of ring) {
      const face = new THREE.Vector3(0, 0, 1).transformDirection(wall.matrixWorld);
      expect(Math.abs(face.x * Math.sin(bearing) - face.z * Math.cos(bearing))).toBeCloseTo(1, 4);
      expect(new THREE.Box3().setFromObject(wall).min.y).toBeCloseTo(15, 4);
    }
    const open = gaps.filter(({ wide }) => wide * BATTLE_DOME.radius > 4);
    expect(open).toHaveLength(1);
    expect(open[0].middle).toBeCloseTo(0, 6);
  });

  it('has Storm inside it on its floor, across from the way in, and room before her for whoever comes to her', () => {
    const { storm } = NPC_BY_ID;
    expect(storm.world).toBe(STORM_WORLD);
    expect(storm.z).toBeGreaterThan(BATTLE_DOME.z);
    for (const p of [storm, inFrontOf(storm)]) {
      expect(Math.hypot(p.x - BATTLE_DOME.x, p.z - BATTLE_DOME.z)).toBeLessThan(BATTLE_DOME.radius - 1);
      expect(destinationGroundY(p.x, p.z)).toBeCloseTo(15.03, 4);
    }
  });

  it('has a courtier at the stand who looks at the bridge, and after the player while there is a duel', async () => {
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
