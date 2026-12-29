// The land on the minimap (Minimap.tsx): one picture of all of it from above, browner the higher the ground stands and clear
// where there is none, with the square of the world it shows. It is painted once and kept until other ground is laid, for
// none of it moves. And what is built on it that one would look for on a map: a castle, its walls, a bridge.
import { clamp, ownToWorld } from '@/lib/math';
import { memoLast } from '@/lib/memo';
import { sizeOf, type ThingName } from '@/game/data/dressing';
import { getMountedRegion, groundVersion, homeGroundY, isBeneath, isTwofold, visitedGroundAt, visitedGroundBounds } from '@/game/ground';
import { WORLD_HALF } from '@/game/data/world';
import { isOpenWorld, isOwnPlace, type WorldDestination } from '@/game/data/worlds';
import type { Setting } from '@/game/scenery';
import { bricksOnMap } from './placePicture';

export interface MapLand {
  /** the middle of the map, in the world */
  x: number;
  z: number;
  /** metres from there to its edge */
  half: number;
  /** metres to each side of the player on the small map, where that is less than NEAR */
  near?: number;
  /** the picture, or null while the ground there is not laid */
  picture: HTMLCanvasElement | null;
}

/** points along each side of the picture: some two and a half metres apart in the widest of the worlds */
export const LAND_POINTS = 512;
const BROWN = [122, 98, 56] as const;
/** how thickly the lowest ground is painted, and the highest */
const LOWEST = 0.22, HIGHEST = 0.72;
/** the map reaches this much further than the ground does */
const MARGIN = 1.08;
/** the small map shows no more than this many metres to each side of its middle: as much as all of the homestead */
const NEAR = WORLD_HALF;
/** and of a place the game has laid itself, whose walks and tunnels are a few steps wide, this many */
const NEAR_BRICKS = 80;

let painted: { place: string | null; version: number; lands: Map<boolean, MapLand> } | null = null;

/** The land where the player is, all of it: at `dest`, or at home (null). A visited place's map is its own, about its own
 *  middle: an open world's is the middle of its land, any other's (a challenge ground, the Crypt, the arena) its origin. */
export function mapLand(dest: WorldDestination | null): MapLand {
  const place = dest?.id ?? null, version = groundVersion();
  if (painted?.place !== place || painted.version !== version) painted = { place, version, lands: new Map() };
  const { lands } = painted, down = isBeneath(), known = lands.get(down), other = !down;
  // Of a mine under a hill there are two. The one that is not wanted yet is painted when the map is asked for the next time:
  // it takes a moment, and whoever walks into the mine is not to be stopped by that.
  if (known && isTwofold() && !lands.has(other)) lands.set(other, paint(dest, other));
  const land = known ?? paint(dest, down);
  lands.set(down, land);
  return land;
}

function paint(dest: WorldDestination | null, down: boolean): MapLand {
  if (!dest) {
    // only the raised land: the meadow round it is the map's own green
    const height = (x: number, z: number) => homeGroundY(x, z) || null;
    return { x: 0, z: 0, half: WORLD_HALF, picture: pictureOf(shadeLand(height, 0, 0, WORLD_HALF)) };
  }
  const b = getMountedRegion() === dest.id ? visitedGroundBounds() : null;
  if (!b) return { ...dest.origin, half: dest.radius * MARGIN, picture: null };
  const { x, z } = isOpenWorld(dest.id) ? { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 } : dest.origin;
  const half = MARGIN * Math.max(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z, 1);
  const picture = pictureOf(shadeLand((a, b) => visitedGroundAt(a, b, down), x, z, half)), own = isOwnPlace(dest.id), pen = own && picture.getContext('2d');
  // (such a place is all that is laid there, and nothing of that is land)
  if (pen) {
    const scale = LAND_POINTS / (half * 2);
    bricksOnMap(pen, dest.id, down, scale, (dest.origin.x - x + half) * scale, (dest.origin.z - z + half) * scale);
  }
  return { x, z, half, picture, ...(own && { near: NEAR_BRICKS }) };
}

/** The square of `land` that the map shows: all of it on the large one. Where that is too much to be read on the small one,
 *  it is what lies round the player there, as far as there is land. */
export function mapView(land: MapLand, { x, z }: { x: number; z: number }, large: boolean): { x: number; z: number; half: number } {
  const half = large ? land.half : Math.min(land.half, land.near ?? NEAR), room = land.half - half;
  return { x: clamp(x, land.x - room, land.x + room), z: clamp(z, land.z - room, land.z + room), half };
}

/** a building as it is seen from above: how wide and deep it is, and how far it is turned about its middle (x, z) */
export interface Footprint { x: number; z: number; turn: number; wide: number; deep: number }
/** what of the scenery is on the map: the hill with all that stands on it, the walls with their corners, and the bridge */
const ON_THE_MAP: ReadonlySet<ThingName> = new Set<ThingName>(['castleHill', 'lowWall', 'buttressedWall', 'windowedWall', 'smallCorner', 'bandedCorner', 'riverBridge']);

/** the castles, walls and bridges among what stands about in a world (game/scenery.ts) */
export const buildingsOf = memoLast((settings: readonly Setting[]): Footprint[] => settings.flatMap(({ x, z, yaw: turn = 0, of }) => (
  of.filter(({ what }) => ON_THE_MAP.has(what)).map(({ what, x: right, z: toFront, yaw = 0 }) => {
    const [wide, , deep] = sizeOf(what);
    return { ...ownToWorld({ x, z, turn }, right, toFront), turn: turn + yaw, wide, deep };
  })
)));

type Points = Uint8ClampedArray<ArrayBuffer>;

/** The square of land `half` metres to each side of (cx, cz), as LAND_POINTS rows of as many points of four numbers (red,
 *  green, blue and how thick), north at the top. */
export function shadeLand(height: (x: number, z: number) => number | null, cx: number, cz: number, half: number): Points {
  const n = LAND_POINTS, step = (half * 2) / n;
  const heights = new Float32Array(n * n);
  let lowest = Infinity, highest = -Infinity;
  for (let row = 0, at = 0; row < n; row++) {
    for (let col = 0; col < n; col++, at++) {
      const y = height(cx - half + (col + 0.5) * step, cz - half + (row + 0.5) * step);
      heights[at] = y ?? NaN;
      if (y === null) continue;
      if (y < lowest) lowest = y;
      if (y > highest) highest = y;
    }
  }
  const points = new Uint8ClampedArray(n * n * 4);
  const range = highest - lowest || 1;
  heights.forEach((y, at) => {
    if (Number.isNaN(y)) return;
    points.set([...BROWN, 255 * (LOWEST + ((y - lowest) / range) * (HIGHEST - LOWEST))], at * 4);
  });
  return points;
}

function pictureOf(points: Points): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = LAND_POINTS;
  canvas.getContext('2d')?.putImageData(new ImageData(points, LAND_POINTS, LAND_POINTS), 0, 0);
  return canvas;
}
