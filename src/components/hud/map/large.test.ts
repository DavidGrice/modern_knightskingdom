// The large map, painted: its squares join, it has something to show from the first moment on, and the marks lie where they belong.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Land } from '@/lib/land';
import type { MapMark } from '@/lib/mapMarks';
import type { MapStyle, Stand } from '@/skins/skin';
import { browserToPaintIn, pen } from '@/testing/pen';
import { largeMap } from './large';
import type { Look } from './look';
import { wholeDots } from './squares';
import { MARK_ROOM } from './stamps';

const meadow = (changes: Partial<Land> = {}): Land => ({ beyond: 'grass', patches: [], trees: [], ways: [], built: [], ...changes });

/** the squares that were painted, by their scale and where they begin (metres); how long each takes, and what stands on the land */
let painted: string[], took: number, clock = 0, stands: Stand[], signs: string[];
const sign = (name: string) => () => { signs.push(name); };
const style = {
  land: (_, piece, { dots }) => { painted.push(`${dots}: ${piece.box.minX} ${piece.box.minZ}`); clock += took; },
  stands: () => stands, stand: () => {},
  signs: { you: sign('you'), folk: sign('folk'), ally: sign('ally'), foe: sign('foe'), goal: sign('goal') }, pin: (_, mark) => { signs.push(`pin ${mark}`); },
} as Partial<MapStyle> as MapStyle;
const wrong: string[] = [];
beforeAll(() => { browserToPaintIn(wrong); vi.spyOn(performance, 'now').mockImplementation(() => clock); });
afterAll(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
beforeEach(() => { [painted, signs, stands, took, wrong.length] = [[], [], [], 0, 0]; });

type Laid = { left: number; top: number; wide: number; high: number; of: number };
/** a sheet of so many dots, and what is laid on it, in its order: `of` is how large the picture itself is */
function sheet(width: number, height: number) {
  const laid: Laid[] = [], other: unknown[][] = [];
  const { g } = pen((what, ...args) => {
    if (what !== 'drawImage') { other.push([what, ...args]); return; }
    const [picture, left, top, wide = picture.width, high = picture.height] = args as [{ width: number; height: number }, number, number, number?, number?];
    laid.push({ left, top, wide, high, of: picture.width });
  }, wrong, { width, height });
  return { g, laid, other, clean() { laid.length = other.length = 0; } };
}
/** whether every dot of the sheet has one of these pictures on it, and none has two */
function fillsOnce(laid: readonly Laid[], width: number, height: number): boolean {
  const seen = new Uint8Array(width * height);
  for (const { left, top, wide, high } of laid) for (let y = Math.max(0, top); y < Math.min(height, top + high); y++) for (let x = Math.max(0, left); x < Math.min(width, left + wide); x++) seen[y * width + x]++;
  return seen.every((n) => n === 1);
}
const look = (changes: Partial<Look> = {}): Look => ({ x: 3.7, z: -8.2, dots: 2, ...changes });

describe('the land on it', () => {
  it('is painted in squares that lie side by side without a hair between them, whatever it is seen at', () => {
    const map = largeMap(style, 0.5, 1), land = meadow(), scale = wholeDots(2);
    for (const dots of [scale, 2.013, 2.4, 3.1, 1.37]) {
      const { g, laid } = sheet(301, 203);
      while (map.paintLand(g, land, look({ dots }), scale)) laid.length = 0;
      expect(laid.length).toBeGreaterThan(3);
      expect(laid.flatMap(({ left, top, wide, high }) => [left, top, wide, high]).every(Number.isInteger)).toBe(true);
      expect(fillsOnce(laid, 301, 203), `at ${dots}`).toBe(true);
      if (dots === scale) expect(laid.every(({ wide, high, of }) => wide === of && high === of)).toBe(true); // (dot for dot)
    }
    expect(wrong).toEqual([]);
  });

  it('has what it looks at in its middle', () => {
    const map = largeMap(style, 0.5, 1), { g, laid } = sheet(200, 100), scale = wholeDots(2);
    map.paintLand(g, meadow(), look({ x: 10, z: 20, dots: scale }), scale);
    // (the square that begins at the middle of the world, which is ten metres to the left of the sheet's middle and twenty above it)
    expect(laid.map(({ left, top }) => [left, top])).toContainEqual([100 - 10 * scale, 50 - 20 * scale]);
  });

  it('says whether there is more to paint, and paints no longer than there is time for', () => {
    const map = largeMap(style, 0.5, 1), { g } = sheet(800, 600), land = meadow();
    took = 5;
    const goes: number[] = [];
    for (let more = true; more && goes.length < 99;) { const before = painted.length; more = map.paintLand(g, land, look(), wholeDots(2)); goes.push(painted.length - before); }
    expect(goes.slice(0, -2).every((n) => n === 2)).toBe(true); // (eight milliseconds a picture, and each takes five)
    expect(goes.at(-1)).toBe(0);
    expect(new Set(painted).size).toBe(painted.length);
  });

  it('has beneath it what is known of it in other scales, coarse ones first, while it is still being painted, and nothing once it is there', () => {
    const map = largeMap(style, 0.5, 1), land = meadow(), { g, laid, clean } = sheet(300, 200), [far, near, nearer] = [2, 4, 8].map(wholeDots);
    for (const scale of [near, far]) while (map.paintLand(g, land, look({ dots: scale }), scale));
    clean();
    took = 100;
    expect(map.paintLand(g, land, look({ dots: near }), nearer)).toBe(true); // (one steps nearer: at first it is as near as before)
    const sizes = laid.map(({ wide, of }) => wide / of), turns = sizes.filter((size, i) => i === 0 || Math.abs(size - sizes[i - 1]) > 0.1);
    expect(turns.map((size) => Math.round(size * 10) / 10)).toEqual([2, 1, 0.5]);
    const beneath = laid.filter(({ wide, of }) => Math.abs(wide / of - 1) < 0.1);
    expect(fillsOnce(beneath, 300, 200)).toBe(true);
    took = 0;
    while (map.paintLand(g, land, look({ dots: nearer }), nearer)) clean();
    expect(new Set(laid.map(({ wide, of }) => wide / of))).toEqual(new Set([1]));
  });

  it('is remembered in the last three scales it was looked at in', () => {
    const map = largeMap(style, 0.5, 1), land = meadow(), { g } = sheet(200, 200), [a, b, c, d] = [1, 2, 4, 8].map(wholeDots);
    const paint = (dots: number): number => { painted = []; while (map.paintLand(g, land, look({ dots }), dots)); return painted.length; };
    expect([a, b, c].map(paint).every(Boolean)).toBe(true);
    expect([paint(a), paint(b)]).toEqual([0, 0]);
    paint(d); // (now c is the one looked at longest ago)
    expect([paint(a), paint(b), paint(c) > 0]).toEqual([0, 0, true]);
  });

  it('is remembered in the last one alone once the map is closed', () => {
    const map = largeMap(style, 0.5, 1), { g } = sheet(200, 200), land = meadow(), scales = [1, 2, 4].map(wholeDots);
    const seen = (dots: number) => { painted = []; while (map.paintLand(g, land, look({ dots }), dots)); return painted.length; };
    scales.forEach(seen);
    map.tidy();
    expect([seen(scales[2]), seen(scales[1]) > 0]).toEqual([0, true]);
  });

  it('is painted again only where something on it is another, also in the scales it is not looked at in just now', () => {
    const map = largeMap(style, 0.5, 1), { g } = sheet(300, 200), house = { kind: 'house' as const, x: 20, z: 20, turn: 0, halfX: 3, halfZ: 3 }, patches: never[] = [], [far, near] = [2, 4].map(wholeDots);
    const before = meadow({ patches }), after = { ...before, built: [house] };
    const paint = (land: Land, dots: number): string[] => { painted = []; while (map.paintLand(g, land, look({ dots }), dots)); return painted; };
    paint(before, near);
    paint(before, far);
    expect(paint(after, far)).toEqual([`${far}: 0 0`]);
    expect(paint(after, near)).toEqual([`${near}: 0 0`]);
  });

  it('has standing on it what stands there, as large as the land is seen', () => {
    const map = largeMap(style, 0.5, 1), { g, laid } = sheet(400, 400), dots = wholeDots(2);
    stands = [{ x: 0, z: 0, picture: 'oak', size: 3 }];
    while (map.paintLand(g, meadow(), look({ x: 0, z: 0, dots }), dots)) laid.length = 0;
    const [tree, ...more] = laid.filter(({ of }) => of < 60);
    expect([more, tree.left + tree.wide / 2]).toEqual([[], expect.closeTo(200, 0)]);
    const small = tree.wide;
    laid.length = 0;
    map.paintLand(g, meadow(), look({ x: 0, z: 0, dots: 2 * dots }), dots);
    expect(laid.at(-1)!.wide).toBeCloseTo(2 * small, 6);
  });
});

describe('the marks on it', () => {
  const mark = (x: number, z: number, as: MapMark['as']): MapMark => ({ x, z, as });
  const middles = (laid: readonly Laid[]) => laid.map(({ left, top, wide }) => [left + wide / 2, top + wide / 2]);

  it('lie on a sheet of their own that has nothing else on it, with whoever looks at the map over them all', () => {
    const map = largeMap(style, 0.5, 1.5), { g, laid, other, clean } = sheet(200, 100), at = look({ x: 10, z: 0, dots: 2 });
    map.paintMarks(g, at, [mark(20, 5, 'foe'), mark(0, -5, { pin: 'crown' })], { x: 10, z: 0, looks: 0.5 });
    expect(other.slice(0, 2)).toEqual([['setTransform', 1, 0, 0, 1, 0, 0], ['clearRect', 0, 0, 200, 100]]);
    expect(middles(laid)).toEqual([[120, 60], [80, 40], [0, 0]]);
    expect(other).toContainEqual(['translate', 100, 50]);
    expect(other).toContainEqual(['rotate', 0.5]);
    expect([signs, laid[0].wide]).toEqual([['foe', 'pin crown', 'you'], 2 * MARK_ROOM * 1.5]);
    clean();
    map.paintMarks(g, at, [mark(20, 5, 'foe')], { x: 10, z: 0, looks: 0.5 });
    expect(signs).toHaveLength(3); // (each is painted once)
  });

  it('are painted as long as anything of them can be on the sheet, and so is whoever looks at it', () => {
    const map = largeMap(style, 0.5, 1), { g, laid, clean } = sheet(200, 100), half = MARK_ROOM / 2; // (metres, at two dots to each)
    map.paintMarks(g, look({ x: 0, z: 0, dots: 2 }), [mark(49, 24, 'folk'), mark(50 + half - 1, 0, 'foe'), mark(50 + half + 1, 0, 'foe'), mark(0, -26 - half, 'foe')], { x: 52 + half, z: 0, looks: 0 });
    expect(middles(laid)).toEqual([[198, 98], [198 + MARK_ROOM, 50]]);
    clean();
    map.paintMarks(g, look({ x: 0, z: 0, dots: 2 }), [], { x: 49 + half, z: 0, looks: 0 });
    expect(laid).toHaveLength(1);
  });

  it('begin at the same whole dot as the land beneath them', () => {
    const map = largeMap(style, 0.5, 1), { g, laid, clean } = sheet(201, 101), dots = wholeDots(2), at = look({ x: 0.3, z: 0.2, dots });
    while (map.paintLand(g, meadow(), at, dots)) clean();
    const corner = laid.map(({ left, top }) => [left, top]).find(([left, top]) => Math.abs(left - 100) < 3 && Math.abs(top - 50) < 3)!;
    clean();
    map.paintMarks(g, at, [mark(0, 0, 'folk')], { x: 999, z: 0, looks: 0 });
    expect(middles(laid)).toEqual([corner]);
  });
});
