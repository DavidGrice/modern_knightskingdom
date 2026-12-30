// The round map and its ring: what is painted where, for somebody who stands anywhere and looks any way. The style here writes down
// what it is asked to paint instead of painting it.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Land } from '@/lib/land';
import type { MapMark } from '@/lib/mapMarks';
import type { HourOnRing, MapStyle, Stand } from '@/skins/skin';
import { pen } from '@/testing/pen';
import { RING_ROOM, hasMoved, roundMap, type RoundView } from './round';

type Pen = CanvasRenderingContext2D;
/** a canvas off the screen that knows what was painted on it, and where nought was for the pen */
interface Sheet { width: number; height: number; told: string[]; nought: unknown[] }

const made: Sheet[] = [], wrong: string[] = [];
beforeAll(() => vi.stubGlobal('document', {
  createElement: () => {
    const sheet: Sheet = { width: 0, height: 0, told: [], nought: [] };
    const { g } = pen((what, first, ...more) => {
      if (what === 'setTransform') sheet.nought = more.slice(3);
      if (what === 'fillText') sheet.told.push(String(first));
      if (what === 'clearRect') sheet.told.push('empty');
      if (what === 'drawImage') sheet.told.push('laid');
    }, wrong);
    made.push(sheet);
    return Object.assign(sheet, { getContext: () => g });
  },
}));
afterAll(() => vi.unstubAllGlobals());

const says = (words: string) => (g: Pen) => g.fillText(words, 0, 0);
let stands: Stand[] = [];
const WINDS: MapStyle = {
  land: (g, { box }) => g.fillText(`land ${box.minX} ${box.minZ}`, 0, 0),
  signs: { you: says('you'), folk: says('folk'), ally: says('ally'), foe: says('foe'), goal: says('goal') },
  pin: (g, mark, hostile) => says(`pin ${mark}${hostile ? ' hostile' : ''}`)(g),
  find: (g, mark) => says(`find ${mark}`)(g),
  marked: (g, strength) => says(`marked ${strength}`)(g),
  dial: (g, hour) => says(hour ? `dial ${hour.bearing}${hour.night ? ' night' : ''}` : 'dial')(g),
  letter: (g, wind) => says(wind)(g),
  light: (g, night) => says(night ? 'moon' : 'sun')(g),
  bead: (g, what) => says(`bead ${what}`)(g),
};
const UPRIGHT: MapStyle = { ...WINDS, stands: () => stands, stand: (g, picture) => says(picture)(g) };

/** across so many dots, of which a point has two: the map's edge is 200 from its middle */
const ACROSS = 400;
const land: Land = { beyond: 'grass', patches: [], trees: [], ways: [], built: [] };
const HERE: Omit<RoundView, 'youX' | 'youZ'> = { land, reach: 100, x: 1000, z: -500, turn: 0, looks: 0, marks: [], hour: null };
/** this seen by somebody who stands in the middle of it, or elsewhere on it */
const seenBy = (changes: Partial<RoundView>): RoundView => { const at = { ...HERE, ...changes }; return { ...at, youX: at.youX ?? at.x, youZ: at.youZ ?? at.z }; };
/** to the left, a quarter of the way round */
const WEST = Math.PI / 2;

/** What a picture was set down as, where its middle is from the middle of the whole (points), how plain it is, and how far turned. */
interface Seen { name: string; x: number; y: number; plain: number; by: number }
const nameOf = (one: Sheet): string => (one.told.at(-1)?.startsWith('land') || one.told.at(-1) === 'laid' ? 'land' : one.told.at(-1) ?? 'nothing');
/** Runs a painter on a sheet that reaches so many points to either side: all it has set down, the first at the bottom. */
function shown(reach: number, paint: (g: Pen) => void): Seen[] {
  const all: Seen[] = [];
  let by = 0, moved = [0, 0];
  const { g } = pen((what, ...args) => {
    if (what === 'clearRect') all.length = 0;
    if (what === 'setTransform') [by, moved] = [0, [0, 0]];
    if (what === 'translate') moved = args as number[];
    if (what === 'rotate') by = args[0] as number;
    if (what !== 'drawImage') return;
    const [one, left, top] = args as [Sheet, number, number];
    all.push({ name: nameOf(one), x: (moved[0] + left + one.width / 2) / 2 - reach, y: (moved[1] + top + one.height / 2) / 2 - reach, plain: g.globalAlpha, by });
  }, wrong);
  paint(g);
  return all;
}
type Round = ReturnType<typeof roundMap>;
/** the map as it looks once all of its land is there */
function onMap(changes: Partial<RoundView>, on: Round = roundMap(WINDS, ACROSS)) {
  const view = seenBy(changes), { g } = pen(undefined, wrong);
  let more = true;
  while (more) more = on.paintMap(g, view);
  return shown(100, (once) => on.paintMap(once, view));
}
const onRing = (view: Partial<RoundView>, on: Round = roundMap(WINDS, ACROSS)) => shown(RING_ROOM, (g) => on.paintRing(g, seenBy(view)));
/** something so many metres to the east and the south of whoever looks */
const at = (east: number, south: number, more: Partial<MapMark>): MapMark => ({ x: HERE.x + east, z: HERE.z + south, ...more });
const find = (all: Seen[], name: string) => all.filter((one) => one.name === name);
const place = (all: Seen[], name: string): [number, number] | null => { const [one] = find(all, name); return one ? [Math.round(one.x) || 0, Math.round(one.y) || 0] : null; };

beforeEach(() => { [made.length, wrong.length, stands] = [0, 0, []]; });

describe('the map', () => {
  it('has whoever looks in the middle, and the rest as far from it as it is in the land', () => {
    const all = onMap({ marks: [at(50, 0, { as: 'folk' }), at(0, 25, { as: 'ally' }), at(-10, -80, { as: { pin: 'keep' } }), at(30, 40, { as: { find: 'herb' } })] });
    expect(place(all, 'you')).toEqual([0, 0]);
    expect(place(all, 'folk')).toEqual([50, 0]); // (east is at the right, north at the top)
    expect(place(all, 'ally')).toEqual([0, 25]);
    expect(place(all, 'pin keep')).toEqual([-10, -80]);
    expect(place(all, 'find herb')).toEqual([30, 40]);
    expect(place(onMap({ reach: 200, marks: [at(50, 0, { as: 'folk' })] }), 'folk')).toEqual([25, 0]);
    expect(wrong).toEqual([]);
  });

  it('turns with them, so that what is before them is at the top, or stays as it is while they turn', () => {
    const marks = [at(-60, 0, { as: 'foe' })]; // (to the west)
    const turned = onMap({ marks, turn: WEST }), still = onMap({ marks, looks: -WEST });
    expect(place(turned, 'foe')).toEqual([0, -60]);
    expect(find(turned, 'you')[0].by).toBe(0);
    expect(place(still, 'foe')).toEqual([-60, 0]);
    expect(find(still, 'you')[0].by).toBe(-WEST);
  });

  it('shows a place whole with whoever looks on it where they are, turned with all the rest', () => {
    const marks = [at(0, -50, { as: 'foe' })], there = { youX: HERE.x + 30, youZ: HERE.z + 40, marks }, turned = onMap({ ...there, turn: WEST }), still = onMap({ ...there, looks: -WEST });
    expect([place(still, 'you'), place(still, 'foe'), find(still, 'you')[0].by]).toEqual([[30, 40], [0, -50], -WEST]);
    expect([place(turned, 'you'), place(turned, 'foe'), find(turned, 'you')[0].by]).toEqual([[-40, 30], [50, 0], 0]);
    expect(place(still, 'land')).toEqual(place(onMap({ marks }), 'land')); // (they walk on it, and it stays)
  });

  it('shows nobody past its edge', () => {
    const far = (east: number) => find(onMap({ marks: [at(east, 0, { as: 'foe' })] }), 'foe').length;
    expect([far(95), far(97), far(-95), far(-97)]).toEqual([1, 0, 1, 0]);
  });

  it('sets the later over the earlier, and whoever looks over all of them', () => {
    const all = onMap({ marks: [at(1, 1, { as: 'goal' }), at(2, 2, { as: 'folk' }), at(1, 1, { as: 'foe' })] });
    expect(all.map(({ name }) => name).slice(-4)).toEqual(['goal', 'folk', 'foe', 'you']);
  });

  it('gives only the first a pin where several of note stand together, but shows everybody else', () => {
    const marks = [at(20, 0, { as: { pin: 'crown' } }), at(26, 3, { as: { pin: 'coin' } }), at(30, 0, { as: { pin: 'shield' } }), at(20, 1, { as: 'folk' }), at(20, 2, { as: 'folk' })];
    expect(onMap({ marks }).map(({ name }) => name).filter((name) => name !== 'land' && name !== 'you')).toEqual(['pin crown', 'pin shield', 'folk', 'folk']);
    expect(onMap({ marks, reach: 50 }).map(({ name }) => name)).toContain('pin coin'); // (nearer to, they stand farther apart)
  });

  it('tells a foe’s pin from a friend’s', () => {
    expect(onMap({ marks: [at(9, 0, { as: { pin: 'skull', hostile: true } }), at(-9, 0, { as: { pin: 'skull' } })] }).map(({ name }) => name)).toEqual(expect.arrayContaining(['pin skull hostile', 'pin skull']));
  });

  it('shows only faintly whom one has only heard of, and everything after that as plainly as before', () => {
    const all = onMap({ marks: [at(5, 0, { as: { pin: 'skull' }, plain: 0.45 }), at(9, 40, { as: 'folk' }), at(40, 9, { as: { find: 'herb' }, plain: 0.5 })] });
    expect(['pin skull', 'folk', 'find herb', 'you'].map((name) => find(all, name)[0].plain)).toEqual([0.45, 1, 0.5, 1]);
  });

  it('puts a halo under a foe who is marked, which wears off by tenths', () => {
    const halo = (marked: number) => onMap({ marks: [at(5, 0, { as: 'foe', marked })] }).map(({ name }) => name).slice(-3);
    expect([1, 0.52, 0.48, 0.31].map(halo)).toEqual([['marked 1', 'foe', 'you'], ['marked 0.5', 'foe', 'you'], ['marked 0.5', 'foe', 'you'], ['marked 0.3', 'foe', 'you']]);
    expect(halo(0)).not.toContain('marked 0');
  });

  it('leaves to the ring what is told by the ring alone', () => {
    expect(onMap({ marks: [at(5, 0, { bead: 'raid' })] }).map(({ name }) => name)).toEqual(['land', 'you']);
  });

  it('has larger marks where it is very small, each still in its place, and gives pins that much more room', () => {
    const marks = [at(20, 0, { as: { pin: 'crown' } }), at(32, 0, { as: { pin: 'coin' } }), at(50, 0, { as: 'folk' })], wide = (name: string) => made.find(({ told }) => told[0] === name)!.width;
    const usual = onMap({ marks }), before = wide('folk');
    made.length = 0;
    const large = onMap({ marks }, roundMap(WINDS, ACROSS, 1.5));
    expect(wide('folk') / before).toBeCloseTo(1.5, 5);
    expect([place(large, 'folk'), place(large, 'you'), place(large, 'pin crown')]).toEqual([place(usual, 'folk'), place(usual, 'you'), place(usual, 'pin crown')]);
    expect([find(usual, 'pin coin').length, find(large, 'pin coin').length]).toEqual([1, 0]);
  });

  it('paints every picture once, however often it is set down', () => {
    const on = roundMap(WINDS, ACROSS), marks = [at(5, 0, { as: 'folk' }), at(30, 9, { as: 'folk' }), at(9, 60, { as: 'foe', marked: 1 })];
    onMap({ marks }, on);
    const before = made.length;
    for (let i = 0; i < 5; i++) onMap({ marks, turn: i, x: HERE.x + i }, on);
    expect(made.length).toBe(before);
    expect(made.filter(({ told }) => told[0] === 'folk')).toHaveLength(1);
  });

  describe('its land', () => {
    /** the squares of it that have been painted, by where each begins (metres) */
    const squaresPainted = () => made.filter(({ told }) => told[0]?.startsWith('land ')).map(({ told }) => told[0]);

    it('is there as soon as it can be, a few squares at a time', () => {
      const on = roundMap(WINDS, ACROSS), { g } = pen(undefined, wrong), now = vi.spyOn(performance, 'now');
      let clock = 0;
      now.mockImplementation(() => (clock += 2)); // (every look at the clock is two milliseconds later)
      expect(on.paintMap(g, seenBy({}))).toBe(true);
      const first = squaresPainted().length;
      let goes = 1;
      while (on.paintMap(g, seenBy({}))) goes++;
      now.mockRestore();
      expect(first).toBeLessThan(squaresPainted().length / 3);
      expect(goes).toBeGreaterThan(2);
      expect(on.paintMap(g, seenBy({}))).toBe(false);
      const half = 100 * 1.3, wide = 64, cols = Math.floor((HERE.x + half) / wide) - Math.floor((HERE.x - half) / wide) + 1, rows = Math.floor((HERE.z + half) / wide) - Math.floor((HERE.z - half) / wide) + 1;
      expect(squaresPainted()).toHaveLength(cols * rows);
      const [sheet] = made, last = sheet.told.slice(sheet.told.lastIndexOf('empty') + 1);
      expect(last.length).toBeGreaterThan(cols * rows / 2); // (and those that came last are laid out with the first)
      expect(last.length).toBeGreaterThan(sheet.told.indexOf('empty', 1));
    });

    it('is laid out anew when something on it is another', () => {
      const on = roundMap(WINDS, ACROSS), built = [{ kind: 'house' as const, x: HERE.x + 9, z: HERE.z, turn: 0, halfX: 3, halfZ: 3 }];
      onMap({}, on);
      const [sheet] = made, before = sheet.told.length, squaresBefore = squaresPainted().length;
      onMap({ land: { ...land, built } }, on);
      expect([squaresPainted().length - squaresBefore, sheet.told.length > before]).toEqual([1, true]);
    });

    it('is laid out once and only moved, until one has gone far enough', () => {
      const on = roundMap(WINDS, ACROSS);
      onMap({}, on);
      const sheet = made[0], laid = () => sheet.told.length, before = laid();
      const [still] = find(onMap({}, on), 'land'), [gone] = find(onMap({ x: HERE.x + 15, z: HERE.z - 4 }, on), 'land');
      expect(laid()).toBe(before);
      expect([gone.x - still.x, gone.y - still.y].map((far) => Math.round(far))).toEqual([-15, 4]);
      onMap({ x: HERE.x + 19 }, on);
      expect(laid()).toBeGreaterThan(before);
    });

    it('is painted before one gets there', () => {
      const on = roundMap(WINDS, ACROSS);
      onMap({}, on);
      const { g } = pen(undefined, wrong);
      for (let gone = 0; gone <= 17; gone++) on.paintMap(g, seenBy({ x: HERE.x + gone })); // (so far nothing is laid out anew)
      const known = squaresPainted();
      expect(known).toContain(`land ${64 * Math.floor((HERE.x + 17 + 120) / 64)} ${64 * Math.floor(HERE.z / 64)}`);
    });

    it('is turned with them', () => {
      expect([find(onMap({ turn: 1 }), 'land')[0].by, find(onMap({}), 'land')[0].by]).toEqual([1, 0]);
    });

    // (between two dots every one of them would be smeared over its neighbors: also where the middle itself lies between two)
    it.each([400, 401, 151, 194])('is set on whole dots while it is not turned, on a map %s dots wide', (across) => {
      const on = roundMap(WINDS, across);
      for (const [x, z] of [[1000, -500], [1000.123, 0.456], [-3.77, 41.9]]) {
        const view = seenBy({ x, z }), corners: number[][] = [], moved = [0, 0];
        while (on.paintMap(pen(undefined, wrong).g, view));
        const { g } = pen((what, ...args) => {
          if (what === 'setTransform') moved.fill(0);
          if (what === 'translate') (args as number[]).forEach((by, i) => { moved[i] += by; });
          if (what === 'drawImage' && nameOf(args[0] as Sheet) === 'land') corners.push((args as number[]).slice(1).map((from, i) => from + moved[i]));
        }, wrong);
        on.paintMap(g, view);
        expect(corners).toHaveLength(1);
        for (const from of corners[0]) expect(from).toBeCloseTo(Math.round(from), 9);
      }
    });

    it('is painted anew for another reach, and for another land', () => {
      const on = roundMap(WINDS, ACROSS);
      onMap({}, on);
      const near = squaresPainted().length;
      onMap({ reach: 200 }, on);
      const far = squaresPainted().length;
      expect(far).toBeGreaterThan(near);
      onMap({ reach: 200, land: { ...land, beyond: 'snow' } }, on);
      expect(squaresPainted().length).toBeGreaterThan(far);
    });

    it('is as it was for whoever comes back to it, out of a room or from the farther map', () => {
      const on = roundMap(WINDS, ACROSS), snow = { ...land, beyond: 'snow' as const }, before = onMap({}, on);
      onMap({ reach: 200 }, on);
      onMap({ land: snow }, on);
      const painted = squaresPainted().length, again = pen(undefined, wrong).g, [sheet] = made, laidOut = () => sheet.told.filter((what) => what === 'empty').length, once = laidOut();
      expect([on.paintMap(again, seenBy({ reach: 200 })), on.paintMap(again, seenBy({}))]).toEqual([false, false]); // (all of it is there at once)
      expect(laidOut()).toBe(once + 2); // (and it is what one sees, each time)
      expect([squaresPainted().length, onMap({}, on)]).toEqual([painted, before]);
      const built = [{ kind: 'house' as const, x: HERE.x + 9, z: HERE.z, turn: 0, halfX: 3, halfZ: 3 }];
      onMap({ land: snow }, on);
      onMap({ land: { ...land, built } }, on); // (somebody has built there meanwhile)
      expect(squaresPainted().length).toBe(painted + 1);
    });

    it('is remembered for the last three only', () => {
      const on = roundMap(WINDS, ACROSS), anew = (view: Partial<RoundView>) => { const before = squaresPainted().length; onMap(view, on); return squaresPainted().length > before; };
      const [near, far, whole, snow] = [{}, { reach: 200 }, { reach: 150 }, { land: { ...land, beyond: 'snow' as const } }];
      expect([near, far, whole, near, snow].map(anew)).toEqual([true, true, true, false, true]);
      expect([near, whole, far].map(anew)).toEqual([false, false, true]); // (the farther one was looked at longest ago)
    });

    /** paints it over and over with a clock that goes on by so many milliseconds for each square: how many squares each time took */
    const inTurns = (on: Round, view: Partial<RoundView>, each: number): number[] => {
      const now = vi.spyOn(performance, 'now'), turns: number[] = [], done = squaresPainted().length;
      now.mockImplementation(() => (squaresPainted().length - done) * each);
      for (let more = true; more;) {
        const before = squaresPainted().length;
        more = on.paintMap(pen(undefined, wrong).g, seenBy(view));
        turns.push(squaresPainted().length - before);
      }
      now.mockRestore();
      return turns;
    };

    it('gets more time until all of it has been there once, and none that a picture of the game would miss after that', () => {
      const on = roundMap(WINDS, ACROSS), first = inTurns(on, {}, 1);
      expect([first[0], first[1]]).toEqual([9, 9]);
      const later = inTurns(on, { x: HERE.x + 300 }, 1); // (they have been set down elsewhere in it)
      expect([later[0], later[1]]).toEqual([4, 4]);
      expect(inTurns(on, { reach: 200 }, 1)[0]).toBe(9); // (another map, which is not whole yet)
    });

    it('is never bare where one builds: what was there stays until it is painted anew', () => {
      const on = roundMap(WINDS, ACROSS), all = [-60, 0, 60].flatMap((x) => [-60, 0, 60].map((z) => ({ kind: 'house' as const, x: HERE.x + x, z: HERE.z + z, turn: 0, halfX: 3, halfZ: 3 })));
      onMap({}, on);
      const [sheet] = made, laid = () => sheet.told.slice(sheet.told.lastIndexOf('empty') + 1).length, whole = laid();
      const now = vi.spyOn(performance, 'now');
      let clock = 0;
      now.mockImplementation(() => (clock += 9)); // (there is time for a single one each time)
      const view = seenBy({ land: { ...land, built: all } }), seen: number[] = [];
      while (on.paintMap(pen(undefined, wrong).g, view)) seen.push(laid());
      now.mockRestore();
      expect(seen.length).toBeGreaterThan(3);
      expect(new Set([...seen, laid()])).toEqual(new Set([whole]));
    });
  });

  describe('what stands up on it', () => {
    const setUp = (view: Partial<RoundView>) => onMap(view, roundMap(UPRIGHT, ACROSS)).filter(({ name }) => ['oak', 'fir', 'hill'].includes(name));

    it('stands upright with its foot where it is, the nearer over the farther, whichever way the land is turned', () => {
      stands = [{ x: 1000, z: -480, picture: 'oak', size: 10 }, { x: 1010, z: -540, picture: 'fir', size: 10 }, { x: 960, z: -500, picture: 'hill', size: 10 }];
      const straight = setUp({}), turned = setUp({ turn: Math.PI });
      expect(straight.map(({ name }) => name)).toEqual(['fir', 'hill', 'oak']);
      expect(turned.map(({ name }) => name)).toEqual(['oak', 'hill', 'fir']);
      expect(turned.every(({ by }) => by === 0)).toBe(true);
      const oak = (all: typeof straight) => { const one = all.find(({ name }) => name === 'oak')!; return [Math.round(one.x), Math.round(one.y)]; };
      // (its picture is 20 m wide and high, its foot 17 m down that: the middle of it is 7 m above its foot)
      expect(oak(straight)).toEqual([0, 13]);
      expect(oak(turned)).toEqual([0, -27]);
    });

    it('is left out only when nothing of it could be seen', () => {
      stands = [{ x: 1000 + 80, z: -500 + 80, picture: 'oak', size: 10 }, { x: 1000 + 85, z: -500 + 85, picture: 'fir', size: 10 }]; // (113 m off, and 120)
      expect(setUp({}).map(({ name }) => name)).toEqual(['oak']);
    });
  });
});

describe('the ring', () => {
  const [N, E, S, W] = [[0, -117], [117, 0], [0, 117], [-117, 0]];
  const winds = (all: Seen[]) => ['N', 'E', 'S', 'W'].map((wind) => place(all, wind));

  it('has the four winds where they are, upright however it is turned', () => {
    expect(winds(onRing({}))).toEqual([N, E, S, W]);
    const turned = onRing({ turn: WEST });
    expect(winds(turned)).toEqual([E, S, W, N]);
    expect(turned.find(({ name }) => name === 'dial')?.by).toBe(WEST);
    expect(turned.filter(({ name }) => 'NESW'.includes(name)).every(({ by }) => by === 0)).toBe(true);
  });

  it('shows the sun or the moon where it stands in the sky, behind the letters', () => {
    const day = onRing({ hour: { bearing: 90, night: false } }), night = onRing({ hour: { bearing: 270, night: true }, turn: WEST });
    expect(place(day, 'sun')).toEqual(E);
    expect(place(night, 'moon')).toEqual(N);
    const names = day.map(({ name }) => name);
    expect(names.indexOf('sun')).toBeLessThan(names.indexOf('N'));
    expect(onRing({ hour: null }).map(({ name }) => name)).toEqual(['dial', 'N', 'E', 'S', 'W']);
  });

  it('paints its dial anew only when the light has moved on, or there is none any more', () => {
    const on = roundMap(WINDS, ACROSS), dials = () => made.flatMap(({ told }) => told.filter((words) => words.startsWith('dial')));
    const hours: RoundView['hour'][] = [{ bearing: 90, night: false }, { bearing: 90.5, night: false }, { bearing: 90.8, night: false }, { bearing: 91.2, night: false }, { bearing: 91.2, night: true }, null, null, { bearing: 91.2, night: true }];
    for (const hour of hours) onRing({ hour }, on);
    expect(dials()).toEqual(['dial 90', 'dial 90.8', 'dial 91.2 night', 'dial', 'dial 91.2 night']);
  });

  it.each<[string, HourOnRing, HourOnRing, boolean]>([
    ['by less than one can see', { bearing: 90, night: false }, { bearing: 90.7, night: false }, false], ['far enough', { bearing: 90, night: false }, { bearing: 90.8, night: false }, true],
    ['back, as far', { bearing: 90.8, night: false }, { bearing: 90, night: false }, true], ['to the moon', { bearing: 180, night: false }, { bearing: 180, night: true }, true],
    ['under a roof', { bearing: 180, night: false }, null, true], ['out into the open', null, { bearing: 180, night: false }, true], ['nowhere under that roof', null, null, false],
  ])('knows whether the light has moved: %s', (_, from, to, moved) => { expect(hasMoved(from, to)).toBe(moved); });

  it('has just as many dots as the page has room for, its middle in theirs', () => {
    const sheets = (long?: number) => { made.length = 0; onRing({}, roundMap(WINDS, 301, 1, long)); return made.filter(({ told }) => told[0] === 'dial').map(({ width, height }) => [width, height]); };
    expect([sheets(), sheets(463), sheets(464)]).toEqual([[[464, 464]], [[463, 463]], [[464, 464]]]);
    const on = roundMap(WINDS, 301, 1, 463), laid: number[][] = [];
    let moved = [0, 0];
    on.paintRing(pen((what, ...args) => {
      if (what === 'translate') moved = args as number[];
      if (what === 'drawImage' && nameOf(args[0] as Sheet) === 'dial') laid.push([moved[0] + (args[1] as number), moved[1] + (args[2] as number)]);
    }, wrong).g, seenBy({}));
    expect(laid).toEqual([[0, 0]]);
    expect(made.findLast(({ told }) => told[0] === 'dial')!.nought).toEqual([231.5, 231.5]);
  });

  it('tells what lies past the map’s edge, where it is, and nothing that the map shows', () => {
    const marks = [at(0, -300, { as: 'foe', bead: 'foe' }), at(90, 0, { as: 'goal', bead: 'goal' }), at(-500, 0, { bead: 'home' }), at(0, 97, { bead: 'raid' })];
    const all = onRing({ marks });
    expect([place(all, 'bead foe'), place(all, 'bead goal'), place(all, 'bead home'), place(all, 'bead raid')]).toEqual([[0, -132], null, [-132, 0], [0, 132]]);
    expect(place(onRing({ marks, turn: WEST }), 'bead home')).toEqual([0, -132]);
    expect(onRing({ marks: [at(0, -300, { as: 'foe' })] }).map(({ name }) => name)).toEqual(['dial', 'N', 'E', 'S', 'W']);
  });

  it('shows whoever comes from about the same side as one, but not a foe and the goal', () => {
    const foe = (degrees: number, bead: MapMark['bead'] = 'foe') => at(300 * Math.sin((degrees * Math.PI) / 180), -300 * Math.cos((degrees * Math.PI) / 180), { bead });
    const beads = (...marks: MapMark[]) => onRing({ marks }).filter(({ name }) => name.startsWith('bead')).length;
    expect(beads(foe(10), foe(14), foe(17))).toBe(1);
    expect(beads(foe(10), foe(20))).toBe(2);
    expect(beads(foe(357), foe(2))).toBe(1); // (north lies between)
    expect(beads(foe(178), foe(183))).toBe(1); // (and south)
    expect(beads(foe(10), foe(10, 'goal'))).toBe(2);
  });

  it('writes no letters, and sets no light, for a style whose dial has them', () => {
    const { letter: _, light: __, ...bare } = WINDS;
    expect(onRing({ hour: { bearing: 90, night: false } }, roundMap(bare, ACROSS)).map(({ name }) => name)).toEqual(['dial 90']);
  });
});
