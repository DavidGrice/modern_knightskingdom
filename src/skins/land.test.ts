// What the painters of maps have in common: where a hill is set up, and what one sees on a cell that is larger than what is on it.
// What each of them makes of it is tried in maps.test.ts.
import { describe, expect, it } from 'vitest';
import { kindNumber, oblongPatch, pieceOf, roundPatch, stripPatch, type Box, type Built, type Land, type LandKind } from '@/lib/land';
import { eachCell, hills, partWith, type Cell } from './land';

const box = (minX: number, minZ: number, maxX: number, maxZ: number): Box => ({ minX, minZ, maxX, maxZ });
const bare = (beyond: LandKind): Land => ({ beyond, patches: [], trees: [], ways: [], built: [] });
const HALF = 120, all = box(-HALF, -HALF, HALF, HALF);
const points = { x0: -HALF - 40, z0: -HALF - 40, step: 1, cols: 2 * HALF + 81, rows: 2 * HALF + 81 };
const over = <T>(of: (x: number, z: number) => T): T[] => Array.from({ length: points.cols * points.rows }, (_, n) => of(points.x0 + (n % points.cols), points.z0 + Math.floor(n / points.cols)));
/** a land that is so high, and made of this */
const raised = (height: (x: number, z: number) => number, kind: (x: number, z: number) => LandKind = () => 'grass'): Land => (
  { ...bare('grass'), grid: { ...points, kinds: Uint8Array.from(over((x, z) => kindNumber(kind(x, z)))) }, relief: { ...points, heights: Float32Array.from(over(height)) } }
);

describe('the hills', () => {
  const EVERY = 10, on = (land: Land, part = all, size = 5) => hills(pieceOf(land, part), EVERY, 0.16, () => size);
  /** a dome so wide and so high */
  const dome = (wide: number, high: number) => (x: number, z: number): number => Math.max(0, high * (1 - (Math.hypot(x, z) / wide) ** 2));

  it('stand where the land rises, and not where it is level', () => {
    expect(on(bare('grass'))).toEqual([]);
    expect(on(raised(() => 7))).toEqual([]);
    const found = on(raised(dome(60, 30)));
    expect(found.length).toBeGreaterThan(40);
    for (const { x, z } of found) expect(Math.hypot(x, z)).toBeLessThan(64);
    expect(new Set(found.map(({ x, z }) => `${Math.floor(x / EVERY)},${Math.floor(z / EVERY)}`)).size).toBe(found.length); // (one to a square)
  });

  it('are none on a step, however steep that is', () => {
    expect(on(raised((x) => (x < 0 ? 0 : 0.6)))).toEqual([]);
    expect(on(raised((x) => (x < 0 ? 0 : 6))).length).toBeGreaterThan(10); // (a cliff is one)
  });

  it('are found where only a narrow strip of the land rises', () => {
    // (six metres of a bank that runs along the whole of it: a throw in twenty-four hits it)
    const bank = on(raised((x) => 5 * Math.min(1, Math.max(0, (x - 2) / 6))), all, 3);
    expect(bank.length).toBeGreaterThan(12);
    for (const { x } of bank) expect(x > 0 && x < 10).toBe(true);
    // (two metres of one: a throw in five hits it, and in each square there are four of them)
    expect(on(raised((x) => 2 * Math.min(1, Math.max(0, (x - 4) / 2))), all, 3).length).toBeGreaterThan(15);
  });

  it('are none on what is laid or built, nor so near to it that they would hide it', () => {
    const yard = (x: number, z: number): LandKind => (Math.max(Math.abs(x), Math.abs(z)) < 20 ? 'floor' : 'grass'), found = on(raised(dome(60, 30), yard));
    expect(found.length).toBeGreaterThan(20);
    for (const { x, z } of found) expect(Math.max(Math.abs(x), Math.abs(z))).toBeGreaterThan(22);
  });

  it('are crags of rock, and peaks of snow', () => {
    const kinds: [LandKind, string | undefined][] = [['grass', 'hill'], ['moss', 'hill'], ['earth', 'hill'], ['rock', 'crag'], ['ochre', 'crag'], ['snow', 'peak'], ['water', undefined], ['floor', undefined], ['none', undefined]];
    for (const [kind, picture] of kinds) expect([kind, [...new Set(on(raised(dome(60, 30), () => kind)).map((stand) => stand.picture))]]).toEqual([kind, picture ? [picture] : []]);
  });

  it('are the same whichever square of a map they are looked for on', () => {
    const land = raised((x, z) => 9 * Math.sin(x / 13) * Math.cos(z / 17)), whole = on(land).map((hill) => JSON.stringify(hill)).sort();
    const squares = [-120, -80, -40, 0, 40, 80].flatMap((x) => [-120, -80, -40, 0, 40, 80].map((z) => box(x, z, x + 40, z + 40)));
    const parts = squares.flatMap((part) => on(land, part).filter(({ x, z }) => x >= part.minX && x < part.maxX && z >= part.minZ && z < part.maxZ)).map((hill) => JSON.stringify(hill)).sort();
    expect(whole.length).toBeGreaterThan(100);
    expect(parts).toEqual(whole);
  });
});

describe('a land in cells', () => {
  /** what is on each cell, by its number to the east and to the south */
  const cells = (land: Land, every: number, part = all): Map<string, Cell> => {
    const found = new Map<string, Cell>();
    eachCell(pieceOf(land, part), every, (col, row, cell) => found.set(`${col},${row}`, cell));
    return found;
  };
  const near = [[1, 0], [-1, 0], [0, 1], [0, -1]], corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  /** all the cells one gets to from one of them, over those that let one through: by their corners as well, if it says so */
  const reach = (found: Map<string, Cell>, from: string, through: (cell: Cell) => boolean, steps = near): Set<string> => {
    const seen = new Set([from]), open = [from];
    for (let at = open.pop(); at; at = open.pop()) {
      const [col, row] = at.split(',').map(Number);
      for (const [dx, dz] of steps) {
        const next = `${col + dx},${row + dz}`, cell = found.get(next);
        if (cell && !seen.has(next) && through(cell)) { seen.add(next); open.push(next); }
      }
    }
    return seen;
  };
  const count = (found: Map<string, Cell>, ...what: Cell[]) => [...found.values()].filter((cell) => what.includes(cell)).length;

  it('has on each what is in its middle, where nothing is narrower than a cell', () => {
    const land: Land = { ...bare('grass'), patches: [oblongPatch('sand', 0, 0, 20, 20)] }, found = cells(land, 10, box(-40, -40, 40, 40));
    expect([found.get('0,0'), found.get('1,-2'), found.get('2,0'), found.get('-3,0'), count(found, 'sand')]).toEqual(['sand', 'sand', 'grass', 'grass', 16]);
  });

  it.each([3, 5.7, 8.3])('does not lose a tunnel through rock: cells %s metres wide', (every) => {
    // (two chambers and a passage between them, 2.4 m wide, wherever the cells lie)
    for (const z of [0, 1.1, 2.3, 3.7, 5.2]) {
      const isOpen = (x: number, y: number) => Math.hypot(x + 40, y - z) < 11 || Math.hypot(x - 40, y - z) < 11 || (Math.abs(x) < 40 && Math.abs(y - z) < 1.3);
      const mine: Land = { ...bare('rock'), grid: { ...points, kinds: Uint8Array.from(over((x, y) => kindNumber(isOpen(x, y) ? 'earth' : 'rock'))) } }, found = cells(mine, every);
      const at = (x: number) => `${Math.floor(x / every)},${Math.floor(z / every)}`;
      expect([z, reach(found, at(-40), (cell) => cell === 'earth').has(at(40))]).toEqual([z, true]);
    }
  });

  it.each([1.5, 4, 7])('has no gap in a hedge, however narrow it is, but a path through it stays: cells %s metres wide', (every) => {
    const ring = (x: number, z: number) => { const far = Math.max(Math.abs(x), Math.abs(z)); return far >= 30 && far <= 31; };
    const garden = (gap: number): Land => ({ ...bare('grass'), grid: { ...points, kinds: Uint8Array.from(over((x, z) => kindNumber(x > 0 && Math.abs(z) < gap ? 'path' : ring(x, z) ? 'hedge' : 'grass'))) } });
    const out = (land: Land) => reach(cells(land, every), '0,0', (cell) => cell !== 'hedge').has(`${Math.floor(60 / every)},0`);
    expect([out(garden(0)), out(garden(every * 1.6))]).toEqual([false, true]);
    // (nor is one lost that is a little narrower than a cell and goes through the middle of it, for all that there is hedge on it as well)
    const fine = { x0: 0, z0: -20, step: 0.1, cols: 201, rows: 401 }, lane = Uint8Array.from({ length: fine.cols * fine.rows }, (_, n) => (
      kindNumber(Math.abs(fine.z0 + Math.floor(n / fine.cols) * fine.step - every / 2) < every * 0.4 ? 'path' : 'hedge')
    ));
    const found = cells({ ...bare('grass'), grid: { ...fine, kinds: lane } }, every, box(0, -20, 20, 20));
    expect(['1,-1', '1,0', '1,1'].map((at) => found.get(at))).toEqual(['hedge', 'path', 'hedge']);
  });

  it.each([3, 5.7, 12, 14])('has a moat all the way round, and no wider than a cell where it is narrower: cells %s metres wide', (every) => {
    for (const aside of [0, 0.9, 2.2, 3.3, 4.6]) {
      const [cx, cz] = [aside, -aside * 0.7], half = 30, sides = [[0, -half, half, 1.3], [0, half, half, 1.3], [-half, 0, 1.3, half], [half, 0, 1.3, half]];
      const land: Land = { ...bare('grass'), patches: [...sides.map(([x, z, wide, high]) => oblongPatch('bank', cx + x, cz + z, wide + 1.4, high + 1.4)), ...sides.map(([x, z, wide, high]) => oblongPatch('water', cx + x, cz + z, wide, high))] };
      const found = cells(land, every), from = `${Math.floor(cx / every)},${Math.floor(cz / every)}`, dry = reach(found, from, (cell) => cell !== 'water');
      expect([aside, dry.has(`${Math.floor((cx + 80) / every)},${Math.floor(cz / every)}`)]).toEqual([aside, false]);
      expect(count(found, 'water') * every).toBeLessThan(8 * half * (every < 4 ? 2.1 : 1.3)); // (one of three metres may lie half in the one, half in the other)
    }
  });

  it('has a brook that runs aslant in one piece', () => {
    const brook: Land = { ...bare('grass'), patches: [stripPatch('water', [[-90, -30], [-10, 8], [90, 14]], 1.2)] };
    for (const every of [4, 9, 13]) {
      const found = cells(brook, every), wet = [...found].filter(([, cell]) => cell === 'water').map(([at]) => at);
      expect(reach(found, wet[0], (cell) => cell === 'water', [...near, ...corners]).size).toBe(wet.length);
      expect(wet.length).toBeGreaterThan(180 / every - 1);
    }
  });

  it('has a lake about as large as it is, and the isle in it', () => {
    const lake = (r: number): Land => ({ ...bare('grass'), patches: [roundPatch('water', 3, 2, 40), roundPatch('earth', 3, 2, r)] }), found = cells(lake(5), 6), wet = count(found, 'water') * 36;
    expect(wet).toBeGreaterThan(Math.PI * (40 ** 2 - 5 ** 2) * 0.95);
    expect(wet).toBeLessThan(Math.PI * 43 ** 2);
    expect(found.get('0,0')).toBe('earth');
    // (and what the ground of a place itself has is no other than what is laid over it)
    const own: Land = { ...bare('grass'), grid: { ...points, kinds: Uint8Array.from(over((x, z) => kindNumber(Math.hypot(x - 3, z - 2) < 5 ? 'earth' : Math.hypot(x - 3, z - 2) < 40 ? 'water' : 'grass'))) } };
    expect(Math.abs(count(cells(own, 6), 'water') - count(found, 'water'))).toBeLessThan(14);
    expect(cells(own, 6).get('0,0')).toBe('earth');
  });

  it('has a road, and whatever is built, at least a cell wide, the later over the earlier', () => {
    const wall: Built = { kind: 'wall', x: 13, z: 2, turn: 0, halfX: 0.3, halfZ: 30 }, land: Land = { ...bare('grass'), ways: [{ line: [[-90, 1], [90, 1]], half: 1.5 }], built: [wall, { ...wall, kind: 'gate', halfZ: 4 }, { ...wall, kind: 'fence', x: -20 }] };
    const found = cells(land, 8);
    for (let col = -11; col <= 10; col++) if (col !== 1) expect([col, found.get(`${col},0`)]).toEqual([col, 'road']);
    expect([found.get('1,-3'), found.get('1,-1'), found.get('1,0'), found.get('1,3'), found.get('-3,3')]).toEqual(['wall', 'wall', 'gate', 'wall', 'grass']);
  });

  it('is the same on two squares that lie side by side', () => {
    const land: Land = {
      ...raised(() => 0, (x, z) => (Math.sin(x / 9) + Math.cos(z / 7) > 0.8 ? 'rock' : Math.abs(x - z) < 2 ? 'hedge' : 'grass')), ways: [{ line: [[-60, -20], [0, 5], [70, 30]], half: 2 }],
      patches: [stripPatch('water', [[-50, 40], [50, 20]], 1.2)], built: [{ kind: 'house', x: 1, z: 1, turn: 0.4, halfX: 6, halfZ: 4 }],
    };
    const whole = cells(land, 5.7);
    for (const part of [box(-64, -64, 0, 0), box(0, -64, 64, 0), box(-64, 0, 0, 64), box(0, 0, 64, 64)]) for (const [at, cell] of cells(land, 5.7, part)) expect([at, cell]).toEqual([at, whole.get(at)]);
  });
});

it('says how much of a square is taken up by what is on it', () => {
  const field = (x: number, z: number): Built => ({ kind: 'field', x, z, turn: 0, halfX: 5, halfZ: 3 }), square = box(0, 0, 64, 64);
  expect(partWith(square, [field(20, 30)])).toEqual(box(15, 27, 25, 33));
  expect(partWith(square, [field(2, 30), field(40, 62)])).toEqual(box(0, 27, 45, 64));
  expect(partWith(square, [])).toBeNull();
  expect(partWith(square, [field(-5, 30)])).toBeNull(); // (it comes no farther than the edge)
});
