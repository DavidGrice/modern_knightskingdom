// The open country as a map has it: what lies round the player, a good way farther than the round map ever shows. It is made anew when
// they have gone a stretch of the way.
import { kindNumber, type HeightGrid, type KindGrid, type LandKind, type Tree, type Way } from '@/lib/land';
import { memoLast } from '@/lib/memo';
import { UNIT } from '@/lib/scale';
import { homeGroundY } from '../ground';
import { riverFar, ROAD_HALF, shoreAt, WATER } from '../realm/country';
import { ROADS } from '../realm/lines.data';
import { placeOn } from '../realm/plan';
import { treesNear } from '../realm/woods';

/** the roads, as far as the edges of the places they lead to */
export const COUNTRY_WAYS: readonly Way[] = ROADS.map((line) => ({ line, half: ROAD_HALF }));

/** after so many metres it is made anew; how far it goes from there to every side; and how far apart its points are */
const MOVED = 160, HALF = 336, STEP = 8;
/** how high mountains are bare, over the meadow (metres), and how far the branches of a tree reach that is as large as a brick has it */
const BARE = 34, BRANCHES = { tall: 16.5 * UNIT, low: 11.7 * UNIT } as const;

export interface CountryMap { readonly grid: KindGrid; readonly relief: HeightGrid; readonly trees: readonly Tree[] }
/** which of these maps is that of whoever is at (x, z): the middle of it, in steps of MOVED */
export const cellAt = (x: number, z: number): readonly [number, number] => [Math.round(x / MOVED), Math.round(z / MOVED)];
/** all there is on that */
export const boxAt = ([i, j]: readonly [number, number]) => ({ minX: i * MOVED - HALF, maxX: i * MOVED + HALF, minZ: j * MOVED - HALF, maxZ: j * MOVED + HALF });

function kindAt(x: number, z: number, y: number): LandKind {
  if (placeOn(x, z)) return y > BARE ? 'rock' : 'grass';
  if (y < WATER) return 'water';
  return shoreAt(x, z) < 34 ? 'sand' : riverFar(x, z) < 10 ? 'bank' : 'grass';
}

/** (`version`: that of the ground, for the lands of the places come one after the other) */
export const countryAt = memoLast((i: number, j: number, _version: number): CountryMap => {
  const side = (2 * HALF) / STEP + 1, on = { x0: i * MOVED - HALF, z0: j * MOVED - HALF, step: STEP, cols: side, rows: side };
  const kinds = new Uint8Array(side * side), heights = new Float32Array(side * side);
  for (let row = 0, n = 0; row < side; row++) for (let col = 0; col < side; col++, n++) {
    const x = on.x0 + col * STEP, z = on.z0 + row * STEP, y = homeGroundY(x, z);
    heights[n] = Math.max(y, WATER);
    kinds[n] = kindNumber(kindAt(x, z, y));
  }
  return {
    grid: { ...on, kinds }, relief: { ...on, heights },
    trees: treesNear(i * MOVED, j * MOVED, HALF).map(({ x, z, scale, tall }) => ({ x, z, r: BRANCHES[tall ? 'tall' : 'low'] * scale })),
  };
});
