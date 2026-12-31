// The roads of a map, made out of the plates that they are paved with: each a line, from one of its ends or forks to the next.
import type { Way } from '@/lib/land';
import { ownToWorld } from '@/lib/math';
import type { Point } from '@/lib/outlines';
import type { Laid } from '../data/bakes';
import { PIECES, ROAD_HALF_WIDTH, ROAD_TILE, rotMask, routeCells } from '../data/road';

/** A plate: its middle, how long it is, how it is turned, and the sides its road leads to. Those are told by the bits that
 *  data/road.ts has for them: 1 north, 2 east, 4 south, 8 west. */
export interface Plate { x: number; z: number; long: number; turn?: number; mask: number }

/** how much of a plate the road on it takes up, to either side of its middle */
const HALF = ROAD_HALF_WIDTH / ROAD_TILE;
/** ends as close together as this are one (metres), and so many steps take a bend round */
const ONE = 0.4, BEND = 6;
/** from the middle of a plate to each of its sides, in turn */
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** the lines on one plate: through it, round its corner, or from its middle to every side that a fork leads to */
function linesOn({ long, mask }: Plate): Point[][] {
  const half = long / 2, sides = [0, 1, 2, 3].filter((side) => mask & (1 << side));
  const edge = (side: number): Point => [SIDES[side][0] * half, SIDES[side][1] * half];
  if (sides.length < 2) return sides.map((side) => [edge((side + 2) % 4), edge(side)]);
  const [a, b] = sides;
  if (sides.length > 2) return sides.map((side) => [[0, 0], edge(side)]);
  if (b - a === 2) return [[edge(a), edge(b)]];
  const [ax, az] = edge(a), [bx, bz] = edge(b), cx = ax + bx, cz = az + bz; // (the corner that the bend goes round)
  return [Array.from({ length: BEND + 1 }, (_, i): Point => {
    const t = (i / BEND) * (Math.PI / 2);
    return [cx + (ax - cx) * Math.cos(t) + (bx - cx) * Math.sin(t), cz + (az - cz) * Math.cos(t) + (bz - cz) * Math.sin(t)];
  })];
}

/** The roads that these plates make. */
export function waysOf(plates: readonly Plate[]): Way[] {
  const pieces = plates.flatMap((plate) => linesOn(plate).map((line) => ({
    half: plate.long * HALF, line: line.map(([u, v]): Point => { const { x, z } = ownToWorld(plate, u, v); return [x, z]; }),
  })));
  const isOne = ([ax, az]: Point, [bx, bz]: Point): boolean => Math.hypot(ax - bx, az - bz) < ONE;
  const left = new Set(pieces);
  /** the one other piece that goes on from the end of a line, if there is just one */
  const onFrom = (end: Point): (typeof pieces)[number] | null => {
    const there = pieces.filter(({ line }) => isOne(line[0], end) || isOne(line[line.length - 1], end));
    const next = there.length === 2 ? there.find((piece) => left.has(piece)) : undefined;
    return next ?? null;
  };
  const ways: Way[] = [];
  for (const piece of pieces) {
    if (!left.delete(piece)) continue;
    let line = piece.line;
    for (let turned = 0; turned < 2; turned++) { // on to its end, and then back from its beginning
      for (let next = onFrom(line[line.length - 1]); next; next = onFrom(line[line.length - 1])) {
        left.delete(next);
        line = [...line, ...(isOne(next.line[0], line[line.length - 1]) ? next.line : [...next.line].reverse()).slice(1)];
      }
      line = [...line].reverse();
    }
    ways.push({ half: piece.half, line });
  }
  return ways;
}

/** The road at home. A plate that only one other is beside leads on through to its far side (Road.tsx). */
export function homePlates(): Plate[] {
  const cells = routeCells(), laid = new Set(cells.map(([x, z]) => `${x},${z}`));
  return cells.map(([x, z]) => {
    const beside = SIDES.reduce((mask, [dx, dz], side) => (laid.has(`${x + dx},${z + dz}`) ? mask | (1 << side) : mask), 0);
    const through = [1, 2, 4, 8].includes(beside) ? beside | rotMask(beside, 2) : beside;
    return { x: x * ROAD_TILE, z: z * ROAD_TILE, long: ROAD_TILE, mask: through };
  });
}

/** What the roads of a world are laid with (data/bakes.ts), by its map's units: a straight plate leads north and south, a corner
 *  north and east. `long`: how long a plate is, `place` where a spot of the map is. */
export const laidPlates = (laid: readonly Laid[], long: number, place: (x: number, z: number) => { x: number; z: number }): Plate[] => (
  laid.map(({ kind, x, z, quarters }) => ({ ...place(x, z), long, mask: rotMask(kind === 'corner' ? 1 | 2 : 1 | 4, quarters) }))
);

/** a plate of a road that the player has laid themselves, or null if this piece of the catalogue is none */
export function placedPlate(type: string, at: { x: number; z: number; turn: number }, long: number): Plate | null {
  const piece = PIECES.find(({ id }) => type === `gen_${id}`);
  return piece ? { ...at, long, mask: piece.mask } : null;
}
