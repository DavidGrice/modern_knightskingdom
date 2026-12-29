// What of the original's models is solid (pieceShapes.measured.json): measured here from the files themselves, on a machine
// that has them, and held to on one that has not. And what the game makes of that.
import { describe, expect, it } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { solidOf } from '@/testing/solids';
import { trapsIn } from '@/testing/traps';
import { ownToWorld } from '@/lib/math';
import { modelName } from '@/lib/modelName';
import { standUpright } from '@/lib/obj/standUpright';
import { UNIT } from '@/lib/scale';
import { BUILDABLES, heightOf } from './buildables';
import { layOut } from './builds';
import SIZES from './modelSizes.measured.json';
import { measured, urlOf, type ModelFile } from './modelSizes';
import SHAPES from './pieceShapes.measured.json';
import { boxShape, buildShape, CELL, joined, modelShape, shapeOf, tentShape, type Block, type Measured, type Shape } from './shapes';

const FILES = Object.keys(SIZES) as ModelFile[];

describe('what is solid of the models that are built or stand about', () => {
  it('has been measured of every one, and is nowhere outside of it', () => {
    expect(Object.keys(SHAPES)).toEqual(FILES);
    const off: string[] = [];
    for (const [file, { from, solid, opens = [], spans = [] }] of Object.entries(SHAPES as unknown as Record<ModelFile, Measured>)) {
      const [w, h, d] = measured(file as ModelFile), ends = [w / 2, h, d / 2];
      for (const box of [...solid, ...opens, ...spans]) {
        const low = [from[0] + box[0] * CELL[0], box[1] * CELL[1], from[1] + box[2] * CELL[2]];
        const high = [from[0] + box[3] * CELL[0], box[4] * CELL[1], from[1] + box[5] * CELL[2]];
        // (a cell at its edge may be half outside, and is no larger than a cell)
        const outside = [0, 1, 2].some((i) => low[i] >= ends[i] || high[i] <= (i === 1 ? 0 : -ends[i]) || high[i] <= low[i]
          || high[i] > ends[i] + CELL[i] || low[i] < (i === 1 ? 0 : -ends[i] - CELL[i]));
        if (outside) off.push(`${file}: ${box}`);
      }
    }
    expect(off).toEqual([]);
  });

  it.skipIf(!FILES.every((file) => hasFile(urlOf(file))))('is as it was measured (this machine only)', async () => {
    const lines: string[] = [];
    for (const file of FILES) {
      const units = BUILDABLES.flatMap(({ made }) => (made?.of.length === 1 && made.of[0].what === file ? [made.unit] : []));
      const shape = solidOf(standUpright(modelName(urlOf(file)), await loadGlb(urlOf(file)), 1), [...new Set(units)]);
      lines.push(`  ${JSON.stringify(file)}: ${JSON.stringify(shape)}`);
    }
    await expect(`{\n${lines.join(',\n')}\n}\n`).toMatchFileSnapshot('./pieceShapes.measured.json');
  }, 300_000);
});

const holds = ({ blocks }: Shape, x: number, y: number, z: number) => (
  blocks.some(([x0, y0, z0, x1, y1, z1]) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1)
);
const near = (block: Block) => block.map((v) => expect.closeTo(v, 6));

describe('what is solid of a piece', () => {
  it('is real volumes, none of them outside of the ground it takes, or higher than it is', () => {
    for (const { id, size, made, burns, hung } of BUILDABLES) {
      const shape = shapeOf(id), [mw, , md] = made && !burns && !hung ? layOut(made).size : size;
      expect(shape.blocks.length, id).toBeGreaterThan(0);
      for (const [x0, y0, z0, x1, y1, z1] of shape.blocks) {
        expect(x1 > x0 && y1 > y0 && z1 > z0, id).toBe(true);
        expect(Math.max(-x0, x1), `${id}, how broad`).toBeLessThanOrEqual(mw / 2 + 0.003);
        expect(Math.max(-z0, z1), `${id}, how deep`).toBeLessThanOrEqual(md / 2 + 0.003);
        expect(Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)), id).toBeLessThanOrEqual(shape.reach + 1e-9);
        expect(y0 >= shape.low && y1 <= shape.top, id).toBe(true);
      }
      if (id !== 'banner') expect(shape.low, `${id} stands on the ground`).toBeLessThan(0.15); // (that hangs from two pegs)
      expect(shape.top, id).toBeLessThanOrEqual(heightOf(id) + 0.003);
    }
  });

  it('leaves no place that somebody could not get out of, round whom it was built', () => {
    for (const { id } of BUILDABLES) expect(trapsIn(shapeOf(id, true)), id).toEqual([]);
  });

  it('is the walk of a castle wall behind its battlements, and the way through a gate', () => {
    const wall = shapeOf('stonewall');
    expect([holds(wall, 0.2, 1, -0.8), holds(wall, 0.2, 1, 0.5), holds(wall, 0.2, 3.7, 0.5)], 'its shaft, under its walk, and the walk').toEqual([true, false, true]);
    expect([holds(wall, 1.2, 5, -0.8), holds(wall, 0, 5, -0.8), holds(wall, 0, 4.5, -0.8)], 'a merlon, and between two').toEqual([true, false, true]);
    const [shut, open] = [shapeOf('gate'), shapeOf('gate', true)];
    for (const gate of [shut, open]) expect([-1.8, 1.8].map((x) => holds(gate, x, 1, 0)), 'its posts').toEqual([true, true]);
    expect([holds(shut, 0.3, 1, 0), holds(open, 0.3, 1, 0), holds(open, 0.3, 4.6, 0)], 'its portcullis, and the arch over it').toEqual([true, false, true]);
    const [bars, ajar] = [shapeOf('door'), shapeOf('door', true)];
    expect([holds(bars, 0, 1, 0.18), holds(bars, 0.25, 1, 0.18), holds(ajar, 0, 1, 0.18), holds(ajar, 0.9, 1, 0)], 'a bar of a door, between two of them, and its post').toEqual([true, false, false, true]);
  });

  it('is so many times as large as the piece is placed, and the same one whenever it is asked for', () => {
    const once = shapeOf('barrel'), twice = shapeOf('barrel', false, 2);
    expect(twice.blocks).toEqual(once.blocks.map((block) => near(block.map((v) => v * 2) as unknown as Block)));
    expect([twice.reach, twice.top]).toEqual([expect.closeTo(once.reach * 2, 6), expect.closeTo(once.top * 2, 6)]);
    expect(shapeOf('barrel', false, 2)).toBe(twice);
    expect(shapeOf('barrel')).toBe(once);
  });

  it('is all of what is no build yet, and a box of a metre for what it knows nothing of', () => {
    const jail = BUILDABLES.find(({ id }) => id === 'c6_jail')!;
    expect(shapeOf('c6_jail')).toEqual(boxShape(jail.size));
    expect(shapeOf('no-such-piece').blocks).toEqual([[-0.5, 0, -0.5, 0.5, 1, 0.5]]);
  });

  it('is of a build as much as of its bricks, each where it is laid and turned as it is', () => {
    const crate = modelShape('scenery/l301500', UNIT); // three studs by four
    const build = buildShape({ unit: UNIT, of: [
      { what: 'scenery/l301500', at: [0, 0, 0] }, { what: 'scenery/l301500', at: [5, 0, 0], turn: 1 }, { what: 'scenery/l301500', at: [0, 6, 0] },
    ] });
    // (from the corner of the build: nine studs broad, four deep)
    for (const [x, y, z, there] of [
      [-4, 0.1, 0, true], [-4, 0.9, 0, true], [-1.2, 0.1, 0, false], [0.7, 0.1, 0, true], [4.2, 0.1, 0, true], [2.5, 0.9, 0, false], [2.5, 0.1, 1.7, false],
    ] as const) expect(holds(build, x * 0.35, y, z * 0.35), `${x} ${y} ${z}`).toBe(there);
    expect(build.top).toBeCloseTo(6 * 3.2 * UNIT + crate.top, 6);
    // a brick round a corner, which has nothing in one quarter of the square it stands on
    const corner = modelShape('castle/10_l235700', UNIT), y = corner.top / 2;
    for (const turn of [0, 1, 2, 3]) {
      const laid = buildShape({ unit: UNIT, of: [{ what: 'castle/10_l235700', at: [0, 0, 0], turn }] });
      const there = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([u, v]) => {
        const at = ownToWorld({ x: 0, z: 0, turn: turn * Math.PI / 2 }, u * 0.17, v * 0.17);
        return [holds(corner, u * 0.17, y, v * 0.17), holds(laid, at.x, y, at.z)];
      });
      expect(there.map(([own]) => own).filter(Boolean)).toHaveLength(3);
      for (const [own, turned] of there) expect(turned, `turned ${turn}`).toBe(own);
    }
  });
});

describe('boxes for what the game makes itself', () => {
  it('are one for a thing, and a few that get narrower for a tent', () => {
    expect(boxShape([2, 1, 4])).toEqual({ blocks: [[-1, 0, -2, 1, 1, 2]], reach: Math.hypot(1, 2), low: 0, top: 1 });
    const tent = tentShape([3, 1.8, 4]);
    expect([holds(tent, 1.2, 0.3, 0), holds(tent, 1.2, 1, 0), holds(tent, 0.2, 1.7, 1.9), holds(tent, 0.2, 1.7, 2.1)]).toEqual([true, false, true, false]);
    expect([tent.top, tent.low]).toEqual([expect.closeTo(1.8, 9), 0]);
  });
});

describe('boxes that make one', () => {
  it('lie end to end and are as wide as each other, whichever way they lie', () => {
    const rows: Block[] = [0, 1, 2].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z): Block => [x, y, z, x + 1, y + 1, z + 1])));
    expect(joined(rows)).toEqual([[0, 0, 0, 3, 2, 2]]);
    expect(joined([[0, 0, 0, 2, 1, 1], [1, 0, 0, 3, 1, 1]]), 'or reach into each other').toEqual([[0, 0, 0, 3, 1, 1]]);
  });

  it('do not if there is anything between them, or one is wider', () => {
    const apart: Block[] = [[0, 0, 0, 1, 1, 1], [1.1, 0, 0, 2, 1, 1]], wider: Block[] = [[0, 0, 0, 1, 1, 1], [1, 0, 0, 2, 1, 1.5]];
    expect([joined(apart), joined(wider)]).toEqual([apart, wider]);
  });
});
