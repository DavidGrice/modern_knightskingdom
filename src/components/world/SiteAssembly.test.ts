// A castle that is laid out on sockets, as it is drawn: what stands on each, what is being raised, and what lies in ruins.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('@react-three/drei', async () => { const { Texture } = await import('three'); return { useTexture: () => new Texture() }; });
vi.mock('@/game/data/labCapabilities', async (original) => ({
  ...(await original<object>()), labDamagedForm: (asset?: string) => (asset === 'mc007' ? 'mc009' : null),
}));

import { BUILDABLE_BY_ID, heightOf } from '@/game/data/buildables';
import { KEEP_PART_BY_ID, SOCKET_BY_ID } from '@/game/data/keep';
import { STRONGHOLD_SOCKET_BY_ID } from '@/game/data/stronghold';
import { KEEP_SITE_ID, type SocketSite } from '@/game/sites/sites';
import { useGameStore } from '@/game/store/gameStore';
import { groupOfKind } from '@/lib/movingParts';
import { GRID_UNIT } from '@/lib/scale';
import { seeThrough } from '@/lib/seeThrough';
import { boxOf, rowsOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import SiteAssembly, { SitesHere } from './SiteAssembly';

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
const batch = (type: string) => mounted.scene.getObjectByName(type)!.children[0] as THREE.InstancedMesh;
/** where each of a kind is that stands finished, how far it is turned (rotation.y) and how large it is */
const standing = (type: string) => {
  const all = batch(type), turned = new THREE.Euler();
  all.updateWorldMatrix(true, false);
  return rowsOf(all).map(([x, y, z, yaw, size]) => (
    [...all.localToWorld(new THREE.Vector3(x, y, z)), yaw + turned.setFromRotationMatrix(all.matrixWorld).y, size].map((v) => Math.round(v * 1e3) / 1e3 + 0)
  ));
};
const plans = () => {
  const found: THREE.Mesh[] = [];
  mounted.scene.traverse((thing) => { if ((thing as THREE.Mesh).material === seeThrough('planned', true).tone) found.push(thing as THREE.Mesh); });
  return found;
};
afterEach(async () => {
  await mounted.unmount();
  useGameStore.setState({ keep: null, sites: [], destination: null, buildings: [], buildMode: false, menuBuilding: null, panel: 'none' });
});

describe('a castle laid out on sockets', () => {
  it('has each finished piece on its socket, turned with all of it, and nothing on those left bare', async () => {
    await draw();
    // (a quarter turn takes what is to the north to the west)
    expect(standing('stonewall')).toEqual([[1000 - 14.8, 14, 900 + 8, expect.closeTo(FORT.rot!, 3), 1]]);
    expect(where(mounted.scene.getObjectByName('gatehouse')!)).toEqual([1000 + 14.8, 14, 900]);
    expect(plans()).toEqual([]);
    expect(mounted.scene.children[0].children).toHaveLength(3);
  });

  it('has all of its finished pieces that are alike drawn at once, each turned as its socket is', async () => {
    await draw({ parts: { ...FORT.parts, n2: 'wall_crenel', e1: 'wall_crenel' }, built: { ...FORT.built, n2: 1, e1: 0.5 } });
    expect(standing('stonewall').map(([x, , z]) => [x, z])).toEqual([[1000 - 14.8, 900 + 8], [1000 - 14.8, 900]]);
    expect(plans()).toHaveLength(1);
    // the third is raised: to the east, which is to the north now
    await mounted.change(() => useGameStore.setState(({ sites: [site] }) => ({ sites: [{ ...site, built: { ...site.built, e1: 1 } }] })));
    const { x, z, yaw } = STRONGHOLD_SOCKET_BY_ID.e1;
    expect(standing('stonewall')).toContainEqual([1000 + z, 14, 900 - x, expect.closeTo(yaw + FORT.rot!, 3), 1]);
    expect([standing('stonewall').length, plans().length]).toEqual([3, 0]);
  });

  it('marks out with a low course of stone what could stand on each socket of the keep, and no more once something is begun there', async () => {
    useGameStore.setState({ keep: { x: 40, z: -30, parts: { n: 'wall_crenel' }, built: { n: 0.5 } } });
    mounted = await mountScene(createElement(SiteAssembly, { siteId: KEEP_SITE_ID }));
    mounted.scene.updateMatrixWorld(true);
    const marked = Object.values(SOCKET_BY_ID).filter(({ x, z }) => (
      new THREE.Raycaster(new THREE.Vector3(40 + x + 0.3, 20, z - 30 + 0.3), new THREE.Vector3(0, -1, 0)).intersectObject(mounted.scene, true)[0]?.point.y > 0.2
    )).map(({ id }) => id);
    expect(plans()).toHaveLength(1);
    expect(marked).toEqual(Object.keys(SOCKET_BY_ID)); // (the wall begun is seen there as well)
    /** how many courses of stone are on the ground there */
    const courses = ({ x, z }: { x: number; z: number }) => {
      let n = 0;
      for (const stands of mounted.scene.children[0].children.filter(({ position: at }) => at.x === x && at.z === z)) {
        stands.traverse((thing) => { if (thing instanceof THREE.Mesh && Math.abs(boxOf(thing).max.y - 0.05 - 3.2 * GRID_UNIT) < 1e-6) n++; });
      }
      return n;
    };
    expect(Object.entries(SOCKET_BY_ID).filter(([, at]) => courses(at) !== 1).map(([id, at]) => [id, courses(at)])).toEqual([['n', 0]]);
  });

  it('is left as it is when something happens elsewhere', async () => {
    await draw();
    const walls = batch('stonewall'), { version } = walls.instanceMatrix;
    await mounted.change(() => useGameStore.setState({ buildings: [{ id: 'b901', type: 'barrel', x: 0, z: 0, rot: 0 }] }));
    expect([batch('stonewall') === walls, walls.instanceMatrix.version]).toEqual([true, version]);
  });

  it('is asked about, if it is the keep, with a click on any of its pieces while the player builds', async () => {
    useGameStore.setState({ keep: { x: 0, z: 0, parts: { n: 'wall_crenel' }, built: { n: 1 } }, buildings: [{ id: 'b901', type: 'keep', x: 0, z: 0, rot: 0 }] });
    mounted = await mountScene(createElement(SiteAssembly, { siteId: KEEP_SITE_ID }));
    const { x, z } = SOCKET_BY_ID.n, at = { x, y: 1, z };
    mounted.camera.position.set(x, 1, z - 40); // (from there nothing but the wall is in the way)
    mounted.camera.lookAt(x, 1, z);
    for (const buildMode of [false, true]) {
      useGameStore.setState({ buildMode });
      await mounted.press(at);
      await mounted.release(at);
      expect(useGameStore.getState().menuBuilding).toBe(buildMode ? 'b901' : null);
    }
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
    const { w, sw } = SOCKET_BY_ID;
    useGameStore.setState({ keep: { x: 1000, y: 14, z: 900, parts: { sw: 'corner_turret', w: 'wall_crenel' }, built: { sw: 0.5, w: 0 }, ruined: { w: true } } });
    mounted = await mountScene(createElement(SiteAssembly, { siteId: KEEP_SITE_ID }));
    const [run, turret] = plans().sort((a, b) => where(a)[2] - where(b)[2]);
    expect([where(run), where(turret)]).toEqual([w, sw].map(({ x, z }) => [1000 + x, 14, 900 + z]));
    // (its broken form is less deep than the whole one; and it is turned a quarter)
    const deep = (thing: THREE.Object3D) => { const { x } = boxOf(thing).getSize(new THREE.Vector3()); return x; };
    expect(deep(run)).toBeCloseTo(BUILDABLE_BY_ID.mc009.size[2], 3);
    expect(BUILDABLE_BY_ID.stonewall.size[2]).toBeGreaterThan(deep(run) + 0.1);
    // the turret is half built, and what of it is there ends halfway up it, over its own ground
    const cuts = new Set<number>();
    mounted.scene.traverse((thing) => { for (const { constant } of ((thing as THREE.Mesh).material as THREE.Material)?.clippingPlanes ?? []) cuts.add(constant); });
    expect([...cuts]).toEqual([expect.closeTo(14 + heightOf(KEEP_PART_BY_ID.corner_turret.piece) / 2, 6)]);
    expect(mounted.scene.getObjectByName('stonewall')).toBeUndefined();
  });

  it('lies in rubble where a piece of a band\'s walls has been battered down, which nobody is to raise again', async () => {
    await draw({ built: { nw: 1, gate: 0, n1: 0 }, ruined: { gate: true, n1: true } });
    expect([plans(), mounted.scene.getObjectByName('gatehouse')]).toEqual([[], undefined]);
    // stones all along the gateway, and none higher than one steps
    const heap = mounted.scene.children[0].children.find((thing) => where(thing)[0] === 1000 + 14.8)!, { min, max } = boxOf(heap);
    expect([max.x - min.x < 2.5, max.z - min.z > 6, max.y - 14 > 0.3, max.y - 14 < 0.7]).toEqual([true, true, true, true]);
  });
});
