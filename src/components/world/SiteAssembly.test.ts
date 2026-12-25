// A castle that is laid out on sockets, as it is drawn: what stands on each, what is being raised, and what lies in ruins.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('@/game/data/labCapabilities', async (original) => ({
  ...(await original<object>()), labDamagedForm: (asset?: string) => (asset === 'mc007' ? 'mc009' : null),
}));

import { BUILDABLE_BY_ID, heightOf } from '@/game/data/buildables';
import { KEEP_PART_BY_ID } from '@/game/data/keep';
import type { SocketSite } from '@/game/sites/sites';
import { useGameStore } from '@/game/store/gameStore';
import { groupOfKind } from '@/lib/movingParts';
import { seeThrough } from '@/lib/seeThrough';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import { SitesHere } from './SiteAssembly';

/** a band's stronghold: three of its sockets, the gate one of them, have something on them */
const FORT: SocketSite = {
  id: 'fort', world: 'template-03', layout: 'stronghold', x: 1000, y: 14, z: 900, rot: Math.PI / 2,
  parts: { nw: 'corner_turret', gate: 'gatehouse', n1: 'wall_crenel' }, built: { nw: 1, gate: 1, n1: 1 },
};
let mounted: Mounted;
async function draw(over: Partial<SocketSite> = {}) {
  useGameStore.setState({ keep: null, sites: [{ ...FORT, ...over }], destination: 'template-03' });
  mounted = await mountScene(createElement(SitesHere));
}
const where = (thing: THREE.Object3D) => { thing.updateWorldMatrix(true, false); return thing.getWorldPosition(new THREE.Vector3()).toArray().map((v) => Math.round(v * 1e3) / 1e3 + 0); };
const plans = () => {
  const found: THREE.Mesh[] = [];
  mounted.scene.traverse((thing) => { if ((thing as THREE.Mesh).material === seeThrough('planned', true).tone) found.push(thing as THREE.Mesh); });
  return found;
};
afterEach(async () => {
  await mounted.unmount();
  useGameStore.setState({ keep: null, sites: [], destination: null });
});

describe('a castle laid out on sockets', () => {
  it('has each finished piece on its socket, turned with all of it, and nothing on those left bare', async () => {
    await draw();
    // (a quarter turn takes what is to the north to the west)
    expect(where(mounted.scene.getObjectByName('stonewall')!)).toEqual([1000 - 14.8, 14, 900 + 8]);
    expect(where(mounted.scene.getObjectByName('gatehouse')!)).toEqual([1000 + 14.8, 14, 900]);
    expect(plans()).toEqual([]);
    expect(mounted.scene.children[0].children).toHaveLength(3);
  });

  it('has the portcullis of its gatehouse up while that is open, and down while it is shut', async () => {
    await draw();
    const portcullis = () => where(groupOfKind(mounted.scene.getObjectByName('gatehouse')!, 'portcullis'))[1];
    const up = portcullis();
    await mounted.change(() => useGameStore.setState({ sites: [{ ...FORT, gateOpen: { gate: false } }] }));
    await mounted.frames(30, 0.05);
    expect(up - portcullis()).toBeCloseTo(3.04, 2);
  });

  it('is a building site where a piece is being raised, on its own ground, and of what is left of it where one lies in ruins', async () => {
    await draw({ built: { nw: 0.5, gate: 1, n1: 0 }, ruined: { n1: true } });
    const [run, turret] = plans().sort((a, b) => where(a)[2] - where(b)[2]);
    expect([where(run), where(turret)]).toEqual([[1000 - 14.8, 14, 900 + 8], [1000 - 14, 14, 900 + 14]]);
    // (its broken form is less deep than the whole one; and it is turned a quarter)
    const deep = (thing: THREE.Object3D) => { const { x } = boxOf(thing).getSize(new THREE.Vector3()); return x; };
    expect(deep(run)).toBeCloseTo(BUILDABLE_BY_ID.mc009.size[2], 3);
    expect(BUILDABLE_BY_ID.stonewall.size[2]).toBeGreaterThan(deep(run) + 0.1);
    // the turret is half built, and what of it is there ends halfway up it, over its own ground
    const cuts = new Set<number>();
    mounted.scene.traverse((thing) => { for (const { constant } of ((thing as THREE.Mesh).material as THREE.Material)?.clippingPlanes ?? []) cuts.add(constant); });
    expect([...cuts]).toEqual([expect.closeTo(14 + heightOf(KEEP_PART_BY_ID.corner_turret.piece) / 2, 6)]);
    expect(where(mounted.scene.getObjectByName('gatehouse')!)).toEqual([1000 + 14.8, 14, 900]);
    expect(mounted.scene.getObjectByName('stonewall')).toBeUndefined();
  });
});
