// Whether everybody in the eight worlds, and everything the game sets down in them, stands on level ground one can walk
// to. Only the landscapes know, and those are not in the repository (public/assets). So a machine that has them measures
// the ground under every place, into places.measured.json, and everywhere else the tests go by what is written there. A
// place that has been moved since fails them until it is measured anew: `npx vitest run src/game/data/places.test.ts -u`
// on such a machine.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { broughtIn } from '../claims';
import { inFrontOf } from '../facing';
import { indexGround } from '../groundIndex';
import { visitedBake } from '../templateBake';
import { turned } from '../realm/plan';
import { LISTS, LISTS_WORLD } from '../tilt/grounds';
import { valleyFrom } from '../valley';
import { CLAIM_RADIUS } from './buildables';
import { CEDRICS_TOWER, LISTS_ON_A_FEAST_DAY, MODELS } from './dressing';
import { HIDEOUT_AT, HIDEOUTS, SITE_HALF, hideoutSpot } from './hideouts';
import { NPC_BY_ID, NPCS } from './npcs';
import { WORLD_PLACES, type PlacedWorld } from './places';
import { SETTLEMENTS, SETTLEMENT_NODES } from './settlements';
import { CEDRIC_GROUND, CEDRIC_WORLD, inCedricsCamp } from './world';
import { placesIn, resolveDestPoint, WORLD_DESTINATION_BY_ID } from './worlds';

interface Spot { x: number; z: number }
/** a square that has to be level, `half` metres from its middle each way; the middle in metres from the landscape's */
interface Area extends Spot { half: number }
/** ...as it was found to be: how high the ground is in the middle, how much lower and higher it gets, and how many of the
 *  points looked at, half a metre apart, nobody can walk to */
interface Measured extends Area { ground: number; low: number; high: number; outside: number }

/** what more than a person's own metre some places take: the court's dais, John's stockade, Cedric's camp... */
const HALF: Record<string, number> = {
  arrival: 2, king: 6, john: 4.5, cedric: 7, dome: 9.6, hall: 4, steed: 14, plot: CLAIM_RADIUS, redPennant: 0.3, bluePennant: 0.3,
  castle: 13, walls: 8,
};
/** a rise nobody sees in what stands on it */
const LEVEL = 0.2;
/** of the 6,561 points looked at in a hideout's square: the tip of a corner may lie over the valley's border */
const TIP = 2;
const WORLDS = Object.keys(WORLD_PLACES) as PlacedWorld[];

const residentsOf = (world: string) => NPCS.filter((n) => n.world === world);
/** a point of the world, in metres from the middle of its landscape */
function fromMiddle(world: string, at: Spot): Spot {
  const { origin, quarters = 0 } = WORLD_DESTINATION_BY_ID[world];
  return turned({ x: at.x - origin.x, z: at.z - origin.z }, 4 - quarters);
}

/** everything that stands in `world`, and where whoever comes to see somebody there is set down */
function areasOf(world: PlacedWorld): Record<string, Area> {
  const round = (n: number) => Math.round(n * 1000) / 1000 + 0, hideout = HIDEOUT_AT[world];
  const area = (at: Spot, half: number): Area => {
    const { x, z } = fromMiddle(world, at);
    return { x: round(x), z: round(z), half };
  };
  return Object.fromEntries([
    ...Object.entries(placesIn(world)).map(([name, at]) => [name, area(at, HALF[name] ?? 1)] as const),
    ...residentsOf(world).map((n) => [`before ${n.id}`, area(inFrontOf(n), 1)] as const),
    ...(SETTLEMENT_NODES[world] ?? []).map((n, i) => [`${n.kind} ${i}`, area(resolveDestPoint(WORLD_DESTINATION_BY_ID[world], n.x, n.z), 1)] as const),
    ...(hideout ? [[hideout.id, area(hideoutSpot(hideout), SITE_HALF)] as const] : []),
    ...(world === CEDRIC_WORLD ? [["Cedric's siege tower", area(
      inCedricsCamp(CEDRICS_TOWER.x, CEDRICS_TOWER.z), Math.ceil(Math.max(MODELS.siegeTower.size[0], MODELS.siegeTower.size[2])) / 2,
    )] as const] : []),
    // (the way of the two horses there: 36 m long, and six wide with the riders' arms)
    ...(world === LISTS_WORLD ? [-15, -9, -3, 3, 9, 15].map((along) => [`the lists, ${along} m along`, area({ x: LISTS.x, z: LISTS.z + along }, 3)] as const) : []),
    // (and all that is set out about them on a feast day: most of it west of the rail, and a row of pennants and torches on the
    // other side)
    ...(world === LISTS_WORLD ? [-13, 0.5, 14].map((along) => [`west of the lists, ${along} m along`, area({ x: LISTS.x - 6.75, z: LISTS.z + along }, 6.75)] as const) : []),
    ...(world === LISTS_WORLD ? LISTS_ON_A_FEAST_DAY.filter(({ x, what }) => x > 3 && (what === 'torch' || what === 'flagpole')).map(({ x, z }) => [`east of the lists, ${z} m along`, area({ x: LISTS.x + x, z: LISTS.z + z }, 1)] as const) : []),
  ]);
}

const FILE = './places.measured.json';
const measured = (): Record<string, Record<string, Measured>> => JSON.parse(readFileSync(new URL(FILE, import.meta.url), 'utf8'));
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
/** the free ground between two areas: less than nothing where one lies over the other */
const between = (a: Area, b: Area) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) - a.half - b.half;

describe.each(WORLDS)('the places of %s', (world) => {
  const areas = areasOf(world);

  it('are on level ground one can walk to', () => {
    const found = measured()[world];
    // measured where they are now
    expect(Object.fromEntries(Object.entries(found).map(([name, { x, z, half }]) => [name, { x, z, half }])))
      .toEqual(Object.fromEntries(Object.entries(areas).map(([name, { x, z, half }]) => [name, { x: expect.closeTo(x, 2), z: expect.closeTo(z, 2), half }])));
    for (const [name, m] of Object.entries(found)) {
      expect([name, m.low >= -LEVEL, m.high <= LEVEL]).toEqual([name, true, true]);
      expect([name, m.outside <= (m.half === SITE_HALF ? TIP : 0)]).toEqual([name, true]);
    }
  });

  it('leave one another room', () => {
    const { arrival, plot, hall } = areas;
    expect(between(arrival, plot)).toBeGreaterThan(3);
    if (hall) expect(between(hall, plot)).toBeGreaterThan(2);
    // whoever is set down before somebody has nobody else, and no hall, on top of him
    for (const [name, at] of Object.entries(areas).filter(([what]) => what.startsWith('before '))) {
      for (const n of residentsOf(world)) expect([name, n.id, apart(at, fromMiddle(world, n)) > 1.5]).toEqual([name, n.id, true]);
      if (hall) expect([name, between(at, hall) > 0]).toEqual([name, true]);
    }
  });
});

describe("a band's hideout, and Cedric's camp", () => {
  it('are at the heights written down for them', () => {
    for (const site of HIDEOUTS) expect(measured()[site.destination][site.id].ground).toBeCloseTo(site.groundY, 2);
    expect(measured()[CEDRIC_WORLD].cedric.ground).toBe(CEDRIC_GROUND);
  });
});

describe('a settlement', () => {
  /** where whoever sells each deed stood before the worlds were laid out as they are now, in the landscape's units: a
   *  settlement founded at his feet then is brought in to his feet now (game/claims.ts), and by whole steps of 14 m, so that
   *  what was built round him is round him still */
  const BEFORE: Record<string, Spot> = {
    'template-04': { x: 2930.73, z: 10942.8 }, 'template-07': { x: 3960, z: 7053.333 }, 'template-08': { x: 0, z: -200 },
  };

  it('has its plot round whoever sells the deed', () => {
    expect(Object.keys(SETTLEMENTS).sort()).toEqual(Object.keys(BEFORE).sort());
    for (const [world, { giver }] of Object.entries(SETTLEMENTS)) expect(apart(placesIn(world).plot, NPC_BY_ID[giver])).toBe(0);
  });

  it('keeps its houses clear of him when it is brought in from where he stood', () => {
    for (const [world, was] of Object.entries(BEFORE)) {
      const from = resolveDestPoint(WORLD_DESTINATION_BY_ID[world], was.x, was.z), { plot } = placesIn(world);
      for (const steps of [(plot.x - from.x) / CLAIM_RADIUS, (plot.z - from.z) / CLAIM_RADIUS]) {
        expect(Math.abs(steps - Math.round(steps)) * CLAIM_RADIUS).toBeLessThan(0.001);
      }
    }
  });

  it.each(Object.keys(BEFORE).filter((world) => hasFile(WORLD_DESTINATION_BY_ID[world].model)))('lands at his feet on the landscape itself: %s', async (world) => {
    const { heightAt, holds } = await landOf(world), asTold = (x: number, z: number) => { const at = fromMiddle(world, { x, z }); return [at.x, at.z] as const; };
    const from = resolveDestPoint(WORLD_DESTINATION_BY_ID[world], BEFORE[world].x, BEFORE[world].z), { plot } = placesIn(world);
    const landed = broughtIn({
      claim: { ...from, groundY: 0 }, settled: true, pieces: [], goal: plot, standing: [],
      holds: (x, z) => holds(...asTold(x, z)), heightAt: (x, z) => heightAt(...asTold(x, z)),
    });
    expect(apart(landed!, plot)).toBeLessThan(0.001);
  });
});

/** the landscape itself: its ground's height, and what of it one can walk to, in metres from its middle, and not turned as it is in
 *  the realm */
async function landOf(world: string): Promise<{ heightAt(x: number, z: number): number | null; holds(x: number, z: number): boolean }> {
  const dest = WORLD_DESTINATION_BY_ID[world];
  const root = new THREE.Group().add(visitedBake(await loadGlb(dest.model), dest).land);
  root.updateMatrixWorld(true);
  const { heightAt, bounds } = indexGround(root), { origin, quarters = 0 } = dest, { arrival } = placesIn(world);
  const valley = valleyFrom(heightAt, bounds!, { x: arrival.x - origin.x, z: arrival.z - origin.z })!;
  const there = (x: number, z: number) => { const at = turned({ x, z }, quarters); return [at.x, at.z] as const; };
  return { heightAt: (x, z) => heightAt(...there(x, z)), holds: (x, z) => valley.holds(...there(x, z)) };
}

describe('the landscapes themselves', () => {
  it.skipIf(!WORLDS.every((world) => hasFile(WORLD_DESTINATION_BY_ID[world].model)))('are as they were measured', async () => {
    const worlds: string[] = [], to2 = (n: number) => Math.round(n * 100) / 100 + 0;
    for (const world of WORLDS) {
      const { heightAt, holds } = await landOf(world);
      const lines = Object.entries(areasOf(world)).map(([name, area]) => {
        const ground = heightAt(area.x, area.z)!, found: Measured = { ...area, ground: Math.round(ground * 1000) / 1000, low: 0, high: 0, outside: 0 };
        const steps = Math.ceil(area.half / 0.5), step = area.half / steps;
        for (let i = -steps; i <= steps; i++) {
          for (let j = -steps; j <= steps; j++) {
            const x = area.x + i * step, z = area.z + j * step, rise = (heightAt(x, z) ?? NaN) - ground;
            if (!holds(x, z)) found.outside++;
            found.low = Math.min(found.low, rise);
            found.high = Math.max(found.high, rise);
          }
        }
        return `    ${JSON.stringify(name)}: ${JSON.stringify({ ...found, low: to2(found.low), high: to2(found.high) })}`;
      });
      worlds.push(`  ${JSON.stringify(world)}: {\n${lines.join(',\n')}\n  }`);
    }
    await expect(`{\n${worlds.join(',\n')}\n}\n`).toMatchFileSnapshot(FILE);
  });
});
