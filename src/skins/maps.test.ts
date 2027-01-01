// The map of every style, and the plain one of stronger contrast: that it shows all there is to be shown, tells one thing from the
// other, leaves the pen as it found it, and looks the same every time.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cut } from '@/components/hud/map/squares';
import { theRealm } from '@/components/hud/travel/realm';
import { VALLEY } from '@/components/ui/kit/valley';
import { BUILT_KINDS, kindNumber, LAND_KINDS, oblongPatch, pieceOf, roundPatch, type Box, type KindGrid, type Land, type LandKind } from '@/lib/land';
import { BEADS, MAP_SIGNS } from '@/lib/mapMarks';
import { groupBy } from '@/lib/groupBy';
import { MARKS, type MarkName } from '@/lib/marks';
import type { Line } from '@/lib/outlines';
import { browserToPaintIn, pen, type Note } from '@/testing/pen';
import { area, fills, passes } from '@/testing/shapes';
import { plainMap } from './plainMap';
import { SKINS } from './rows';
import type { HourOnRing, MapStyle, Skin } from './skin';

const wrong: string[] = [];
/** what has been painted, one step after the other: a shape is told by its corners, and a color that runs by its stops */
let told: string[] = [];
const listen: Note = (what, ...args) => told.push(`${what} ${args.map(String).join(' ')}`);
beforeAll(() => browserToPaintIn(wrong, listen));
afterAll(() => vi.unstubAllGlobals());

const load = async (id: string): Promise<MapStyle> => (
  id === 'stronger contrast' ? plainMap('#102030', '#f0f8ff', '700 $ Signika') : ((await import(`./${id}/index.ts`)) as { default: Skin }).default.map
);
/** Runs a painter on a sheet of its own: every step of it, how many of them there were, and what was amiss. */
function painted(paint: (g: CanvasRenderingContext2D) => void) {
  told = [];
  wrong.length = 0;
  const { g, depth } = pen(listen, wrong);
  paint(g);
  return { steps: told, wrong: [...new Set(wrong)], depth: depth() };
}
/** the same without its colors: what is left is its shape */
const COLORS = /^(fillStyle|strokeStyle|shadowColor|globalAlpha) =|^stop /;
const shape = (paint: (g: CanvasRenderingContext2D) => void): string => painted(paint).steps.filter((step) => !COLORS.test(step)).join('\n');

/** round maps, by how many dots wide they are and how far one sees on them (metres): all of the homestead on a phone, both reaches on the
 *  smallest window, a world on a usual one, the homestead on the largest screens, a room */
const MAPS: readonly (readonly [across: number, reach: number])[] = [[143, 200], [151, 80], [151, 200], [226, 160], [452, 80], [452, 200], [226, 6]];
/** how the land of one is cut into squares (components/hud/map/round.ts) */
const cutOf = ([across, reach]: (typeof MAPS)[number]) => cut(across / 2 / reach, across / 400);
type Cut = ReturnType<typeof cut>;
const USUAL = cutOf([452, 80]);
const squareAt = ({ metres }: Cut, col: number, row: number): Box => ({ minX: col * metres, maxX: (col + 1) * metres, minZ: row * metres, maxZ: (row + 1) * metres });
/** all of a piece of land, with what stands up on it */
function paintLand(g: CanvasRenderingContext2D, style: MapStyle, land: Land, box: Box, { scale, near }: Cut): void {
  const piece = pieceOf(land, box, near), pictures = new Set<string>();
  style.land(g, piece, scale);
  for (const { x, z, picture, size } of style.stands?.(piece, scale) ?? []) {
    listen('stands', x, z, picture, size);
    if (pictures.has(`${picture} ${size}`)) continue;
    pictures.add(`${picture} ${size}`);
    style.stand!(g, picture, size, scale);
  }
}

/** A shape of its own (a `Path2D`) that has been filled, or had a line drawn round it, or that nothing went out of for a while: its color,
 *  how broad the line was, and how it runs (a corner that is rounded off is cut off here). */
interface Shape { what: 'fill' | 'stroke' | 'clip'; color: string; wide: number; lines: Line[] }
function shapesIn(steps: readonly string[]): Shape[] {
  const shapes: Shape[] = [], set: Record<string, string> = {};
  for (const step of steps) {
    const [, name, value] = /^(\w+) = (.*)$/.exec(step) ?? [], [, what, path] = /^(fill|stroke|clip) (moveTo.*)$/.exec(step) ?? [];
    if (name) set[name] = value;
    if (!path) continue;
    const lines = path.split(/(?=moveTo)/).map((line): Line => ({
      closed: line.includes('closePath'), points: [...line.matchAll(/(?:moveTo|lineTo|quadraticCurveTo \S+ \S+) ([^\s;]+) ([^\s;]+)/g)].map(([, x, z]) => [Number(x), Number(z)]),
    }));
    shapes.push({ what: what as Shape['what'], color: what === 'clip' ? '' : set[`${what}Style`], wide: Number(set.lineWidth), lines });
  }
  return shapes;
}
const covers = ({ what, lines }: Shape, x: number, z: number): boolean => what !== 'stroke' && fills(lines.map(({ points }) => points), x, z);
/** the lines among these: that is, no shape that is made a little larger by a line in its own color */
const linesOf = (shapes: readonly Shape[]): Shape[] => shapes.filter(({ what, color }, i) => what === 'stroke' && color !== shapes.findLast((shape, n) => n < i && shape.what === 'fill')?.color);
/** the color that takes up the most of what has been painted, but for the first that lies under all of it */
function mainColor(steps: readonly string[]): number[] {
  const much = new Map<string, number>();
  let color = '';
  for (const step of steps.slice(steps.findIndex((one) => one.startsWith('fillRect ')) + 1)) {
    if (step.startsWith('fillStyle = ')) color = step.slice(12);
    if (step.startsWith('fillRect ')) { const [wide, high] = step.split(' ').slice(3).map(Number); much.set(color, (much.get(color) ?? 0) + Math.abs(wide * high)); }
  }
  for (const { what, color: of, lines } of shapesIn(steps)) if (what === 'fill') much.set(of, (much.get(of) ?? 0) + Math.abs(lines.reduce((sum, { points }) => sum + area(points), 0)));
  const [[most]] = [...much].sort(([, a], [, b]) => b - a);
  return most.match(/[0-9a-f]{2}/gi)!.map((part) => parseInt(part, 16));
}

const bare = (beyond: LandKind): Land => ({ beyond, patches: [], trees: [], ways: [], built: [] });
/** ground of one kind to the west of the middle, and of another to the east of it: they meet at x = -0.5 */
const halves = (west: LandKind, east: LandKind): KindGrid => (
  { x0: -80, z0: -80, step: 1, cols: 161, rows: 161, kinds: Uint8Array.from({ length: 161 * 161 }, (_, n) => kindNumber(n % 161 < 80 ? west : east)) }
);

/** What looks alike on purpose. Everywhere a bridge and a dock are planks over water. The four greys of chrome's small screen, and the
 *  two colors of stronger contrast, are not enough for everything: there one can tell where one can go, and what is in the way. */
const PLANKS = ['bridge', 'dock'];
const ALIKE: Readonly<Record<string, { land?: string[][]; built?: string[][] }>> = {
  glass: { built: [PLANKS, ['brick', 'wall']] },
  chrome: { land: [['grass', 'path', 'bank'], ['sand', 'moss'], ['rock', 'ochre']], built: [['nothing', 'gate'], PLANKS, ['brick', 'wall', 'tower', 'keep']] },
  'stronger contrast': { land: [['none', 'hedge', 'wall'], ['grass', 'earth', 'sand', 'path', 'moss', 'snow', 'bank'], ['rock', 'ochre']], built: [PLANKS, ['brick', 'wall'], ['house', 'tent']] },
};
/** the names of what looks alike, together */
const alike = (looks: Readonly<Record<string, string>>): string[][] => (
  [...groupBy(Object.keys(looks), (name) => looks[name]).values()].filter((names) => names.length > 1)
);

describe.each([...SKINS.map(({ id }) => id), 'stronger contrast'])('the map of %s', (id) => {
  let style: MapStyle;
  /** a land in one square, with the middle of the world in its middle */
  const stepsOf = (land: Land, all: Cut = USUAL): string[] => {
    const half = all.metres / 2;
    return painted((g) => paintLand(g, style, land, { minX: -half, maxX: half, minZ: -half, maxZ: half }, all)).steps;
  };
  beforeAll(async () => {
    style = await load(id);
    painted((g) => paintLand(g, style, VALLEY, { minX: -120, maxX: 120, minZ: -120, maxZ: 120 }, USUAL)); // (what it makes only once, it has now)
  });

  it.each(MAPS)('paints the land in any size, a square at a time: %s dots for %s m to every side', (...map) => {
    const all = cutOf(map);
    expect(all.metres).toBeLessThanOrEqual(64);
    for (const [col, row] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const { steps, ...rest } = painted((g) => paintLand(g, style, VALLEY, squareAt(all, col, row), all));
      expect(rest).toEqual({ wrong: [], depth: 0 });
      expect(steps.length, 'too much for a moment of play').toBeLessThan(30_000);
    }
  });

  it('paints the realm of the travel map, which has fewer dots to a metre than any other', () => {
    const all = cut(1.6, 0.6);
    for (const [col, row] of [[-1, -1], [0, -1], [-1, 0], [0, 0], [1, -1]]) {
      const { steps, ...rest } = painted((g) => paintLand(g, style, theRealm(), squareAt(all, col, row), all));
      expect(rest).toEqual({ wrong: [], depth: 0 });
      expect(steps.length).toBeLessThan(30_000);
    }
  });

  it('looks the same every time: what looks thrown is thrown with the same dice', () => {
    const dice = vi.spyOn(Math, 'random'), paint = () => painted((g) => paintLand(g, style, VALLEY, squareAt(USUAL, -1, 0), USUAL)).steps;
    expect(paint()).toEqual(paint());
    expect(dice).not.toHaveBeenCalled();
    dice.mockRestore();
  });

  describe('shows', () => {
    const look = (land: Land) => stepsOf(land).join('\n');

    it('what the land is made of', () => {
      expect(alike(Object.fromEntries(LAND_KINDS.map((kind) => [kind, look({ ...bare('grass'), patches: [roundPatch(kind, 0, 0, 14)] })])))).toEqual(ALIKE[id]?.land ?? []);
    });

    it('trees, roads, how high it is, and all that is built', () => {
      const land = bare('grass'), at = { x: 0, z: 0, turn: 0.3 };
      const hill = { x0: -40, z0: -40, step: 2, cols: 41, rows: 41, heights: Float32Array.from({ length: 41 * 41 }, (_, n) => Math.max(0, 24 - Math.hypot((n % 41) - 20, Math.floor(n / 41) - 20))) };
      const looks = {
        nothing: look(land), tree: look({ ...land, trees: [{ x: 0, z: 0, r: 2 }] }), road: look({ ...land, ways: [{ line: [[-30, 0], [30, 4]], half: 2 }] }), hill: look({ ...land, relief: hill }),
        ...Object.fromEntries(BUILT_KINDS.map((kind) => [kind, look({ ...land, built: [{ ...at, kind, halfX: 4, halfZ: 3 }] })])),
      };
      expect(alike(looks)).toEqual(ALIKE[id]?.built ?? [PLANKS]);
    });
  });

  it('has a floor on top of any ground that it is laid on, and no line of that ground runs over it', () => {
    for (const [west, east] of [['rock', 'snow'], ['ochre', 'moss'], ['water', 'grass'], ['none', 'rock'], ['hedge', 'earth']] as const) {
      const shapes = shapesIn(stepsOf({ ...bare('grass'), grid: halves(west, east), patches: [oblongPatch('floor', 0, 0, 8, 6)] }));
      if (!shapes.length) continue; // (one that is laid of cells asks what is on top: land.test.ts)
      const last = shapes.findLastIndex((shape) => covers(shape, 3, 2));
      expect([west, east, covers(shapes[last], 20, 20)]).toEqual([west, east, false]);
      expect(shapes.slice(last).filter(({ what, lines }) => what === 'stroke' && [-4, 0, 4].every((z) => passes(lines, -0.5, z, 0.3)))).toEqual([]);
    }
  });

  it('has no line across a doorway, where a room goes over into a passage', () => {
    let walls = 0, rooms = 0;
    for (const kind of LAND_KINDS) {
      const shapes = shapesIn(stepsOf({ ...bare(kind === 'grass' ? 'none' : 'grass'), patches: [oblongPatch(kind, -4.7, 0, 6, 6), oblongPatch(kind, 9.3, 0, 8, 1.5)] }));
      const room = shapes.findIndex((shape) => covers(shape, -5, 0) && !covers(shape, -5, 20)), lines = linesOf(shapes.slice(room));
      if (room < 0) continue;
      rooms++;
      expect(lines.filter((line) => passes(line.lines, 1.3, 0.7)), kind).toEqual([]);
      walls += lines.filter((line) => passes(line.lines, 1.3, 4)).length;
    }
    expect(walls > 0).toBe(rooms > 0);
  });

  it('draws no line round what the land is made of so broad that it would be seen where that is only closed, past the edge of a square', () => {
    for (const map of MAPS) {
      const all = cutOf(map);
      for (const kind of LAND_KINDS) {
        for (const { what, wide } of shapesIn(stepsOf({ ...bare('grass'), grid: halves(kind, kind === 'grass' ? 'rock' : 'grass') }, all))) {
          if (what === 'stroke') expect(wide / 2, `${kind} ${map}`).toBeLessThan(all.near);
        }
      }
    }
  });

  it('tells a way through rock from the rock: by a line between them, or by colors that are far from each other', () => {
    for (const rock of ['rock', 'ochre'] as const) {
      for (const way of ['earth', 'floor'] as const) {
        if (linesOf(shapesIn(stepsOf({ ...bare(rock), grid: halves(rock, way) }))).some(({ lines }) => passes(lines, -0.5, 10, 0.3))) continue;
        const [one, other] = [mainColor(stepsOf(bare(rock))), mainColor(stepsOf(bare(way)))];
        expect(Math.hypot(...one.map((part, i) => part - other[i])), `${rock} ${way} ${one} ${other}`).toBeGreaterThan(35);
      }
    }
  });

  it('sets up no more trees and hills on a map than can be set down ten times a second, however dense the wood is', () => {
    const trees = Array.from({ length: 33 * 33 }, (_, n) => ({ x: -32 + (n % 33) * 2, z: -32 + Math.floor(n / 33) * 2, r: 1.5 }));
    const relief = { x0: -80, z0: -80, step: 2, cols: 81, rows: 81, heights: Float32Array.from({ length: 81 * 81 }, (_, n) => (n % 81) * 1.2) };
    for (const map of MAPS) {
      const all = cutOf(map), many = stepsOf({ ...bare('grass'), relief, trees }, all).filter((step) => step.startsWith('stands ')).length;
      expect((many / all.metres ** 2) * Math.PI * map[1] ** 2, `${map}`).toBeLessThan(1_700);
    }
  });

  it('leaves the gaps of a dashed line open: the ends of a pen may close no more than half of them', () => {
    const at = { x: 0, z: 0, turn: 0.3, halfX: 9, halfZ: 6 }, open: number[] = [];
    let gap = 0;
    const { g } = pen((what, dashes) => {
      if (what === 'setLineDash') [, gap = 0] = dashes as number[];
      if (what === 'stroke' && gap) open.push(1 - (g.lineCap === 'butt' ? 0 : g.lineWidth / gap));
    });
    for (const map of MAPS) paintLand(g, style, { ...bare('grass'), built: [{ ...at, kind: 'pen' }, { ...at, kind: 'site' }] }, { minX: -32, maxX: 32, minZ: -32, maxZ: 32 }, cutOf(map));
    expect(Math.min(1, ...open)).toBeGreaterThan(0.5);
  });

  it('sows a field with no more than it takes up', () => {
    const sown = (half: number) => stepsOf({ ...bare('grass'), built: [{ kind: 'field', x: 0, z: 0, turn: 0, halfX: half, halfZ: half }] }).length - stepsOf(bare('grass')).length;
    expect(sown(3)).toBeLessThan(sown(30) / 10 + 60);
  });

  it('tells who is who by the shape alone, and what comes from past its edge as well', () => {
    const signs = MAP_SIGNS.map((sign) => shape(style.signs[sign])), beads = BEADS.map((bead) => shape((g) => style.bead(g, bead)));
    expect([new Set(signs).size, new Set(beads).size]).toEqual([MAP_SIGNS.length, BEADS.length]);
  });

  it('has a pin and a find for every mark there is, and a foe’s pin unlike a friend’s', () => {
    for (const mark of Object.keys(MARKS) as MarkName[]) {
      const [own, foes, find] = [painted((g) => style.pin(g, mark, false)), painted((g) => style.pin(g, mark, true)), painted((g) => style.find(g, mark))];
      for (const { wrong: amiss, depth } of [own, foes, find]) expect({ mark, amiss, depth }).toEqual({ mark, amiss: [], depth: 0 });
      expect(own.steps).not.toEqual(foes.steps);
    }
  });

  it('paints whatever else is on it without a slip', () => {
    const paints: ((g: CanvasRenderingContext2D) => void)[] = [
      ...MAP_SIGNS.map((sign) => style.signs[sign]), ...BEADS.map((bead) => (g: CanvasRenderingContext2D) => style.bead(g, bead)),
      ...[1, 0.5, 0.1, 0].map((strength) => (g: CanvasRenderingContext2D) => style.marked(g, strength)),
    ];
    for (const paint of paints) { const { steps, ...rest } = painted(paint); expect([steps.length > 0, rest]).toEqual([true, { wrong: [], depth: 0 }]); }
    expect(painted((g) => style.marked(g, 1)).steps).not.toEqual(painted((g) => style.marked(g, 0.3)).steps);
  });

  it('has a compass with the names of the four winds, and tells the hour on it', () => {
    const { letter, light } = style, ring = (hour: HourOnRing) => {
      const { steps, ...rest } = painted((g) => { style.dial(g, hour); if (hour) light?.(g, hour.night); });
      expect(rest).toEqual({ wrong: [], depth: 0 });
      return steps.join('\n');
    };
    const written = letter ? (['N', 'E', 'S', 'W'] as const).map((wind) => painted((g) => letter(g, wind)).steps.join('\n')).join('\n') : ring(null);
    expect(written.match(/(?<=fillText )./g)?.join('')).toMatch(letter ? /^N+E+S+W+$/ : /^SeptentrioOriensMeridiesOccidens$/);
    if (!letter) expect(written.match(/(stroke|fill)(?=Text )/g)?.map(([first]) => first).join('')).toMatch(/^(s{5,}f{5,}){4}$/); // (the rim of a letter over none before it)
    const [roofed, noon, dusk, night] = [null, { bearing: 180, night: false }, { bearing: 270, night: false }, { bearing: 180, night: true }].map(ring);
    expect(new Set([roofed, noon, night]).size).toBe(3);
    if (!light) expect(dusk).not.toBe(noon); // (one that sets no light on its ring has a hand, or a sky, that goes round)
    // (and whatever it is, it goes round behind the letters)
    const over = (bearing: number) => { const { steps } = painted((g) => style.dial(g, { bearing, night: false })); return steps.slice(steps.findIndex((step) => step.startsWith('fillText'))); };
    if (!letter) expect(over(100)).toEqual(over(265));
  });
});
