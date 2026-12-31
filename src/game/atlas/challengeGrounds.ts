// The challenge grounds that the game has laid itself (challengeGrounds/), as a map has them: grass all over, their hills, the road and
// the way in, their woods, and the platform of the third. (Castles, walls and tents are on it as whatever stands about in a world is.)
import { oblongPatch, type Land } from '@/lib/land';
import type { Point } from '@/lib/outlines';
import { grovesOf, halfOf, wayInX, woodsOf } from '../challengeGrounds/land';
import { PLATE_LONG, PLATFORM, PLATFORM_GROUND, planOf } from '../challengeGrounds/plan';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { surveyVisited } from '../ground';
import type { ClaimedPlot } from '../types';
import { reliefOf } from './landscape';
import { treesOf, WAY_HALF } from './ownPlaces';
import { waysOf } from './roads';

/** every so many metres the way in is told on the map */
const STEP = 4;

/** the land of a challenge ground, where the player may have claimed a `plot` */
export function challengeLand(ground: string, plot: ClaimedPlot | undefined): Land {
  const { origin } = WORLD_DESTINATION_BY_ID[ground], { road, roadEnd } = planOf(ground), survey = surveyVisited(), way = wayInX(ground), half = halfOf(ground);
  const { x, z, halfX, halfZ, ramp: { long, half: broad } } = PLATFORM;
  return {
    beyond: 'grass', built: [],
    patches: ground !== PLATFORM_GROUND ? [] : [
      oblongPatch('path', origin.x + x - halfX - long / 2, origin.z + z, long / 2, broad, 0), oblongPatch('floor', origin.x + x, origin.z + z, halfX, halfZ, 0),
    ],
    trees: [...treesOf(woodsOf(ground).hills, origin), ...treesOf(grovesOf(ground, plot), origin)],
    ways: [
      ...waysOf(road.map((plate) => ({ x: origin.x + plate.x, z: origin.z + plate.z, long: PLATE_LONG, mask: plate.mask }))),
      { half: WAY_HALF, line: Array.from({ length: Math.floor((half + roadEnd) / STEP) + 1 }, (_, i): Point => { const north = roadEnd - i * STEP; return [origin.x + way(north), origin.z + north]; }) },
    ],
    ...(survey && { relief: reliefOf(survey) }),
  };
}
