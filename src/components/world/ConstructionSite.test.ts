// A building site shows the piece itself: all of it as a plan that one sees through, and as much of it as is built.
import { createElement } from 'react';
import * as THREE from 'three';
import { create } from 'zustand';
import { afterEach, describe, expect, it, vi } from 'vitest';

// a wall as an exported model lies (its heights grow downwards), a torch that burns on it, and a window in it
const H = vi.hoisted(() => ({ wall: null as unknown, pegs: [] as { x: number; z: number }[] }));
vi.mock('@/game/models', () => ({ useModels: (urls: readonly string[]) => urls.map(() => H.wall) }));

// (the pegs about it are drawn all at once)
vi.mock('./InstancedProps', () => ({ InstancedLaid: ({ nodes }: { nodes: typeof H.pegs }) => { H.pegs = nodes; return null; } }));

import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { layOut } from '@/game/data/builds';
import { CAMPFIRE } from '@/game/data/campBuilds';
import { measured } from '@/game/data/modelSizes';
import { FlameMaterial, isFlame } from '@/lib/flames';
import { glassOf, isGlass } from '@/lib/glass';
import { meshesOf } from '@/lib/meshesOf';
import { PASS, seeThrough } from '@/lib/seeThrough';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import ConstructionSite from './ConstructionSite';

const WALL = 'mc006', [w, h, d] = BUILDABLE_BY_ID[WALL].size, GROUND = 5, TIMES = 1.5;
{
  const [across, high, deep] = measured('buildings/mc006');
  H.wall = new THREE.Group().add(
    new THREE.Mesh(new THREE.BoxGeometry(across, high, deep).translate(0, -high / 2, 0), new THREE.MeshStandardMaterial({ color: '#777777' })),
    new THREE.Mesh(new THREE.PlaneGeometry(4, 8).translate(0, -high / 2, 0), new FlameMaterial(new THREE.Texture())),
    new THREE.Mesh(new THREE.PlaneGeometry(4, 4).translate(8, -high / 2, 0), glassOf(new THREE.MeshStandardMaterial())),
  );
}

/** how far it is, for a site that goes on while it is looked at */
const useWork = create(() => ({ progress: 0, type: WALL }));
const Site = () => createElement(ConstructionSite, { ...useWork(), ground: GROUND, scale: TIMES });

let mounted: Mounted;
const PLAN = seeThrough('planned', true);
/** what there is to see of it: the plan, what is built, and what is neither */
async function site(progress: number, type = WALL) {
  useWork.setState({ progress, type });
  mounted = await mountScene(createElement(Site));
  return looks();
}
function looks() {
  const all = meshesOf(mounted.scene);
  const plan = all.filter(({ material }) => material === PLAN.front || material === PLAN.tone);
  return { plan, built: all.filter((mesh) => !plan.includes(mesh)) };
}
const cutAt = ({ material }: THREE.Mesh) => (material as THREE.Material).clippingPlanes?.map(({ normal, constant }) => [...normal, constant]);
afterEach(async () => { await mounted.unmount(); });

describe('a building site', () => {
  it('is a plan at first: all of the piece in one tone that one sees through, which casts no shadow, and no fire', async () => {
    const { plan, built } = await site(0);
    expect(plan.map(({ material, renderOrder, castShadow, receiveShadow }) => [material, renderOrder, castShadow, receiveShadow])).toEqual([
      [PLAN.front, PASS.front, false, false], [PLAN.tone, PASS.tone, false, false],
    ]);
    for (const pass of plan) {
      const { min, max } = boxOf(pass);
      expect([...min, ...max]).toEqual([-w / 2, 0, -d / 2, w / 2, h, d / 2].map((v) => expect.closeTo(v, 4)));
    }
    expect(built).toEqual([]);
  });

  it('has as much of the piece itself stand in it as is built, from the ground up', async () => {
    const { plan, built } = await site(0.25);
    expect(plan).toHaveLength(2);
    expect(built.map((mesh) => [isFlame(mesh.material as THREE.Material), isGlass(mesh.material as THREE.Material), mesh.castShadow]).sort()).toEqual([
      [false, false, true], [false, true, false], [true, false, false],
    ]);
    // a quarter of its height, half as large again, from the ground it stands on
    for (const mesh of built) expect(cutAt(mesh)).toEqual([[0, -1, 0, expect.closeTo(GROUND + 0.25 * h * TIMES, 9)]]);
  });

  it('has the last of a campfire laid with the last of the work, though its flames are to be higher than its bricks', async () => {
    const { built } = await site(0.5, 'campfire'), high = layOut(CAMPFIRE).size[1];
    expect(high).toBeLessThan(BUILDABLE_BY_ID.campfire.size[1]);
    for (const mesh of built) expect(cutAt(mesh)).toEqual([[0, -1, 0, expect.closeTo(GROUND + 0.5 * high * TIMES, 9)]]);
  });

  it('has its torches lit once it stands, and no sooner', async () => {
    const { built } = await site(0.9);
    for (const { material } of built) expect((material as THREE.Material).visible).toBe(!isFlame(material));
  });

  it('has the plan hidden behind the panes that are in it, too, as behind all that is built', async () => {
    const ofGlass = (meshes: THREE.Mesh[]) => meshes.map(({ material }) => material as THREE.Material).filter(isGlass);
    const panes = ofGlass((await site(0.9)).built);
    expect(panes.map(({ depthWrite, transparent }) => [depthWrite, transparent])).toEqual([[true, true]]);
    // (elsewhere a pane says nothing of how near it is: what lies behind it may be drawn after it)
    expect(ofGlass(meshesOf(H.wall as THREE.Object3D)).map(({ depthWrite }) => depthWrite)).toEqual([false]);
  });

  it('goes on in the same place as the work does, and leaves whatever else is drawn of its kind whole', async () => {
    const { built } = await site(0.25);
    await mounted.change(() => useWork.setState({ progress: 0.5 }));
    expect(looks().built).toEqual(built);
    for (const mesh of built) expect(cutAt(mesh)![0][3]).toBeCloseTo(GROUND + 0.5 * h * TIMES, 9);
    for (const { material } of meshesOf(H.wall as THREE.Object3D)) expect((material as THREE.Material).clippingPlanes).toBeNull();
  });

  it('lets go of what it made for itself when it is over', async () => {
    const { built } = await site(0.25), gone = vi.fn();
    for (const { material } of built) (material as THREE.Material).addEventListener('dispose', gone);
    await mounted.change(() => useWork.setState({ progress: 0 }));
    expect(gone).toHaveBeenCalledTimes(built.length);
  });

  it('has a peg at each corner of the ground that the piece takes', async () => {
    await site(0);
    expect(H.pegs.map(({ x, z }) => [Math.abs(x), Math.abs(z)])).toEqual(Array(4).fill([w / 2, d / 2]));
    expect(new Set(H.pegs.map(({ x, z }) => `${Math.sign(x)} ${Math.sign(z)}`)).size).toBe(4);
  });
});
