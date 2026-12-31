// A made-up valley with one of everything that a map can show, to look a style's map over in the gallery, and to try it in a test
// (skins/maps.test.ts).
import { kindNumber, oblongPatch, roundPatch, type Built, type BuiltKind, type Land, type LandKind, type Tree } from '@/lib/land';
import type { MapMark, MapName } from '@/lib/mapMarks';
import type { Point } from '@/lib/outlines';

/** 240 m each way, a point every 2 m; the middle of it is at nought */
const STEP = 2, SIDE = 121, HALF = (STEP * (SIDE - 1)) / 2;
/** how far the middle of the river is to the east */
const river = (z: number): number => 40 + 12 * Math.sin(z / 24);
/** a hill: the middle of it, how far it reaches and how high it is */
const HILLS = [[-46, -52, 44, 26], [70, 64, 34, 11]] as const;
const heightAt = (x: number, z: number): number => HILLS.reduce((high, [hx, hz, r, top]) => {
  const far = Math.hypot(x - hx, z - hz) / r;
  return far < 1 ? high + (top * (1 + Math.cos(far * Math.PI))) / 2 : high;
}, 0);
function kindAt(x: number, z: number): LandKind {
  const off = Math.abs(x - river(z)), high = heightAt(x, z);
  if (off < 9) return off < 6 ? 'water' : 'bank';
  if (high > 9) return high > 19 ? 'snow' : 'rock';
  return 'grass';
}

const grid = { x0: -HALF, z0: -HALF, step: STEP, cols: SIDE, rows: SIDE };
const kinds = new Uint8Array(SIDE * SIDE), heights = new Float32Array(SIDE * SIDE);
for (let row = 0, n = 0; row < SIDE; row++) {
  for (let col = 0; col < SIDE; col++, n++) {
    const x = col * STEP - HALF, z = row * STEP - HALF;
    kinds[n] = kindNumber(kindAt(x, z));
    heights[n] = heightAt(x, z);
  }
}

/** a wood round (x, z): each tree a turn and a little farther out than the one before it, so that they lie like the seeds of a sunflower */
const wood = (x: number, z: number, many: number): Tree[] => Array.from({ length: many }, (_, i) => {
  const far = 3.6 * Math.sqrt(i + 0.5), angle = i * 2.4;
  return { x: x + Math.cos(angle) * far, z: z + Math.sin(angle) * far, r: 2 + (i % 3) * 0.5 };
});
const built = (kind: BuiltKind, x: number, z: number, halfX: number, halfZ: number, turn = 0): Built => ({ kind, x, z, turn, halfX, halfZ });
const ROADS: Point[][] = [[[-120, 26], [-70, 22], [-14, 30], [20, 24], [56, 28], [120, 14]], [[0, 30], [2, 60], [-10, 120]], [[0, 30], [0, 6]]];

export const VALLEY: Land = {
  beyond: 'grass', grid: { ...grid, kinds }, relief: { ...grid, heights },
  patches: [
    oblongPatch('floor', 0, -10, 15, 13), roundPatch('sand', 12, 66, 8), roundPatch('path', 26, 70, 6), roundPatch('earth', -34, 58, 9), roundPatch('moss', -58, 52, 9), roundPatch('ochre', -74, 0, 9),
    roundPatch('lava', 90, -40, 7), roundPatch('none', 78, -70, 7), oblongPatch('hedge', 14, 46, 6, 1), oblongPatch('wall', 24, -70, 1.5, 9),
  ],
  trees: [...wood(-60, 34, 22), ...wood(74, -8, 26), ...wood(4, -62, 16)],
  ways: ROADS.map((line) => ({ line, half: 2.2 })),
  built: [
    built('pen', -26, 58, 7, 5), built('field', -30, 44, 9, 6), built('field', -48, 14, 8, 6), built('bridge', 41, 26, 11, 2.6, -0.1), built('dock', 27, 2, 5, 1.4), built('site', 22, 40, 4, 3), built('brick', 18, 36, 1, 1),
    built('fence', -26, 52.6, 7, 0.3), built('house', -14, 40, 3.4, 2.6, 0.3), built('house', 12, 38, 3, 2.6), built('house', -20, 34, 2.6, 3), built('house', 58, 36, 3.4, 2.8, 0.5), built('tent', 64, 18, 2.4, 2.4), built('engine', 70, 10, 1.6, 2.6, 0.6),
    ...[-1, 1].flatMap((side) => [built('wall', 15 * side, -10, 0.8, 13), built('wall', 9 * side, 3, 6, 0.8), built('tower', 15 * side, 3, 2.4, 2.4), built('tower', 15 * side, -23, 2.4, 2.4)]),
    built('wall', 0, -23, 15, 0.8), built('gate', 0, 3, 3, 1), built('keep', 0, -12, 6, 5),
  ],
};

/** who is about in it, for somebody who stands on the crossroads */
export const VALLEY_MARKS: readonly MapMark[] = [
  { x: 0, z: -110, bead: 'home' }, { x: 120, z: 60, bead: 'raid' }, { x: 0, z: -12, as: { pin: 'keep' } }, { x: 58, z: 36, as: { pin: 'coin' } }, { x: 66, z: 12, as: { pin: 'skull', hostile: true } },
  { x: 12, z: 66, as: { find: 'stone' } }, { x: -34, z: 60, as: { find: 'herb' } }, { x: 36, z: 60, as: { find: 'fish' }, plain: 0.5 },
  { x: -10, z: 34, as: 'folk' }, { x: 8, z: 32, as: 'folk' }, { x: 4, z: 8, as: 'ally' }, { x: -4, z: 8, as: 'ally' }, { x: 58, z: 14, as: 'foe', marked: 1, bead: 'foe' }, { x: 62, z: 24, as: 'foe' }, { x: 90, z: -60, as: 'foe', bead: 'foe' },
  { x: -46, z: -4, as: 'goal', bead: 'goal' }, { x: -100, z: 60, bead: 'goal' },
];

/** and what has a name there, one of every kind */
export const VALLEY_NAMES: readonly MapName[] = [
  { id: 'castle', name: "Leo's Castle", of: 'castle', x: 0, z: -10, half: [16, 13] }, { id: 'market', name: 'The market', of: 'place', x: 58, z: 36, half: [0, 0] },
  { id: 'camp', name: 'The Reed Wolves', of: 'person', x: 66, z: 12, half: [0, 0] }, { id: 'fells', name: 'The White Fells', of: 'land', x: -46, z: -52 }, { id: 'river', name: 'The river', of: 'land', x: 41, z: -64 },
  { id: 'mill', name: 'The mill', of: 'house', x: -14, z: 40, half: [3.4, 2.6] }, { id: 'smithy', name: 'The smithy', of: 'house', x: 12, z: 38, half: [3, 2.6] },
];
