// The arena as it is laid: a floor that is whole, a wall that is shut, and nothing where people get to.
import { describe, expect, it } from 'vitest';
import { clashes, falling } from '@/testing/bricks';
import { ARENA_ENVS } from '../arena';
import { layOut } from '../data/builds';
import { ARENA_RADIUS } from '../data/worlds';
import { buildsOf, EDGE, floorOf, GATE_AT, LAVA, ONTO_THE_WALL, POOLS, TOWERS, WALLS } from './arena';
import { farFrom } from './floors';
import { studsUnder } from './lay';
import { BUILDABLE_BY_ID } from '../data/buildables';

const RINGS = ARENA_ENVS.map(({ id }) => id);
type Stands = (typeof TOWERS)[number];
/** a corner of what stands somewhere, so far to its right and to its front */
const corner = ({ x, z, yaw }: Stands, right: number, front: number) => ({ x: x + right * Math.cos(yaw) + front * Math.sin(yaw), z: z - right * Math.sin(yaw) + front * Math.cos(yaw) });
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe.each(RINGS)('the %s ring', (ring) => {
  it('has a floor on every stud, each once, as far as the wall goes', () => {
    const studs = [...floorOf(ring), ...(ring === 'lava' ? LAVA : [])].flatMap(studsUnder), has = new Set(studs.map((at) => at.join(' ')));
    expect(has.size).toBe(studs.length);
    const reach = Math.max(...studs.map(([x, z]) => farFrom(x, z))), wide = 130;
    expect(reach).toBeGreaterThan(EDGE + 1);
    let all = 0;
    for (let x = -wide; x < wide; x++) for (let z = -wide; z < wide; z++) if (farFrom(x, z) <= reach) all++;
    expect(has.size).toBe(all);
  });

  it('has a wall and towers that could be laid so, in colors of its own', () => {
    const { walls, tower } = buildsOf(ring);
    for (const { of } of walls) expect([clashes(of), falling(of), of.filter(({ colour }) => !colour)]).toEqual([[], [], []]);
    expect([falling(tower.of), tower.of.filter(({ colour }) => !colour)]).toEqual([[], []]);
    expect(buildsOf(ring)).toBe(buildsOf(ring));
  });

  it('has fires on the wall and flags on the towers, not in the air', () => {
    const { walls, tower } = buildsOf(ring), [fires, flags] = [ONTO_THE_WALL(ring).filter(({ what }) => what === 'torch'), ONTO_THE_WALL(ring).filter(({ what }) => what === 'flag')];
    expect([fires.length, flags.length]).toEqual([TOWERS.length + 1, TOWERS.length]);
    for (const { y } of fires) expect(layOut(walls[0]).size[1] - y!).toBeCloseTo(0.42, 2); // (the merlons are a brick higher than the way behind them)
    for (const { y } of flags) expect(layOut(tower).size[1] - y!).toBeCloseTo(0.42, 2);
  });
});

describe('the wall round the arena', () => {
  const pieces = WALLS.flat().sort((a, b) => a.yaw - b.yaw), [wide, , deep] = layOut(buildsOf('earth').walls[0]).size;
  const ends = pieces.map((piece) => [corner(piece, -wide / 2, -deep / 2), corner(piece, wide / 2, -deep / 2)]);

  it('is shut: each piece begins where the one before it ends, from one side of the gate to the other', () => {
    const [w, , d] = BUILDABLE_BY_ID.gatehouse.size;
    for (let i = 1; i < pieces.length; i++) expect(apart(ends[i - 1][1], ends[i][0])).toBeLessThan(0.06);
    // the gate's sides are where the first and the last begin, and it is deep enough to hold them
    for (const [end, side] of [[ends[0][0], 1], [ends[ends.length - 1][1], -1]] as const) {
      expect(Math.abs(end.x - side * (w / 2))).toBeLessThan(0.06);
      expect(Math.abs(end.z - GATE_AT.z)).toBeLessThan(d / 2);
    }
  });

  it('stands where nobody gets to, and so do the towers in it and the gate', () => {
    for (const piece of pieces) expect(Math.hypot(piece.x, piece.z) - deep / 2).toBeGreaterThan(EDGE);
    const [across] = layOut(buildsOf('earth').tower).size;
    for (const { x, z } of TOWERS) expect(Math.hypot(x, z) - across / 2).toBeGreaterThan(EDGE - 1e-6);
    expect(GATE_AT.z - BUILDABLE_BY_ID.gatehouse.size[2] / 2).toBeCloseTo(EDGE, 9);
  });

  it('has no two towers nearer to each other than others, or than to the gate', () => {
    const all = [0, ...TOWERS.map(({ yaw }) => yaw), 2 * Math.PI], steps = all.slice(1).map((yaw, i) => yaw - all[i]);
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.11);
  });
});

it('has its pools where one can walk round them', () => {
  for (const { x, z, r } of POOLS) expect([Math.hypot(x, z) + r < ARENA_RADIUS - 3, Math.hypot(x, z) - r > 13]).toEqual([true, true]);
});
