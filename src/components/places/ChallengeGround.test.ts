// Richard's challenge grounds as they are drawn: the field and its hills, the road of the original's plates, and their woods.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { halfOf, LAND_ENDS, landOf, wayInX, woodsOf } from '@/game/challengeGrounds/land';
import { arrivalOf, castleFootOf, PLATE_LONG, planOf } from '@/game/challengeGrounds/plan';
import { sizeOf } from '@/game/data/dressing';
import { CHALLENGE_DESTINATIONS, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { getMountedRegion, plainLevel } from '@/game/ground';
import { sceneryIn } from '@/game/scenery';
import { useGameStore } from '@/game/store/gameStore';
import { mountScene, type Mounted } from '@/testing/scene';
import ChallengeGround from './ChallengeGround';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

let mounted: Mounted | null = null;
afterEach(async () => { await mounted?.unmount(); mounted = null; useGameStore.setState({ destination: null, claimedWorlds: {}, buildings: [] }); });
const visit = async (id: string) => {
  useGameStore.setState({ destination: id });
  mounted = await mountScene(createElement(ChallengeGround, { dest: WORLD_DESTINATION_BY_ID[id] }));
  mounted.scene.updateMatrixWorld(true);
  return mounted.scene;
};
const copies = (of: THREE.Object3D) => {
  const at: THREE.Vector3[] = [], m = new THREE.Matrix4();
  of.traverse((o) => { if (o instanceof THREE.InstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); at.push(new THREE.Vector3().setFromMatrixPosition(m)); } });
  return at;
};

describe.each(CHALLENGE_DESTINATIONS.map(({ id }) => id))('%s', (id) => {
  const { radius } = WORLD_DESTINATION_BY_ID[id], half = halfOf(id), landAt = landOf(id);

  it('ends level with the meadow that goes on past it, its hills all round but for the way in from the north', async () => {
    for (let along = -half; along <= half; along += 5) for (const [x, z] of [[along, half], [along, -half], [half, along], [-half, along]]) expect(landAt(x, z)).toBeCloseTo(LAND_ENDS, 6);
    const crest = (round: number) => Math.max(...Array.from({ length: 30 }, (_, i) => landAt(Math.sin(round) * (radius + i * 2), Math.cos(round) * (radius + i * 2))));
    for (let i = 0; i < 24; i++) { const round = i / 12 * Math.PI; if (Math.abs(round - Math.PI) > 0.4) expect(crest(round), `${i}`).toBeGreaterThan(5); }
    const over = Array.from({ length: 30 }, (_, i) => landAt(wayInX(id)(-radius - i * 2), -radius - i * 2));
    expect(Math.max(...over)).toBeLessThan(7.5);
    await visit(id);
    expect([getMountedRegion(), plainLevel()]).toEqual([id, expect.closeTo(LAND_ENDS, 1)]);
  });

  it('has its woods on the ground, and none where people walk in', async () => {
    const scene = await visit(id), { hills, field } = woodsOf(id), all = [...hills.tall, ...hills.low, ...field.tall, ...field.low];
    const trees = copies(scene.getObjectByName('the woods')!);
    expect(new Set(trees.map(({ x, z }) => `${x.toFixed(2)} ${z.toFixed(2)}`)).size).toBe(all.length);
    for (const { x, y, z } of all) expect(Math.abs(y - landAt(x, z)), `${x} ${z}`).toBeLessThan(0.06);
    for (const { x, z } of all) if (z < 0) expect(Math.abs(x - wayInX(id)(z))).toBeGreaterThan(8);
    expect([hills.tall.length + hills.low.length > 150, field.tall.length + field.low.length > 60]).toEqual([true, true]);
  });

  it('has nothing that stands about in anything else, nor on the road', () => {
    const { about, road } = planOf(id), { x: cx, z: cz } = castleFootOf(id), { origin } = WORLD_DESTINATION_BY_ID[id];
    const things = about.flatMap((at, group) => at.of.filter(({ y }) => !y).map(({ what, x, z, yaw = 0 }) => {
      const [w, , d] = sizeOf(what), [c, s] = [Math.abs(Math.cos(yaw)), Math.abs(Math.sin(yaw))];
      return { group, what, x: at.x + x, z: at.z + z, hx: (w * c + d * s) / 2, hz: (w * s + d * c) / 2 };
    }));
    const meet = (a: { x: number; z: number; hx: number; hz: number }, b: { x: number; z: number; hx: number; hz: number }) => Math.abs(a.x - b.x) < a.hx + b.hx - 0.01 && Math.abs(a.z - b.z) < a.hz + b.hz - 0.01;
    things.forEach((a, i) => things.slice(i + 1).forEach((b) => { if (!a.what.match(/Wall|Corner/) || !b.what.match(/Wall|Corner/)) expect(meet(a, b), `${a.what} ${a.x} ${a.z}, ${b.what} ${b.x} ${b.z}`).toBe(false); }));
    for (const one of things) {
      for (const { x, z } of road) expect(meet(one, { x, z, hx: PLATE_LONG / 2, hz: PLATE_LONG / 2 }), `${one.what} ${one.x} ${one.z}`).toBe(false);
      expect(meet(one, { x: cx - origin.x, z: cz - origin.z + 6.2, hx: 8.4, hz: 6.2 }), one.what).toBe(false);
    }
    expect(Math.min(...road.map(({ z }) => z))).toBeLessThan(arrivalOf(id));
    // (each of them is told from a spot of its own: Scenery.tsx has them by that)
    const spots = sceneryIn(id).map(({ x, z }) => `${x} ${z}`);
    expect(new Set(spots).size).toBe(spots.length);
  });
});

it('the raised platform is drawn on the third alone', async () => {
  expect((await visit('challenge-3')).getObjectByName('the platform')).toBeDefined();
  await mounted!.unmount();
  expect((await visit('challenge-2')).getObjectByName('the platform')).toBeUndefined();
});
