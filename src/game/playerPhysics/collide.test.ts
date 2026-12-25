import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collide } from './collide';
import { useGameStore } from '@/game/store/gameStore';
import { cartState } from '@/game/carts';
import { collisionBoxesFor } from '@/game/data/buildables';
import { PLAYER_RADIUS, SIGNPOST, VILLAGE_HUT_HALF, VILLAGE_HUTS } from '@/game/data/world';
import type { PlacedBuilding } from '@/game/types';

/** a piece's own voxel boxes (collisionShapes.ts), which the browser fetches from public/assets/collision.json and the
 *  unit environment never loads: given to it here only while a test sets them */
type ShapeBox = { cx: number; cy: number; cz: number; hx: number; hy: number; hz: number };
const SHAPES = vi.hoisted(() => ({ on: null as Record<string, ShapeBox[]> | null }));
vi.mock('@/game/collisionShapes', async (original) => {
  const real = await original<typeof import('@/game/collisionShapes')>();
  return {
    ...real,
    shapeFor: (type: string) => (SHAPES.on ? real.shapesFrom(SHAPES.on)[type] ?? null : real.shapeFor(type)),
    shapesLoaded: () => !!SHAPES.on || real.shapesLoaded(),
  };
});

const st = () => useGameStore.getState();
/** a step to (x, z) on foot, the feet on the ground */
const step = (x: number, z: number, feetY = 0) => collide(st(), false, { x, y: feetY, z }, x, z);
/** (x, z) in a turned box's own frame: +x along (cos yaw, -sin yaw), +z along (sin yaw, cos yaw) */
const local = (x: number, z: number, b: { x: number; z: number; yaw: number }) => {
  const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  return { u: dx * c - dz * s, v: dx * s + dz * c };
};

afterEach(() => {
  cartState.pushingId = null;
  cartState.hitchedId = null;
  useGameStore.setState({ buildings: [], nodes: [] });
});

describe("the player's step into the village's huts and the signpost", () => {
  it('is put back out of a turned hut along its own nearer side, by his radius', () => {
    useGameStore.setState({ buildings: [], nodes: [] });
    for (const hut of VILLAGE_HUTS) {
      // 0.4 m in from its own +x side, 0.3 m along it
      const u = VILLAGE_HUT_HALF - 0.4, v = 0.3, c = Math.cos(hut.yaw), s = Math.sin(hut.yaw);
      const { nx, nz } = step(hut.x + u * c + v * s, hut.z - u * s + v * c);
      const out = local(nx, nz, hut);
      expect(out.u).toBeCloseTo(VILLAGE_HUT_HALF + PLAYER_RADIUS, 9);
      expect(out.v).toBeCloseTo(v, 9);
    }
  });

  it("is put back out of the signpost's board, and not when he is above it", () => {
    useGameStore.setState({ buildings: [], nodes: [] });
    const { nx, nz } = step(SIGNPOST.x + 0.1, SIGNPOST.z - 0.05);
    expect([nx, nz]).toEqual([SIGNPOST.x + 0.1, SIGNPOST.z - 0.15 - PLAYER_RADIUS]);
    expect(step(SIGNPOST.x + 0.1, SIGNPOST.z - 0.05, 1.9)).toEqual({ nx: SIGNPOST.x + 0.1, nz: SIGNPOST.z - 0.05 });
  });
});

describe('the player walking at a cart he has taken up', () => {
  const cart = (type: string): PlacedBuilding => ({ id: 'c1', type, x: 12, z: 41.6, y: 0, rot: 0, world: null });

  it('is not stopped by where it stood: he drives it, wherever it is now', () => {
    for (const [type, key] of [['warcart', 'pushingId'], ['bladecart', 'hitchedId']] as const) {
      useGameStore.setState({ buildings: [cart(type)], nodes: [] });
      // a step into its stored box: put back out while it stands there ...
      expect(step(12, 41.8)).not.toEqual({ nx: 12, nz: 41.8 });
      // ... and taken while it is pushed or hitched
      cartState[key] = 'c1';
      expect(step(12, 41.8)).toEqual({ nx: 12, nz: 41.8 });
      cartState[key] = null;
    }
  });

  it('is still stopped by another cart standing', () => {
    useGameStore.setState({ buildings: [cart('warcart'), { ...cart('bladecart'), id: 'c2', x: 20 }], nodes: [] });
    cartState.pushingId = 'c1';
    expect(step(20, 41.8)).not.toEqual({ nx: 20, nz: 41.8 });
  });
});

describe('the player walking at a Castle Wall with its own boxes', () => {
  // G-15b · collision.json's 'stonewall' (scripts/gen-collision.mjs), copied: CI has not got public/assets. Its stone
  // at a walker's height: four low boxes, two at each end, and between them three taller ones — the middle one thinner
  // than the low ones it meets, and bridging the gap between the two inner ones
  const STONEWALL: ShapeBox[] = [
    { cx: -3.6, cy: 1.188, cz: -0.969, hx: 0.4, hy: 1.188, hz: 0.431 }, { cx: -1.4, cy: 1.188, cz: -0.969, hx: 0.6, hy: 1.188, hz: 0.431 },
    { cx: 1.4, cy: 1.188, cz: -0.969, hx: 0.6, hy: 1.188, hz: 0.431 }, { cx: 3.6, cy: 1.188, cz: -0.969, hx: 0.4, hy: 1.188, hz: 0.431 },
    { cx: -2.6, cy: 2.64, cz: -0.862, hx: 0.6, hy: 2.64, hz: 0.323 }, { cx: 0, cy: 2.508, cz: -0.862, hx: 0.8, hy: 2.508, hz: 0.323 },
    { cx: 2.6, cy: 2.64, cz: -0.862, hx: 0.6, hy: 2.64, hz: 0.323 }, { cx: -2.2, cy: 1.848, cz: -1.292, hx: 0.2, hy: 0.528, hz: 0.108 },
    { cx: -3.6, cy: 3.828, cz: -0.862, hx: 0.4, hy: 1.452, hz: 0.323 }, { cx: -1.4, cy: 3.696, cz: -0.862, hx: 0.6, hy: 1.32, hz: 0.323 },
    { cx: 1.4, cy: 3.696, cz: -0.862, hx: 0.6, hy: 1.32, hz: 0.323 }, { cx: 3.6, cy: 3.828, cz: -0.862, hx: 0.4, hy: 1.452, hz: 0.323 },
    { cx: 0, cy: 3.696, cz: 0.431, hx: 4, hy: 0.264, hz: 0.969 }, { cx: -1.8, cy: 5.148, cz: -0.862, hx: 0.2, hy: 0.132, hz: 0.323 },
    { cx: -0.8, cy: 5.148, cz: -0.862, hx: 0.4, hy: 0.132, hz: 0.323 }, { cx: 0.8, cy: 5.148, cz: -0.862, hx: 0.4, hy: 0.132, hz: 0.323 },
  ];
  const FILE = fileURLToPath(new URL('../../../public/assets/collision.json', import.meta.url));
  beforeEach(() => { SHAPES.on = { stonewall: STONEWALL }; });
  afterEach(() => {
    SHAPES.on = null;
    useGameStore.setState({ destination: null });
  });

  it('never ends beyond its far face — straight at it and on a slant, from either side, at home and at a destination', () => {
    if (fs.existsSync(FILE)) expect(JSON.parse(fs.readFileSync(FILE, 'utf8')).stonewall).toEqual(STONEWALL);
    // the wall's stone where a walker meets it (below his head), along z from its middle: its north face, its south
    const stone = collisionBoxesFor('stonewall', 0).filter((b) => b.yBase < 1.8);
    const north = Math.min(...stone.map((b) => (b.oz ?? 0) - b.hz)), south = Math.max(...stone.map((b) => (b.oz ?? 0) + b.hz));
    // the wall (rot 0) at home, and at The River Landing on its ground, as the probes laid it; the player's feet there
    const T3 = 'template-03', Y3 = 13.31409680950928;
    const walk = (world: string | null, feet: number, x0: number, z0: number, dx: number, dz: number) => {
      const X = world ? 1548 : 30, Z = world ? 949.4 : -30;
      useGameStore.setState({
        nodes: [], destination: world,
        buildings: [{ id: 'w', type: 'stonewall', x: X, z: Z, y: world ? Y3 : 0, rot: 0, built: 1, world }],
      });
      let x = X + x0, z = Z + z0;
      const n = Math.hypot(dx, dz);
      for (let i = 0; i < 160; i++) ({ nx: x, nz: z } = collide(st(), false, { x, y: feet, z }, x + (dx / n) * 0.07, z + (dz / n) * 0.07));
      return { x: x - X, z: z - Z };
    };
    // each walk: where he starts, along the wall and off it, and his way — the skeptic's (wave 77.2), which went through
    // on every slant and, at a destination, straight on 0.36 m along it, where a low box's end and the middle box meet
    const walks: [string, string | null, number, number, number, number, number][] = [
      ['at a destination, from the north, straight, 1 m along', T3, 13.68, -1, -5, 0, 1],
      ['at a destination, from the south, straight, 0.5 m along', T3, 13.31, 0.5, 5, 0, -1],
      ['at a destination, from the north, straight, 0.36 m along', T3, 13.68, 0.36, -3, 0, 1],
      ['at a destination, from the north, on a slant from 0.36 m along', T3, 13.68, 0.36, -3, -0.24, 0.97],
      ['at a destination, from the north, on a slant from 0.6 m along', T3, 13.31, 0.6, -3, -0.24, 0.97],
      ['at a destination, from the south, on a slant from 0.6 m along', T3, 13.31, 0.6, 3, -0.24, -0.97],
      ['at home, from the north, straight, 0.36 m along', null, 0, 0.36, -3, 0, 1],
      ['at home, from the north, on a slant from 0.36 m along', null, 0, 0.36, -3, -0.24, 0.97],
      ['at home, from the south, on a slant from 0.6 m along', null, 0, 0.6, 3, -0.24, -0.97],
    ];
    const through: string[] = [], inStone: string[] = [];
    for (const [label, world, feet, x0, z0, dx, dz] of walks) {
      const end = walk(world, feet, x0, z0, dx, dz);
      if (dz > 0 ? end.z > south : end.z < north) through.push(`${label}: ends ${end.z.toFixed(2)} off its middle`);
      // and his body clear of the stone where he stopped (outOfPlaced's own test of a box, his radius round it)
      const r = PLAYER_RADIUS - 1e-6;
      if (stone.some((b) => Math.abs(end.x - (b.ox ?? 0)) < b.hx + r && Math.abs(end.z - (b.oz ?? 0)) < b.hz + r)) {
        inStone.push(`${label}: ends ${end.x.toFixed(2)}, ${end.z.toFixed(2)}`);
      }
    }
    expect(through).toEqual([]);
    expect(inStone).toEqual([]);
  });
});
