// The fires of an outlaw band's camp, as they are drawn: the one it sits round, and what an assault leaves of the rest. (Its
// tents and its stores as long as they stand are Scenery.test.ts's.)
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./LabFlame', async () => {
  const { createElement } = await import('react');
  return { default: () => createElement('object3D', { name: 'flame' }) };
});
vi.mock('./Handmade', async () => {
  const { createElement } = await import('react');
  return { Campfire: ({ lit }: { lit: boolean }) => createElement('object3D', { name: lit ? 'a fire' : 'a cold ring' }) };
});
/** (looked at every frame, where the page asks its window for them) */
vi.mock('@/components/hud/useRafPoll', async () => {
  const { useFrame } = await import('@react-three/fiber');
  return { useRafPoll: (_: number, look: () => void) => useFrame(look) };
});

import { CAMP_FIRE, CAMP_PARTS, HIDEOUTS } from '@/game/data/hideouts';
import { BURN_SECONDS, campBurn, resetCampBurn } from '@/game/hideoutCamp';
import { useGameStore } from '@/game/store/gameStore';
import { campPoint } from '@/game/strongholds';
import type { Hideout } from '@/game/types';
import { mountScene, type Mounted } from '@/testing/scene';
import HideoutCamp from './HideoutCamp';

const [SITE] = HIDEOUTS, WAS = useGameStore.getState().hideouts;
let mounted: Mounted | null = null;
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  resetCampBurn();
  useGameStore.setState({ destination: null, hideouts: WAS });
});

async function camp(band: Partial<Hideout>) {
  useGameStore.setState({
    destination: SITE.destination, dayCount: 5,
    hideouts: [{ destination: SITE.destination, strength: 3, scouted: true, burntUntil: 0, lastGrowthDay: 0, ...band }],
  });
  mounted = await mountScene(createElement(HideoutCamp));
}
/** what stands at a part of the camp's plan */
function at(spot: readonly [number, number]): THREE.Object3D[] {
  const { x, z } = campPoint(SITE, spot), found: THREE.Object3D[] = [];
  mounted!.scene.updateMatrixWorld(true);
  mounted!.scene.traverse((o) => {
    const p = o.getWorldPosition(new THREE.Vector3());
    if ((o.name || o instanceof THREE.Mesh) && Math.hypot(p.x - x, p.z - z) < 2 && Math.abs(p.y - SITE.groundY) < 4) found.push(o);
  });
  return found;
}
const partOf = (id: string) => CAMP_PARTS.find((p) => p.id === id)!.at;
const flames = (spot: readonly [number, number]) => at(spot).filter(({ name }) => name === 'flame').length;
const shapes = (spot: readonly [number, number]) => at(spot).filter((o) => o.visible).map((o) => (o as THREE.Mesh).geometry?.type);

describe("an outlaw band's camp", () => {
  it('has its fire on the ground there, lit as long as there is a band', async () => {
    await camp({});
    expect(at(CAMP_FIRE).map(({ name }) => name)).toEqual(['a fire']);
    for (const { at: spot } of CAMP_PARTS) expect(at(spot)).toEqual([]);
    await mounted!.unmount();
    await camp({ strength: 0 });
    expect(at(CAMP_FIRE).map(({ name }) => name)).toEqual(['a cold ring']);
    for (const { at: spot } of CAMP_PARTS) expect(at(spot)).toEqual([]);
  });

  it('has flames about what burns, and after that the poles of a tent and the ash of the stores', async () => {
    await camp({});
    campBurn.site = SITE.destination;
    campBurn.parts = { tent_w: BURN_SECONDS, barrels: BURN_SECONDS };
    await mounted!.frames(1);
    expect([flames(partOf('tent_w')), flames(partOf('barrels')), flames(partOf('tent_e'))]).toEqual([4, 4, 0]);
    campBurn.parts = { tent_w: 0, barrels: 0 };
    await mounted!.frames(1);
    expect([flames(partOf('tent_w')), flames(partOf('barrels'))]).toEqual([0, 0]);
    expect(shapes(partOf('tent_w')).sort()).toEqual(['CircleGeometry', 'CylinderGeometry', 'CylinderGeometry', 'CylinderGeometry']);
    expect(shapes(partOf('barrels'))).toContain('ConeGeometry');
  });

  it('lies in its ashes while a band that was burnt out keeps quiet', async () => {
    await camp({ strength: 0, burntUntil: 9 });
    expect(at(CAMP_FIRE).map(({ name }) => name)).toEqual(['a cold ring']);
    for (const { id, at: spot } of CAMP_PARTS) expect(shapes(spot), id).toContain('CircleGeometry');
  });
});
