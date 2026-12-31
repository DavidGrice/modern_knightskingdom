// The realm on the travel map: where each place lies on it, and the land between them. The eight places of the old maps, the two of our
// own and the way down to the Crypt lie where David's plan of the one realm has them, with home in the middle: so the map stays true
// when one can walk from one to the next. It is drawn a little wider than it is high, as the sheet is. Richard's grounds stand along the
// road to his Tourney Grounds, on either side of it, as that plan says. Only the arena, which has no place in it, is put where there was room.
import { farFromLine, oblongPatch, kindNumber, type Built, type BuiltKind, type Land, type LandKind, type Tree } from '@/lib/land';
import type { MarkName } from '@/lib/marks';
import type { Point } from '@/lib/outlines';

/** so far from its middle it goes to either side */
export const HALF_X = 120, HALF_Z = 80;
export const HOME: Point = [0, 0];

/** what lies so many metres to the east and to the south of home, on this map */
const plan = (east: number, south: number): Point => [east / 16, south / 21];

export interface Spot { at: Point; mark: MarkName; /** its number, for one of many of a kind */ no?: number }
/** the places, by their ids (data/worlds.ts). (The Rival Castle is 48 m farther west than planned, so that its name does not touch the next.) */
export const SPOTS: Readonly<Record<string, Spot>> = {
  'template-01': { at: plan(684, -616), mark: 'crown' }, 'template-02': { at: plan(1348, 48), mark: 'horse' }, 'template-03': { at: plan(956, 924), mark: 'fish' },
  'template-04': { at: plan(-1084, -1204), mark: 'swords' }, 'template-05': { at: plan(-740, 668), mark: 'gate' }, 'template-06': { at: plan(0, 1400), mark: 'keep' },
  'template-07': { at: plan(0, -1140), mark: 'pick' }, 'template-08': { at: plan(-1512, 0), mark: 'eye' },
  'queens-gardens': { at: plan(35, 564), mark: 'flower' }, 'jewel-deeps': { at: plan(-419, -691), mark: 'jewel' },
  dungeon: { at: plan(-1479, 691), mark: 'key' }, arena: { at: [-56, 62], mark: 'skull' },
  'challenge-1': { at: [17, -9], mark: 'flag', no: 1 }, 'challenge-2': { at: [26, 14], mark: 'flag', no: 2 }, 'challenge-3': { at: [41, -9], mark: 'flag', no: 3 },
  'challenge-4': { at: [46, 17], mark: 'flag', no: 4 }, 'challenge-5': { at: [62, -10], mark: 'flag', no: 5 }, 'challenge-6': { at: [66, 23], mark: 'flag', no: 6 },
};
const at = (id: string): Point => SPOTS[id].at;

/** a point every 2 m, and a little past the edge */
const STEP = 2, PAST = 10, COLS = (HALF_X + PAST) / STEP * 2 + 1, ROWS = (HALF_Z + PAST) / STEP * 2 + 1;
/** The river comes down from the Frozen Pass, goes by the landing, and out to sea. */
const RIVER: readonly Point[] = [[8, -48], [16, -38], [15, -26], [24, -20], [30, -8], [31, 4], [36, 16], [47, 28], [52, 38], [63, 52], [78, 60], [96, 82]];
const toRiver = (x: number, z: number) => Math.min(...RIVER.slice(1).map((to, i) => farFromLine(RIVER[i], to, x, z)));
/** how far one is on the way from the middle to the sea, which is all round it (1: at the shore) */
const toSea = (x: number, z: number): number => {
  const a = Math.atan2(z / 73, x / 112);
  return ((x / 112) ** 4 + (z / 73) ** 4) ** 0.25 + 0.022 * Math.sin(a * 7) + 0.014 * Math.sin(a * 17 + 1);
};
/** Each of the eight is a valley in a ring of mountains with a pass that looks home. The Frozen Pass has the highest. */
const VALLEYS = Object.keys(SPOTS).filter((id) => id.startsWith('template-')).map((id) => {
  const [x, z] = at(id);
  return { x, z, top: id === 'template-07' ? 34 : 13, home: Math.atan2(HOME[1] - z, HOME[0] - x) };
});
/** how far the mountains reach round a valley, and where they begin, as a share of that */
const RING_X = 17, RING_Z = 13, INNER = 0.55;
function heightAt(x: number, z: number): number {
  let high = 0;
  for (const { x: vx, z: vz, top, home } of VALLEYS) {
    const far = Math.hypot((x - vx) / RING_X, (z - vz) / RING_Z);
    if (far <= INNER || far >= 1) continue;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(z - vz, x - vx) - home), Math.cos(Math.atan2(z - vz, x - vx) - home)));
    high = Math.max(high, top * Math.sin(((far - INNER) / (1 - INNER)) * Math.PI) * Math.min(1, Math.max(0, (off - 0.35) * 3)));
  }
  // (and the hill that the Jewel Deeps go into)
  const [dx, dz] = at('jewel-deeps'), far = Math.hypot(x - dx, z - dz + 7) / 11;
  return far < 1 ? Math.max(high, 9 * (1 + Math.cos(far * Math.PI))) : high;
}
function kindAt(x: number, z: number): LandKind {
  const sea = toSea(x, z), off = toRiver(x, z), high = heightAt(x, z);
  if (sea > 1 || off < 1.6) return 'water';
  if (sea > 0.97 || off < 3) return 'bank';
  return high > 20 ? 'snow' : high > 8 ? 'rock' : 'grass';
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
    built('wall', x + 7 * side, z, 0.7, 5), built('wall', x + 4.5 * side, z + 5, 2.5, 0.7),
    built('tower', x + 7 * side, z + 5, 1.5, 1.5), built('tower', x + 7 * side, z - 5, 1.5, 1.5),
  ]),
  built('wall', x, z - 5, 7, 0.7), built('gate', x, z + 5, 1.8, 0.8), built('keep', x, z - 0.5, 3.4, 2.8),
];
/** from home to a place, not quite straight */
const road = (id: string, by: number): Point[] => {
  const [x, z] = at(id), [hx, hz] = HOME, [mx, mz] = [(x + hx) / 2 - (z - hz) * by * 2, (z + hz) / 2 + (x - hx) * by * 2];
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, from = (1 - t) ** 2, over = 2 * t * (1 - t), to = t ** 2;
    return [hx * from + mx * over + x * to, hz * from + mz * over + z * to] as const;
  });
};
/** how much the road to each of the eight bends, and to which side */
const BENDS = { 'template-01': -0.1, 'template-02': 0.02, 'template-03': 0.1, 'template-04': -0.1, 'template-05': 0.08, 'template-06': 0.2, 'template-07': -0.08, 'template-08': -0.06 };
const [ruinX, ruinZ] = at('template-08'), [gardenX, gardenZ] = at('queens-gardens'), [listsX, listsZ] = at('template-02'), [campX, campZ] = at('template-04'), [landingX, landingZ] = at('template-03');

export const REALM: Land = {
  beyond: 'water', grid: { ...grid, kinds }, relief: { ...grid, heights },
  patches: [
    oblongPatch('sand', listsX, listsZ, 7, 4), oblongPatch('earth', campX, campZ, 7, 5), oblongPatch('floor', gardenX, gardenZ, 7, 5),
    oblongPatch('hedge', gardenX, gardenZ - 5, 7, 0.8), oblongPatch('hedge', gardenX - 7, gardenZ, 0.8, 5), oblongPatch('hedge', gardenX + 7, gardenZ, 0.8, 5),
  ],
  trees: [...wood(-60, -20, 14), ...wood(-28, 50, 9), ...wood(-68, 19, 9), ...wood(26, 44, 10), ...wood(88, -36, 14), ...wood(-34, -62, 8), ...wood(90, 32, 9), ...wood(34, -62, 9)],
  ways: [
    ...Object.entries(BENDS).map(([id, by]) => ({ line: road(id, by), half: 1.3 })),
    // from the road to the lists to each of Richard's grounds
    ...[1, 2, 3, 4, 5, 6].map((no) => { const [x, z] = at(`challenge-${no}`); return { line: [[x - 4, 2] as Point, [x, z] as Point], half: 0.8 }; }),
  ],
  built: [
    built('field', HOME[0] - 8, HOME[1] + 4, 3.5, 3), built('house', HOME[0] - 5, HOME[1] - 4, 2.2, 1.8), built('house', HOME[0] + 5, HOME[1] - 4, 2, 2.2, 0.3), built('house', HOME[0] + 7, HOME[1] + 3, 1.8, 1.8),
    built('dock', landingX - 5, landingZ + 1, 3, 1.1), built('house', landingX + 4, landingZ - 3, 2, 1.7),
    ...castle(at('template-01')), ...castle(at('template-05')), ...castle(at('template-06')),
    built('tent', listsX - 6, listsZ - 5.5, 1.6, 1.6), built('tent', listsX + 6, listsZ - 5.5, 1.6, 1.6), built('tent', campX - 5, campZ - 4, 1.6, 1.6), built('engine', campX + 5.5, campZ - 2.5, 1.4, 2.2, 0.5),
    built('wall', ruinX - 5, ruinZ - 3.5, 3.2, 0.7), built('wall', ruinX + 6, ruinZ + 1.5, 0.7, 3.2), built('tower', ruinX + 6, ruinZ - 4, 1.5, 1.5),
  ],
};
