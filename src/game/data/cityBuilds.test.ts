// What only a city has: that it could be laid so, that nobody is caught in it, and that what is told of it is where its bricks are.
import { describe, expect, it } from 'vitest';
import { clashes, falling, takes } from '@/testing/bricks';
import { trapsIn } from '@/testing/traps';
import { AQUEDUCT, ENGINE_YARD, FALLING, GREAT_CHURCH, GREAT_CHURCH_DOOR, MINE, WATERFALL } from './cityBuilds';
import { BUILDABLE_BY_ID } from './buildables';
import { layOut, PLATE_UNITS, type Build } from './builds';
import { shapeOf } from './shapes';

const PIECES: Record<string, Build> = { great_church: GREAT_CHURCH, aqueduct: AQUEDUCT, waterfall: WATERFALL, mine: MINE, engine_yard: ENGINE_YARD };

describe.each(Object.entries(PIECES))('%s', (id, build) => {
  it('is laid as bricks are: none is in another, none hangs in the air, and each has its color', () => {
    expect(clashes(build.of)).toEqual([]);
    expect(falling(build.of)).toEqual([]);
    expect(build.of.filter(({ colour }) => !colour)).toEqual([]);
  });

  it('is what is built, and catches nobody', () => {
    expect(BUILDABLE_BY_ID[id].made).toBe(build);
    expect(BUILDABLE_BY_ID[id].size).toEqual(layOut(build).size);
    expect(build.of.length).toBeLessThan(id === 'great_church' ? 720 : 150);
    expect(trapsIn(shapeOf(id))).toEqual([]);
  });
});

it('has the door of the church before its boards', () => {
  const boards = layOut(GREAT_CHURCH).bricks.filter(({ what }) => what === 'basic/02_l245300');
  expect(boards).toHaveLength(2);
  expect(GREAT_CHURCH_DOOR.x).toBeCloseTo((boards[0].x + boards[1].x) / 2, 4);
  expect(GREAT_CHURCH_DOOR.z).toBeGreaterThan(boards[0].z);
});

it('carries its water on from one length of the aqueduct to the next, and lets it fall into the basin', () => {
  const wet = ({ of }: Build) => of.filter(({ colour }) => ['#4f93c4', '#5aa0d0'].includes(colour!)).map(takes), high = (build: Build) => Math.max(...wet(build).map(({ y1 }) => y1));
  expect(high(WATERFALL)).toBeCloseTo(high(AQUEDUCT), 4);
  const channel = wet(AQUEDUCT), depth = layOut(AQUEDUCT).size[2] / (8 * AQUEDUCT.unit);
  expect([Math.min(...channel.map(({ z0 }) => z0)), Math.max(...channel.map(({ z1 }) => z1))].map(Math.round)).toEqual([0, Math.round(depth)]);
  expect(FALLING.top / (PLATE_UNITS * WATERFALL.unit)).toBeCloseTo(high(WATERFALL), 1);
  expect(Math.abs(FALLING.x - FALLING.pool.x)).toBeLessThan(0.01);
  expect(FALLING.pool.z - FALLING.pool.wide / 2).toBeLessThan(FALLING.z + 0.4);
});
