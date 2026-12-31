// Whether everybody and everything Richard's challenges set down stands where the grounds have room for it (challengeGrounds/), and
// whether the player gets there: along the road from where they arrive, up the ramp, into the castle.
import { createElement } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import ChallengeGround from '@/components/places/ChallengeGround';
import { mountScene, type Mounted } from '@/testing/scene';
import { arrivalOf, castleFootOf, coursesOf, markersOf, PLATE_LONG, PLATE_TOP, PLATFORM, planOf } from '../challengeGrounds/plan';
import { visitedGroundAt } from '../ground';
import { collide } from '../playerPhysics/collide';
import { floorUnder } from '../playerPhysics/floor';
import { roomFor, topUnder, within } from '../solidGeometry';
import { solidsIn, standingSolids } from '../solids';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding } from '../types';
import { BUILDABLE_BY_ID } from './buildables';
import { halvesOf } from './fronts';
import { CAMPAIGN, CAMPAIGN_BEATS } from './campaign';
import { CHALLENGE_DESTINATIONS } from './worlds';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

interface Spot { x: number; z: number }
const st = () => useGameStore.getState();

describe.each(CHALLENGE_DESTINATIONS)('$name', (dest) => {
  const { id, origin } = dest, { cast, engines = [], cedric, model, tower, column, gates, steps } = CAMPAIGN[id], done = CAMPAIGN_BEATS[id].length;
  let mounted: Mounted;
  beforeAll(async () => {
    useGameStore.setState({ destination: id, campaign: {}, buildings: [], nodes: [], claimedWorlds: {} });
    mounted = await mountScene(createElement('group', { position: [origin.x, 0, origin.z] }, createElement(ChallengeGround, { dest })));
    mounted.scene.updateMatrixWorld(true);
  });
  afterEach(() => useGameStore.setState({ campaign: {}, buildings: [], claimedWorlds: {} }));
  afterAll(async () => { await mounted.unmount(); useGameStore.setState({ destination: null }); });

  const inWorld = ({ x, z }: Spot) => ({ x: origin.x + x, z: origin.z + z });
  const height = (at: Spot) => { const { x, z } = inWorld(at); return visitedGroundAt(x, z)!; };
  /** that a round spot is clear of all that is solid, of every tree and (its middle told) level, but for the edge of the road */
  function expectRoom(what: string, at: Spot, r: number): void {
    const { x, z } = inWorld(at), y = height(at), near = within(solidsIn(id), x, z, r);
    expect([what, roomFor(near, standingSolids(id), x, z, { r, low: y + 0.3, high: y + 2 })]).toEqual([what, true]);
    for (let i = 0; i < 12; i++) {
      const round = { x: at.x + Math.sin(i / 6 * Math.PI) * r, z: at.z + Math.cos(i / 6 * Math.PI) * r };
      expect(Math.abs(height(round) - y), `${what}, ${i}`).toBeLessThan(PLATE_TOP + 0.001);
    }
  }
  const along = (from: Spot, to: Spot, many = 20) => Array.from({ length: many + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / many, z: from.z + ((to.z - from.z) * i) / many }));
  /** a walk straight on from one spot to another, as the player walks (or rides): where it ends */
  function walk(from: Spot, to: Spot, riding = false): Spot & { y: number } {
    let { x, z } = inWorld(from), { y } = floorUnder(st(), x, z, 100, riding);
    const far = Math.hypot(to.x - from.x, to.z - from.z), dx = (to.x - from.x) / far, dz = (to.z - from.z) / far;
    y = floorUnder(st(), x, z, height(from), riding).y;
    for (let gone = 0; gone < far; gone += 0.07) {
      ({ nx: x, nz: z } = collide(st(), riding, { x, y, z }, x + dx * 0.07, z + dz * 0.07));
      const floor = floorUnder(st(), x, z, y, riding).y;
      y = floor > y ? y + (floor - y) * 0.2 : floor;
    }
    return { x: x - origin.x, z: z - origin.z, y };
  }
  const isThere = (at: Spot, to: Spot, off = 0.5) => Math.hypot(at.x - to.x, at.z - to.z) < off;

  it('is a level field as far as one can walk, with a road through it from the north to the drawbridge', () => {
    for (let i = 0; i < 48; i++) for (const far of [0.4, 0.7, 1]) {
      const y = height({ x: Math.sin(i / 24 * Math.PI) * dest.radius * far, z: Math.cos(i / 24 * Math.PI) * dest.radius * far });
      expect([0, PLATE_TOP].some((level) => Math.abs(y - level) < 1e-3) || y === PLATFORM.top, `${i} ${far}`).toBe(true);
    }
    const { road, roadEnd, foot } = planOf(id);
    expect(roadEnd).toBeLessThan(arrivalOf(id) - 8);
    for (const { x, z } of road) expect(height({ x, z })).toBeCloseTo(PLATE_TOP, 6);
    const own = road.filter(({ x }) => x === 0).map(({ z }) => z).sort((a, b) => b - a);
    own.slice(1).forEach((z, i) => expect(own[i] - z).toBeCloseTo(PLATE_LONG, 9)); // plate to plate
    expect(foot - own[0] - PLATE_LONG / 2).toBeGreaterThan(0.5);
    expect(foot - own[0] - PLATE_LONG / 2).toBeLessThan(0.7);
  });

  it('has room for all who come there and all that is set down', () => {
    expectRoom('the arrival', { x: 0, z: arrivalOf(id) }, 2);
    for (const [who, at] of Object.entries(cast)) expectRoom(who, at, 1.2);
    if (cedric) expectRoom('Cedric', cedric, 1.2);
    for (const e of engines) expectRoom(e.type, e, Math.max(BUILDABLE_BY_ID[e.type].size[0], BUILDABLE_BY_ID[e.type].size[2]) / 2 + 0.6);
    if (model) expectRoom('the finished jail', model, 3);
    if (tower) for (const at of along(tower.from, tower.to)) expectRoom("the tower's lane", at, halvesOf(tower.type).along + 0.3);
    if (column) for (const at of along(column.from, column.to, 60)) expectRoom("the soldiers' way", at, 1);
    if (gates) expectRoom('before the bridge, where that is worked from', gates.drawbridge, gates.drawbridge.r - 1.5);
    for (const at of markersOf(id)) expectRoom('a marker', at, 2);
    for (const course of coursesOf(id)) course.slice(1).forEach((to, i) => { for (const at of along(course[i], to)) expectRoom('the ring race', at, 2.5); });
  });

  it('has every place a step sends the player to where they can walk to it', () => {
    for (const { trigger, objective } of steps) {
      if (!trigger) continue;
      if ('reach' in trigger) expectRoom(objective, trigger.reach, Math.min(1, trigger.reach.r));
      if ('build' in trigger && trigger.site) expectRoom(objective, trigger.site, trigger.site.r + 1);
      if ('place' in trigger) {
        expectRoom(objective, trigger.site, trigger.site.r);
        expect(height(trigger.site)).toBeGreaterThanOrEqual(trigger.floor);
        expect(trigger.floor).toBeGreaterThan(PLATE_TOP + 2); // (nothing at its foot is as high as that)
      }
    }
  });

  it('has its castle at the end of the road, open once the challenge is done, on foot and on horseback', () => {
    useGameStore.setState({ campaign: { [id]: done } });
    const { foot } = planOf(id), hall = { x: 0, z: foot + 9 };
    expect(castleFootOf(id)).toMatchObject(inWorld({ x: 0, z: foot }));
    for (const riding of [false, true]) {
      const at = walk({ x: 0, z: foot - 12 }, hall, riding);
      expect([Math.abs(at.x) < 0.5, at.z > foot + 6, at.y > 2.4], `${riding}`).toEqual([true, true, true]);
    }
  });

  it('is shut to whoever comes before that, where its challenge is about the castle', () => {
    const { foot } = planOf(id), at = walk({ x: 0, z: foot - 12 }, { x: 0, z: foot + 9 }, true);
    expect(at.y > 2.4).toBe(id === 'challenge-5' || id === 'challenge-6');
  });

  it('keeps the woods off the player’s plot, and what stands about off what they build', () => {
    const { x, z } = inWorld({ x: 0, z: arrivalOf(id) + 40 }), all = standingSolids(id), { about } = planOf(id);
    expect(all.length).toBeGreaterThan(60);
    const tree = all[0];
    useGameStore.setState({ claimedWorlds: { [id]: { x: tree.x + 5, z: tree.z, groundY: 0 } } as never });
    const left = standingSolids(id);
    expect(left).not.toContainEqual(tree);
    for (const one of left) expect(Math.max(Math.abs(one.x - tree.x - 5), Math.abs(one.z - tree.z))).toBeGreaterThan(14);
    useGameStore.setState({ claimedWorlds: {} });
    expect(standingSolids(id)).toHaveLength(all.length);
    // a hut on a corner of a camp, and there is no camp
    const camp = about[2], before = solidsIn(id).length, b = { id: 'b1', type: 'barrel', ...inWorld({ x: camp.x + camp.of[0].x, z: camp.z + camp.of[0].z }), rot: 0, built: 1, world: id } as PlacedBuilding;
    useGameStore.setState({ buildings: [b] });
    expect(solidsIn(id)).toHaveLength(before - camp.of.length + 1);
    expect(topUnder(solidsIn(id), x, z, 0, 50)).toBe(-Infinity);
  });

  if (id === 'challenge-3') {
    it('has a ramp up to its platform for whoever pushes a cannon, and battlements that nobody walks through', () => {
      const site = { x: 32, z: -19 }, low = { x: 0, z: PLATFORM.z };
      for (const off of [-2, 0, 2]) {
        const up = walk({ x: 0, z: low.z + off }, { x: site.x, z: low.z + off });
        expect([isThere(up, { x: site.x, z: low.z + off }), up.y]).toEqual([true, expect.closeTo(PLATFORM.top, 2)]);
      }
      // the bare ground under it goes up evenly: a cart stands on that (carts.ts)
      for (let x = 5; x < 24; x += 0.5) expect(height({ x: x + 0.5, z: low.z }) - height({ x, z: low.z })).toBeLessThan(0.15);
      const north = walk(site, { x: site.x, z: site.z - 15 }), east = walk(site, { x: site.x + 15, z: site.z });
      expect([north.z > low.z - PLATFORM.halfZ, east.x < PLATFORM.x + PLATFORM.halfX]).toEqual([true, true]);
      const foe = walk({ x: site.x, z: site.z - 20 }, site);
      expect(foe.y).toBe(0);
    });
  }
});
