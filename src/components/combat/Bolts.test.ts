import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { standFoe } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import { useBoltStore, useEnemyStore, type Bolt } from '@/game/combat';
import { hitboxes, unregisterHitbox } from '@/game/hitbox';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, PlacedBuilding } from '@/game/types';
import Bolts from './Bolts';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const NORTH = { x: 0, y: 0, z: -30 };
let mounted: Mounted;

/** a bolt loosed north from the origin at chest height, flown for half a second */
async function loose(over: Partial<Bolt> = {}): Promise<Bolt> {
  const bolt: Bolt = { id: 1, kind: 'bolt', world: null, pos: { x: 0, y: 1.1, z: 0 }, vel: { ...NORTH }, age: 0, damage: 1, ...over };
  await mounted.change(() => { useBoltStore.getState().add(bolt); });
  await mounted.frames(30, 1 / 60);
  return bolt;
}
/** where a shaft is drawn: its tip and the way it points. (Its middle is what is placed, its tip 0.27 m up the model.) */
function drawn() {
  const [shaft] = mounted.scene.children;
  const way = new THREE.Vector3(0, 1, 0).applyQuaternion(shaft.quaternion);
  return { tip: shaft.position.clone().addScaledVector(way, 0.27), way };
}

beforeEach(async () => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({ notify: () => {}, buildings: [] } as never);
  useEnemyStore.getState().clear();
  useBoltStore.setState({ bolts: [] });
  mounted = await mountScene(createElement(Bolts));
});
afterEach(async () => {
  await mounted.unmount();
  for (const id of Object.keys(hitboxes)) unregisterHitbox(id);
  vi.restoreAllMocks();
});

describe('a shaft, as it is drawn', () => {
  it('sticks in a wall by its tip, straight on the way it came', async () => {
    useGameStore.setState({ buildings: [{ id: 'w', type: 'stonewall', x: 0, z: -10, rot: 0, built: 1 } as PlacedBuilding] });
    await loose();
    const { tip, way } = drawn(); // (the wall's near face is at z = -8.6)
    expect([tip.x, tip.z]).toEqual([expect.closeTo(0, 6), expect.closeTo(-8.6 - 0.12, 3)]);
    expect([way.z, way.y < 0]).toEqual([expect.closeTo(-1, 2), true]); // (and a little down: it has fallen on its way)
  });

  it('sticks in somebody where it hit him, and goes with that part of him, turned as he turns', async () => {
    useEnemyStore.getState().spawn('cedric', 0, -6);
    const e = useEnemyStore.getState().enemies[0];
    e.mob.yaw = Math.PI; // he looks at whoever shoots
    const man = standFoe(e);
    await loose();
    const before = drawn();
    expect([before.tip.x, before.tip.z]).toEqual([expect.closeTo(0, 6), expect.closeTo(-6 + 0.25 - 0.12, 3)]);
    // he walks off, and turns a quarter to his left: what stuck out of his chest sticks out of it still
    man.position.set(3, 2, -9);
    man.rotation.y += Math.PI / 2;
    await mounted.frames(1);
    const after = drawn();
    expect([after.tip.x, after.tip.z]).toEqual([expect.closeTo(3 + 0.25 - 0.12, 3), expect.closeTo(-9, 3)]);
    expect(after.tip.y).toBeCloseTo(before.tip.y + 2, 6);
    expect(after.way.x).toBeCloseTo(-1, 2);
    // and with him gone, it is gone
    await mounted.change(() => { useEnemyStore.getState().remove(e.id); });
    await mounted.frames(1);
    expect([mounted.scene.children.length, useBoltStore.getState().bolts]).toEqual([0, []]);
  });
});
