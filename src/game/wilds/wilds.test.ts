// The wild places: land that is the open country's at their edge, bricks that could be laid so, and ways that one can go.
import { describe, expect, it } from 'vitest';
import { clashes, falling } from '@/testing/bricks';
import { ROAD_HALF } from '../realm/country';
import { countryY } from '../realm/country';
import { alongLine, longOf } from '../realm/lines';
import { GATES } from '../realm/lines.data';
import { boxOf, isWild, LOTS, type RealmPlace } from '../realm/plan';
import { PLAYER_RADIUS } from '../data/world';
import { roomFor, within } from '../solidGeometry';
import { solidsIn } from '../solids';
import { bricksSolidIn, woodsIn } from '../ownPlaces';
import { wildPlace, WILD_PLACES } from '.';
import { PLATE, STUD } from './helpers';
import { bricksOf, giantsOf, treesOf } from './laid';
import { latticeOf, wildGround, wildY } from './land';

/** what a place's bricks may stand on that is no brick: its own list of what holds them, if there is more than the ground */
describe.each(WILD_PLACES)('%s', (place) => {
  const { x: ox, z: oz, halfX, halfZ } = LOTS[place], plan = wildPlace(place)!;

  it('is told to be wild, so that the country goes on under it', () => {
    expect(isWild(place)).toBe(true);
    expect((Object.keys(LOTS) as RealmPlace[]).filter(isWild).sort()).toEqual([...WILD_PLACES].sort());
  });

  it('is the open country at its edge, to the hair', () => {
    for (let s = -1; s <= 1; s += 0.01) for (const [x, z] of [[s * halfX, -halfZ], [s * halfX, halfZ], [-halfX, s * halfZ], [halfX, s * halfZ]]) {
      expect(wildY(place, x, z)).toBeCloseTo(countryY(ox + x, oz + z), 4);
    }
    const { step, cols } = latticeOf(place), { position } = wildGround(place);
    expect([4 % step, position.length / 3]).toEqual([0, cols * ((2 * halfZ) / step + 1)]);
  });

  it('is laid of bricks that are not in one another, and that something holds', () => {
    const all = bricksOf(place), groundOf = (x: number, z: number): number => wildY(place, x * STUD, z * STUD) / PLATE;
    expect(clashes(all)).toEqual([]);
    const tops = giantsOf(place).filter(({ worn }) => worn);
    expect(falling(all, (_, { x0, x1, z0, z1, y0 }) => (
      [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].some(([x, z]) => y0 <= groundOf(x, z) + 0.6) || tops.some((it) => Math.hypot(it.x - x0 * STUD, it.z - z0 * STUD) < 2.4 * it.scale)
    )).slice(0, 8)).toEqual([]);
  });

  it('has a way in from the road, and ways that nothing stands on, and none of them is too steep', () => {
    const gate = GATES[place];
    // (no road goes to the Ember Isle: there one comes in from the landing stage)
    if (gate) expect([plan.wayIn[0][0] + ox, plan.wayIn[0][1] + oz]).toEqual([expect.closeTo(gate[0], 0), expect.closeTo(gate[1], 0)]);
    else expect(place).toBe('ember-isle');
    expect(plan.wayIn.at(-1)).toEqual([plan.arrival.x, plan.arrival.z]);
    const solids = solidsIn(place), rounds = woodsIn(place), blocked: string[] = [];
    for (const line of [plan.wayIn, ...plan.ways]) {
      for (let s = 0; s <= longOf(line); s += 0.5) {
        const { x, z } = alongLine(line, s), y = wildY(place, x, z), near = within(solids, ox + x, oz + z, 3);
        if (!roomFor(near, rounds.filter((it) => Math.hypot(it.x - ox - x, it.z - oz - z) < 4), ox + x, oz + z, { r: PLAYER_RADIUS * 1.8, low: y + 0.6, high: y + 2.6 })) blocked.push(`${x.toFixed(1)} ${z.toFixed(1)}`);
        const next = alongLine(line, s + 2);
        expect(Math.abs(wildY(place, next.x, next.z) - y) / 2, `${x} ${z}`).toBeLessThan(0.75);
      }
    }
    expect(blocked).toEqual([]);
  });

  it('keeps its trees off its bricks and within its square', () => {
    const { tall, low } = treesOf(place), box = boxOf(LOTS[place]), solids = bricksSolidIn(place, 1, { maze: -1, thanked: -1, dug: {}, chess: null, beaten: [], riddles: [], taken: {}, won: [] });
    expect(ROAD_HALF).toBeGreaterThan(1);
    for (const { x, y, z } of [...tall, ...low]) {
      expect(Math.min(ox + x - box.x0, box.x1 - ox - x, oz + z - box.z0, box.z1 - oz - z)).toBeGreaterThan(8);
      expect(roomFor(within(solids, ox + x, oz + z, 2), [], ox + x, oz + z, { r: 0.8, low: y + 0.5, high: y + 4 }), `a tree at ${x} ${z}`).toBe(true);
    }
  });
});
