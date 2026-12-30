// The homestead as a map has it, but for what is built there: the meadow with its hills, the pond and the brook, the dug water, the
// road, and the plots of land that something grows on.
import { oblongPatch, roundPatch, stripPatch, type Land, type Patch } from '@/lib/land';
import { memoLast } from '@/lib/memo';
import { CULTIVATED_PLOTS } from '../data/cultivatedPlots';
import { GROUNDS } from '../data/grounds';
import { troddenR } from '../data/landTiers';
import { MERCHANT_CAMP_WALLS } from '../data/trade';
import { BROOK, FISHING_DOCK, HUT_PIECE, POND, VILLAGE_HUTS } from '../data/world';
import { surveyHome } from '../ground';
import type { WaterFeature } from '../types';
import { reliefOf } from './landscape';
import { emptyMap, setPiece } from './pieces';
import { homePlates, waysOf } from './roads';

/** how wide the sand is round the pond, and along what the player digs (metres) */
const SHORE = 1.6, BANK = 1.4;
/** half the brook's breadth */
const BROOK_HALF = 1.2;

/** the hills, which are sunk into the meadow all round their feet: what is lower than that is the meadow */
const hills = memoLast((_version: number): Land['relief'] => {
  const survey = surveyHome();
  return survey ? reliefOf({ ...survey, heights: survey.heights.map((y) => Math.max(0, y || 0)) }) : undefined;
});

const still = memoLast((): Pick<Land, 'ways' | 'built'> & { water: Patch[] } => {
  const on = emptyMap(), { startX, startZ, endX, endZ, yaw: turn, halfWidth } = FISHING_DOCK;
  for (const { x, z, yaw } of VILLAGE_HUTS) setPiece(on, HUT_PIECE, { x, z, turn: yaw });
  for (const { model, x, z, yaw } of MERCHANT_CAMP_WALLS) setPiece(on, model, { x, z, turn: yaw });
  on.built.push({ kind: 'dock', x: (startX + endX) / 2, z: (startZ + endZ) / 2, turn, halfX: halfWidth, halfZ: Math.hypot(endX - startX, endZ - startZ) / 2 });
  for (const { x, z, halfX, halfZ } of [...GROUNDS, ...CULTIVATED_PLOTS]) on.built.push({ kind: 'pen', x, z, turn: 0, halfX, halfZ });
  return {
    ways: waysOf(homePlates()), built: on.built,
    water: [
      roundPatch('sand', POND.x, POND.z, POND.radius + SHORE), roundPatch('water', POND.x, POND.z, POND.radius),
      stripPatch('water', [[BROOK.startX, BROOK.startZ], [BROOK.endX, BROOK.endZ]], BROOK_HALF),
    ],
  };
});

export const homeLand = memoLast((version: number, landTier: number, dug: readonly WaterFeature[]): Land => {
  const { ways, built, water } = still();
  return {
    beyond: 'grass', relief: hills(version), trees: [], ways, built,
    patches: [
      roundPatch('earth', 0, 0, troddenR(landTier)), ...water,
      ...dug.map(({ x, z, halfX, halfZ }) => oblongPatch('sand', x, z, halfX + BANK, halfZ + BANK)),
      ...dug.map(({ x, z, halfX, halfZ }) => oblongPatch('water', x, z, halfX, halfZ)),
    ],
  };
});
