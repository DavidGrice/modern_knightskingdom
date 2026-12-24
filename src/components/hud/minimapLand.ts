// The land on the minimap (Minimap.tsx): one picture of it from above, browner the higher the ground stands and clear where
// one cannot walk, with the square of the world it shows. It is painted once and kept until other ground is laid, for none
// of it moves.
import { getMountedRegion, groundVersion, homeGroundY, visitedGroundAt, visitedGroundBounds, visitedValley } from '@/game/ground';
import { WORLD_HALF } from '@/game/data/world';
import type { WorldDestination } from '@/game/data/worlds';

export interface MapLand {
  /** the middle of the map, in the world */
  x: number;
  z: number;
  /** metres from there to its edge */
  half: number;
  /** the picture, or null while the ground there is not laid */
  picture: HTMLCanvasElement | null;
}

/** points along each side of the picture: the large map has three pixels to each */
export const LAND_POINTS = 128;
const BROWN = [122, 98, 56] as const;
/** how thickly the lowest ground is painted, and the highest */
const LOWEST = 0.22, HIGHEST = 0.72;
/** the line round a valley: the gold of the map's other borders, thin */
const BORDER = [232, 193, 65, 255 * 0.45] as const;
/** the map reaches this much further than the ground does */
const MARGIN = 1.08;

let painted: { place: string | null; version: number; land: MapLand } | null = null;

/** The land where the player is: at `dest`, or at home (null). A visited place's map is its own: of its valley, or where it
 *  has none (a challenge ground, the Crypt, the arena) of all its ground, about its own middle. */
export function mapLand(dest: WorldDestination | null): MapLand {
  const place = dest?.id ?? null, version = groundVersion();
  if (painted?.place !== place || painted.version !== version) painted = { place, version, land: paint(dest) };
  return painted.land;
}

function paint(dest: WorldDestination | null): MapLand {
  if (!dest) {
    // only the raised land: the meadow round it is the map's own green
    const height = (x: number, z: number) => homeGroundY(x, z) || null;
    return { x: 0, z: 0, half: WORLD_HALF, picture: pictureOf(shadeLand(height, 0, 0, WORLD_HALF)) };
  }
  const valley = visitedValley(dest.id);
  if (valley) {
    const { minX, maxX, minZ, maxZ } = valley.bounds, x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
    const half = MARGIN * Math.max(maxX - minX, maxZ - minZ) / 2;
    const height = (px: number, pz: number) => (valley.holds(px, pz) ? visitedGroundAt(px, pz) : null);
    return { x, z, half, picture: pictureOf(drawBorder(shadeLand(height, x, z, half))) };
  }
  const { x, z } = dest.origin, b = getMountedRegion() === dest.id ? visitedGroundBounds() : null;
  if (!b) return { x, z, half: dest.radius * MARGIN, picture: null };
  const half = MARGIN * Math.max(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z, 1);
  return { x, z, half, picture: pictureOf(shadeLand(visitedGroundAt, x, z, half)) };
}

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

/** `points` with a line along the edge of the land, on the last points outside it */
export function drawBorder(points: Points): Points {
  const n = LAND_POINTS, land = (col: number, row: number) => col >= 0 && col < n && row >= 0 && row < n && points[(row * n + col) * 4 + 3] > 0;
  const edge: number[] = [];
  for (let row = 0, at = 0; row < n; row++) {
    for (let col = 0; col < n; col++, at++) {
      if (!land(col, row) && (land(col - 1, row) || land(col + 1, row) || land(col, row - 1) || land(col, row + 1))) edge.push(at);
    }
  }
  for (const at of edge) points.set(BORDER, at * 4);
  return points;
}

function pictureOf(points: Points): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = LAND_POINTS;
  canvas.getContext('2d')?.putImageData(new ImageData(points, LAND_POINTS, LAND_POINTS), 0, 0);
  return canvas;
}
