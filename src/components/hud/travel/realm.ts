// The realm on the travel map: where each place lies on it, and the land between them. Nobody has measured it: the worlds themselves
// lie side by side only so that they are out of each other's way. So this is a map as a traveler would draw one, with home in the
// middle, a road to each of the eight places that the old maps have, and the others beside them.
import { oblongPatch, kindNumber, type Built, type BuiltKind, type Land, type LandKind, type Tree } from '@/lib/land';
import type { MarkName } from '@/lib/marks';
import type { Point } from '@/lib/outlines';

/** so far from its middle it goes to either side */
export const HALF_X = 120, HALF_Z = 80;
export const HOME: Point = [0, 6];

export interface Spot { at: Point; mark: MarkName; /** its number, for one of many of a kind */ no?: number }
/** the places, by their ids (data/worlds.ts) */
export const SPOTS: Readonly<Record<string, Spot>> = {
  'template-01': { at: [-30, -48], mark: 'crown' }, 'template-02': { at: [38, -34], mark: 'horse' }, 'template-03': { at: [64, 10], mark: 'fish' },
  'template-04': { at: [30, 42], mark: 'swords' }, 'template-05': { at: [-62, -20], mark: 'gate' }, 'template-06': { at: [-34, 42], mark: 'keep' },
  'template-07': { at: [8, -66], mark: 'pick' }, 'template-08': { at: [-72, 28], mark: 'eye' },
  'queens-gardens': { at: [-66, -60], mark: 'flower' }, 'jewel-deeps': { at: [94, -52], mark: 'jewel' },
  dungeon: { at: [-98, -4], mark: 'key' }, arena: { at: [100, -14], mark: 'skull' },
  'challenge-1': { at: [-104, 62], mark: 'flag', no: 1 }, 'challenge-2': { at: [-66, 64], mark: 'flag', no: 2 }, 'challenge-3': { at: [-2, 66], mark: 'flag', no: 3 },
  'challenge-4': { at: [58, 66], mark: 'flag', no: 4 }, 'challenge-5': { at: [100, 60], mark: 'flag', no: 5 }, 'challenge-6': { at: [104, 26], mark: 'flag', no: 6 },
};
const at = (id: string): Point => SPOTS[id].at;

/** a point every 2 m, and a little past the edge */
const STEP = 2, PAST = 10, COLS = (HALF_X + PAST) / STEP * 2 + 1, ROWS = (HALF_Z + PAST) / STEP * 2 + 1;
/** how far the middle of the river is to the east */
const river = (z: number): number => 80 + 5 * Math.sin(z / 22);
/** a hill: the middle of it, how far it reaches and how high it is */
const HILLS = [[8, -78, 46, 34], [-24, -84, 26, 24], [44, -80, 24, 20], [104, -62, 34, 24], [-104, -30, 26, 13]] as const;
const heightAt = (x: number, z: number): number => HILLS.reduce((high, [hx, hz, r, top]) => {
  const far = Math.hypot(x - hx, z - hz) / r;
  return far < 1 ? high + (top * (1 + Math.cos(far * Math.PI))) / 2 : high;
}, 0);
function kindAt(x: number, z: number): LandKind {
  const off = Math.abs(x - river(z)), high = heightAt(x, z);
  if (off < 8) return off < 5 ? 'water' : 'bank';
  if (high > 10) return high > 19 && z < 0 && x < 70 ? 'snow' : 'rock';
  return 'grass';
}
const grid = { x0: -HALF_X - PAST, z0: -HALF_Z - PAST, step: STEP, cols: COLS, rows: ROWS };
const kinds = new Uint8Array(COLS * ROWS), heights = new Float32Array(COLS * ROWS);
for (let row = 0, n = 0; row < ROWS; row++) {
  for (let col = 0; col < COLS; col++, n++) {
    const x = grid.x0 + col * STEP, z = grid.z0 + row * STEP;
    kinds[n] = kindNumber(kindAt(x, z));
    heights[n] = heightAt(x, z);
  }
}

/** a wood round (x, z): each tree a turn and a little farther out than the one before it */
const wood = (x: number, z: number, many: number): Tree[] => Array.from({ length: many }, (_, i) => {
  const far = 3.4 * Math.sqrt(i + 0.5), angle = i * 2.4;
  return { x: x + Math.cos(angle) * far, z: z + Math.sin(angle) * far, r: 1.8 + (i % 3) * 0.4 };
});
const built = (kind: BuiltKind, x: number, z: number, halfX: number, halfZ: number, turn = 0): Built => ({ kind, x, z, turn, halfX, halfZ });
const castle = ([x, z]: Point): Built[] => [
  ...[-1, 1].flatMap((side) => [
    built('wall', x + 8 * side, z, 0.8, 7), built('wall', x + 5 * side, z + 7, 3, 0.8),
    built('tower', x + 8 * side, z + 7, 1.8, 1.8), built('tower', x + 8 * side, z - 7, 1.8, 1.8),
  ]),
  built('wall', x, z - 7, 8, 0.8), built('gate', x, z + 7, 2, 0.9), built('keep', x, z - 1, 4, 3.5),
];
/** from home to a place, not quite straight */
const road = (id: string, by: number): Point[] => {
  const [x, z] = at(id), [hx, hz] = HOME, [mx, mz] = [(x + hx) / 2 - (z - hz) * by * 2, (z + hz) / 2 + (x - hx) * by * 2];
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, from = (1 - t) ** 2, over = 2 * t * (1 - t), to = t ** 2;
    return [hx * from + mx * over + x * to, hz * from + mz * over + z * to] as const;
  });
};
const [ruinX, ruinZ] = at('template-08'), [gardenX, gardenZ] = at('queens-gardens'), [listsX, listsZ] = at('template-02'), [campX, campZ] = at('template-04');

export const REALM: Land = {
  beyond: 'grass', grid: { ...grid, kinds }, relief: { ...grid, heights },
  patches: [
    oblongPatch('sand', listsX, listsZ, 9, 5), oblongPatch('earth', campX, campZ, 9, 7), oblongPatch('floor', gardenX, gardenZ, 9, 6),
    oblongPatch('hedge', gardenX, gardenZ - 6, 9, 0.8), oblongPatch('hedge', gardenX - 9, gardenZ, 0.8, 6), oblongPatch('hedge', gardenX + 9, gardenZ, 0.8, 6),
  ],
  trees: [...wood(-98, 24, 14), ...wood(-104, 42, 7), ...wood(-52, 4, 10), ...wood(56, 30, 11), ...wood(-100, -62, 9), ...wood(60, -14, 9), ...wood(-6, 46, 7), ...wood(26, -58, 6)],
  ways: [
    ...Object.entries({ 'template-01': 0.1, 'template-02': -0.1, 'template-03': 0.08, 'template-04': -0.12, 'template-05': 0.08, 'template-06': 0.12, 'template-07': -0.08, 'template-08': -0.08 })
      .map(([id, by]) => ({ line: road(id, by), half: 1.6 })),
    // Richard's grounds, one after the other
    { line: [1, 2, 3, 4, 5, 6].map((no) => at(`challenge-${no}`)), half: 0.9 },
  ],
  built: [
    built('field', HOME[0] - 1, HOME[1] + 15, 5, 4), built('house', HOME[0] - 5, HOME[1] - 5, 2.4, 2), built('house', HOME[0] + 5, HOME[1] - 4, 2.2, 2.4, 0.3), built('house', HOME[0] - 9, HOME[1] + 1, 2, 2),
    built('bridge', river(63), 63, 9, 1.8, 0), built('dock', 74, 12, 3.5, 1.2), built('house', 60, 3, 2.4, 2),
    ...castle(at('template-01')), ...castle(at('template-05')), ...castle(at('template-06')),
    built('tent', listsX - 12, listsZ - 4, 2, 2), built('tent', listsX + 12, listsZ - 4, 2, 2), built('tent', campX - 7, campZ - 5, 2, 2), built('engine', campX + 8, campZ - 3, 1.6, 2.6, 0.5),
    built('wall', ruinX - 6, ruinZ - 4, 4, 0.8), built('wall', ruinX + 7, ruinZ + 2, 0.8, 4), built('tower', ruinX + 7, ruinZ - 5, 1.8, 1.8),
  ],
};
