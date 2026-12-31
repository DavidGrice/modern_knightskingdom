// The realm on the travel map: where each place lies on it, and the land between them. Both are what the realm is (game/realm/), at so
// many metres to a unit, and a little flatter than it is, as the sheet is wider than it is high. Its mountains, which are the
// landscapes' own, are only told here. Richard's grounds stand along the road to his Tourney Grounds, on either side of it, behind
// gates of their own; and the arena, which has no place in the realm, is put where there was room.
import { kindNumber, oblongPatch, type Built, type BuiltKind, type Land, type LandKind, type Tree } from '@/lib/land';
import type { MarkName } from '@/lib/marks';
import { memoLast } from '@/lib/memo';
import type { Point } from '@/lib/outlines';
import { shoreAt, WATER } from '@/game/realm/country';
import { RIVER } from '@/game/realm/lines.data';
import { Lines } from '@/game/realm/lines';
import { farFromAll, LOTS, type RealmPlace } from '@/game/realm/plan';
import { BY_SEA } from '@/game/travel/ways';
import { routeBetween } from '@/game/realm/routes';
import { dense } from '@/game/realm/woods';

/** so far from its middle it goes to either side */
export const HALF_X = 120, HALF_Z = 80;
export const HOME: Point = [0, 0];

/** how many metres of the realm a unit of this map is, from west to east and from north to south */
export const EAST = 20, SOUTH = 29;
/** a spot of the realm on this map */
export const onChart = (x: number, z: number): Point => [x / EAST, z / SOUTH];
const lot = (place: RealmPlace): Point => onChart(LOTS[place].x, LOTS[place].z);

export interface Spot { at: Point; mark: MarkName; /** its number, for one of many of a kind */ no?: number }
/** The places, by their ids (data/worlds.ts), each in the middle of its square, but for the Rival Castle, which is a little farther north, and the
 *  Hollow Wood, which is a little farther south, so that no name touches the next. */
export const SPOTS: Readonly<Record<string, Spot>> = {
  home: { at: HOME, mark: 'wheat' },
  'template-01': { at: lot('template-01'), mark: 'crown' }, 'template-02': { at: lot('template-02'), mark: 'horse' }, 'template-03': { at: lot('template-03'), mark: 'fish' },
  'template-04': { at: lot('template-04'), mark: 'swords' }, 'template-05': { at: onChart(-800, 510), mark: 'gate' }, 'template-06': { at: lot('template-06'), mark: 'keep' },
  'template-07': { at: lot('template-07'), mark: 'pick' }, 'template-08': { at: lot('template-08'), mark: 'eye' },
  'queens-gardens': { at: lot('queens-gardens'), mark: 'flower' }, 'jewel-deeps': { at: lot('jewel-deeps'), mark: 'jewel' },
  'builders-field': { at: lot('builders-field'), mark: 'stone' },
  'barrow-moor': { at: lot('barrow-moor'), mark: 'moon' },
  'hollow-wood': { at: onChart(1704, -734), mark: 'longbow' },
  'amber-coast': { at: [37.5, 63.5], mark: 'waves' },
  'lantern-harbor': { at: [96, 31], mark: 'flame' },
  'ember-isle': { at: lot('ember-isle'), mark: 'skull' },
  dungeon: { at: [-84.5, 48.5], mark: 'key' }, arena: { at: [-35.5, -58], mark: 'skull' },
  'challenge-1': { at: [21, 12], mark: 'flag', no: 1 }, 'challenge-2': { at: [22, -14], mark: 'flag', no: 2 }, 'challenge-3': { at: [42, 13], mark: 'flag', no: 3 },
  'challenge-4': { at: [43, -11], mark: 'flag', no: 4 }, 'challenge-5': { at: [68.5, 22], mark: 'flag', no: 5 }, 'challenge-6': { at: [64.5, -8], mark: 'flag', no: 6 },
};
const at = (id: string): Point => SPOTS[id].at;

/** a point every 2 units, and a little past the edge */
const STEP = 2, PAST = 10, COLS = (HALF_X + PAST) / STEP * 2 + 1, ROWS = (HALF_Z + PAST) / STEP * 2 + 1;
const river = new Lines([RIVER.map(([x, z]) => onChart(x, z))], 6);
/** Each of the eight is a valley in a ring of mountains with a pass that looks home. The Frozen Pass has the highest. */
const VALLEYS = (Object.keys(LOTS) as RealmPlace[]).filter((id) => id.startsWith('template-')).map((id) => {
  const [x, z] = at(id), { halfX, halfZ } = LOTS[id];
  return { x, z, wide: (0.72 * halfX) / EAST, deep: (0.78 * halfZ) / SOUTH, top: id === 'template-07' ? 34 : 13, home: Math.atan2(HOME[1] - z, HOME[0] - x) };
});
/** where the mountains round a valley begin, as a share of how far they reach */
const INNER = 0.5;
function heightAt(x: number, z: number): number {
  let high = 0;
  for (const { x: vx, z: vz, wide, deep, top, home } of VALLEYS) {
    const far = Math.hypot((x - vx) / wide, (z - vz) / deep);
    if (far <= INNER || far >= 1) continue;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(z - vz, x - vx) - home), Math.cos(Math.atan2(z - vz, x - vx) - home)));
    high = Math.max(high, top * Math.sin(((far - INNER) / (1 - INNER)) * Math.PI) * Math.min(1, Math.max(0, (off - 0.35) * 3)));
  }
  // (and the hill that the Jewel Deeps go into)
  const [dx, dz] = at('jewel-deeps'), far = Math.hypot(x - dx, z - dz + 5) / 9;
  return far < 1 ? Math.max(high, 9 * (1 + Math.cos(far * Math.PI))) : high;
}
/** (the beach is as wide as one can see it be: a unit and a half) */
function kindAt(x: number, z: number): LandKind {
  const inland = shoreAt(x * EAST, z * SOUTH), off = river.far(x, z), high = heightAt(x, z);
  if (inland < -WATER || off < 0.8) return 'water';
  if (inland < 45 || off < 1.8) return 'bank';
  return high > 20 ? 'snow' : high > 8 ? 'rock' : 'grass';
}

const built = (kind: BuiltKind, x: number, z: number, halfX: number, halfZ: number, turn = 0): Built => ({ kind, x, z, turn, halfX, halfZ });
const castle = ([x, z]: Point): Built[] => [
  ...[-1, 1].flatMap((side) => [
    built('wall', x + 7 * side, z, 0.7, 5), built('wall', x + 4.5 * side, z + 5, 2.5, 0.7),
    built('tower', x + 7 * side, z + 5, 1.5, 1.5), built('tower', x + 7 * side, z - 5, 1.5, 1.5),
  ]),
  built('wall', x, z - 5, 7, 0.7), built('gate', x, z + 5, 1.8, 0.8), built('keep', x, z - 0.5, 3.4, 2.8),
];
/** the road from home to a place, on to its middle */
export const roadTo = (id: string): Point[] => [HOME, ...(routeBetween(null, id) ?? []).slice(1).map(([x, z]) => onChart(x, z)), at(id)];
/** How far apart the trees stand on this map, each of them for a good many: where the woods are at least so thick, and no road goes. */
const APART = 2.9, THICK = 0.3;
function woods(roads: readonly Point[][]): Tree[] {
  const ways = new Lines(roads, 5), spots = Object.values(SPOTS).map((spot) => spot.at), trees: Tree[] = [];
  for (let row = 0, z = -HALF_Z; z < HALF_Z; row++, z += APART * 0.86) for (let x = -HALF_X + (row % 2) * APART / 2; x < HALF_X; x += APART) {
    const [east, south] = [x * EAST, z * SOUTH];
    if (dense(east, south) < THICK || shoreAt(east, south) < 60 || farFromAll(east, south) < 20 || river.far(x, z) < 2.8 || ways.far(x, z) < 2.6) continue;
    if (spots.every(([sx, sz]) => Math.hypot(sx - x, sz - z) > 5) && Math.hypot(x, z) > 11) trees.push({ x, z, r: 1.7 + (Math.abs(Math.round(x)) % 3) * 0.2 });
  }
  return trees;
}

/** (it takes a moment: when the map is opened for the first time) */
export const theRealm = memoLast((): Land => {
  const grid = { x0: -HALF_X - PAST, z0: -HALF_Z - PAST, step: STEP, cols: COLS, rows: ROWS };
  const kinds = new Uint8Array(COLS * ROWS), heights = new Float32Array(COLS * ROWS);
  for (let row = 0, n = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++, n++) {
      const x = grid.x0 + col * STEP, z = grid.z0 + row * STEP;
      kinds[n] = kindNumber(kindAt(x, z));
      heights[n] = heightAt(x, z);
    }
  }
  const roads = Object.keys(LOTS).filter((id) => id !== BY_SEA).map(roadTo);
  const [ruinX, ruinZ] = at('template-08'), [gardenX, gardenZ] = at('queens-gardens'), [listsX, listsZ] = at('template-02'), [campX, campZ] = at('template-04'), [landingX, landingZ] = at('template-03');
  return {
    beyond: 'water', grid: { ...grid, kinds }, relief: { ...grid, heights },
    patches: [
      oblongPatch('sand', listsX, listsZ, 7, 4), oblongPatch('earth', campX, campZ, 7, 5), oblongPatch('floor', gardenX, gardenZ, 6, 4.5),
      oblongPatch('hedge', gardenX, gardenZ - 4.5, 6, 0.8), oblongPatch('hedge', gardenX - 6, gardenZ, 0.8, 4.5), oblongPatch('hedge', gardenX + 6, gardenZ, 0.8, 4.5),
    ],
    trees: woods(roads), ways: roads.map((line) => ({ line, half: 0.9 })),
    built: [
      built('field', HOME[0] - 8, HOME[1] + 4, 3.5, 3), built('house', HOME[0] - 5, HOME[1] - 4, 2.2, 1.8), built('house', HOME[0] + 5, HOME[1] - 4, 2, 2.2, 0.3), built('house', HOME[0] + 7, HOME[1] + 3, 1.8, 1.8),
      built('dock', landingX - 5, landingZ + 1, 3, 1.1), built('house', landingX + 4, landingZ - 3, 2, 1.7),
      ...castle(at('template-01')), ...castle(at('template-05')), ...castle(at('template-06')),
      built('tent', listsX - 6, listsZ - 5.5, 1.6, 1.6), built('tent', listsX + 6, listsZ - 5.5, 1.6, 1.6), built('tent', campX - 5, campZ - 4, 1.6, 1.6), built('engine', campX + 5.5, campZ - 2.5, 1.4, 2.2, 0.5),
      built('wall', ruinX - 5, ruinZ - 3.5, 3.2, 0.7), built('wall', ruinX + 6, ruinZ + 1.5, 0.7, 3.2), built('tower', ruinX + 6, ruinZ - 4, 1.5, 1.5),
    ],
  };
});
