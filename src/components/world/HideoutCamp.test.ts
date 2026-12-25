// An outlaw band's camp as it is drawn: what of it stands, burns, and is burnt out.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./LabFlame', () => ({ default: () => null }));
vi.mock('./Buildings', () => ({ Campfire: () => null }));
/** (looked at every frame, where the page asks its window for them) */
vi.mock('@/components/hud/useRafPoll', async () => {
  const { useFrame } = await import('@react-three/fiber');
  return { useRafPoll: (_: number, look: () => void) => useFrame(look) };
});

import { MODELS } from '@/game/data/dressing';
import { CAMP_ARMOURY, CAMP_PARTS, HIDEOUTS } from '@/game/data/hideouts';
import { BURN_SECONDS, campBurn } from '@/game/hideoutAssault';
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
  campBurn.site = null;
  campBurn.parts = {};
  useGameStore.setState({ destination: null, hideouts: WAS });
});

async function camp(band: Partial<Hideout>) {
  useGameStore.setState({
    destination: SITE.destination, dayCount: 5,
    hideouts: [{ destination: SITE.destination, strength: 3, scouted: true, burntUntil: 0, lastGrowthDay: 0, ...band }],
  });
  mounted = await mountScene(createElement(HideoutCamp));
}
/** what stands there of the original's things, and where in the world */
function things() {
  mounted!.scene.updateMatrixWorld(true);
  const all: { what: string; at: THREE.Vector3 }[] = [];
  mounted!.scene.traverse((o) => {
    const [what] = Object.entries(MODELS).find(([, { model }]) => model === o.name) ?? [];
    if (what) all.push({ what, at: o.getWorldPosition(new THREE.Vector3()) });
  });
  return all;
}
const named = () => things().map(({ what }) => what).sort();
const ALL = [...CAMP_ARMOURY, ...CAMP_PARTS.flatMap(({ stores = [] }) => stores)].map(({ what }) => what).sort();

describe("an outlaw band's camp", () => {
  it('has its stores and its weapons on the ground, each pile round the spot where one sets it alight', async () => {
    await camp({});
    expect(named()).toEqual(ALL);
    const left = things();
    for (const { at, stores } of [...CAMP_PARTS, { at: [CAMP_ARMOURY[0].x, CAMP_ARMOURY[0].z] as [number, number], stores: CAMP_ARMOURY }]) {
      const spot = campPoint(SITE, at);
      for (const { what } of stores ?? []) {
        const near = left.findIndex((t) => t.what === what && Math.hypot(t.at.x - spot.x, t.at.z - spot.z) < 1.3);
        expect(near, what).toBeGreaterThan(-1);
        expect(left[near].at.y).toBeCloseTo(SITE.groundY, 6);
        left.splice(near, 1);
      }
    }
  });

  it('has them while they burn, and a heap of ash after', async () => {
    await camp({});
    campBurn.site = SITE.destination;
    campBurn.parts = { barrels: BURN_SECONDS };
    await mounted!.frames(1);
    expect(named()).toEqual(ALL);
    campBurn.parts = { barrels: 0 };
    await mounted!.frames(1);
    expect(named()).toEqual(ALL.filter((what) => what !== 'barrel'));
  });

  it('has none of them once the band is burnt out, nor before there is one', async () => {
    await camp({ strength: 0, burntUntil: 9 });
    expect(named()).toEqual([]);
    await mounted!.unmount();
    await camp({ strength: 0 });
    expect(named()).toEqual([]);
  });
});
