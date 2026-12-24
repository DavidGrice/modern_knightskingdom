// Whether everybody and everything Richard's challenges set down stands where the challenges say it does: on level ground,
// clear of what the original's maps have standing there. Only the maps know, and those are not in the repository
// (public/assets), so this runs on a machine that has them.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { indexGround } from '../groundIndex';
import { visitedBake } from '../templateBake';
import { CAMPAIGN } from './campaign';
import { CHALLENGE_DESTINATIONS } from './worlds';

interface Spot { x: number; z: number }
/** how high a road lies over the meadow it is laid on, as every one of them does */
const ROAD = 0.512;

describe.each(CHALLENGE_DESTINATIONS)('$name (this machine only)', (dest) => {
  const { cast, engines = [], bench, cedric, model, tower, column, gates, steps } = CAMPAIGN[dest.id];
  const here = hasFile(dest.model);
  /** the height of its ground: past the map's edge the meadow */
  let height: (x: number, z: number) => number;
  beforeAll(async () => {
    if (!here) return;
    const { heightAt } = indexGround(new THREE.Group().add(visitedBake(await loadGlb(dest.model), dest).land));
    height = (x, z) => heightAt(x, z) ?? 0;
  });

  /** how high the ground is all over a round spot, the lowest and the highest */
  function levels({ x, z }: Spot, r: number): [low: number, high: number] {
    const found: number[] = [];
    for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) if (Math.hypot(i, j) <= 8) found.push(height(x + (i * r) / 8, z + (j * r) / 8));
    return [Math.min(...found), Math.max(...found)];
  }
  /** that a round spot is level, up to a kerb's height, and on the meadow or on the road */
  function expectLevel(what: string, at: Spot, r: number): void {
    const [low, high] = levels(at, r);
    expect([what, low >= 0, high <= ROAD + 0.01], `${low} to ${high}`).toEqual([what, true, true]);
  }
  const along = (from: Spot, to: Spot) => Array.from({ length: 21 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / 20, z: from.z + ((to.z - from.z) * i) / 20 }));

  it.skipIf(!here)('lies on the meadow, its road half a metre up', () => {
    const road = dest.id === 'challenge-5' || dest.id === 'challenge-6' ? { x: -90, z: -60 } : { x: 0, z: -60 };
    for (const y of levels(road, 5)) expect(y).toBeCloseTo(ROAD, 3);
  });

  it.skipIf(!here)('has level ground for all who come there and all that is set down', () => {
    expectLevel('the arrival', { x: 0, z: -dest.radius * 0.5 }, 0.6); // (at IV right by a wheel of Cedric's tower)
    for (const [who, at] of Object.entries(cast)) expectLevel(who, at, 1);
    if (cedric) expectLevel('Cedric', cedric, 1);
    for (const e of engines) expectLevel(e.type, e, 3);
    if (model) expectLevel('the finished jail', model, 3);
    if (bench) expectLevel('where the pieces are laid from', bench, bench.r);
    if (tower) for (const at of along(tower.from, tower.to)) expectLevel("the tower's lane", at, 5);
    if (column) for (const at of along(column.from, column.to)) expectLevel("the soldiers' way", at, 2);
    if (gates) expectLevel('before the gate, where the bridge is worked from', { x: gates.x, z: gates.z }, gates.r - 1);
  });

  it.skipIf(!here)('has every place a step sends the player to where he can walk to it', () => {
    for (const { trigger, objective } of steps) {
      if (!trigger) continue;
      if ('reach' in trigger) expectLevel(objective, trigger.reach, 1);
      if ('build' in trigger && trigger.site) expectLevel(objective, trigger.site, trigger.site.r);
      if ('place' in trigger) {
        // up on the platform, all of it, and nothing at its foot is as high as that
        const [low, high] = levels(trigger.site, trigger.site.r);
        expect([low >= trigger.floor, high - low < 0.01]).toEqual([true, true]);
        expect(trigger.floor).toBeGreaterThan(ROAD + 5);
      }
    }
  });
});
