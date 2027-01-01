// Lines over the map, and how far a spot is from the nearest: shores, rivers and roads. There are some thousand pieces of them,
// and the country asks for every corner of its ground, so the pieces lie sorted by the squares of the map they come near.
//
// A leaf: numbers in, numbers out.

export type Line = readonly (readonly [x: number, z: number])[];

/** where on a line something is nearest to a spot */
export interface OnLine {
  /** how far it is from there (metres) */
  far: number;
  /** which of the lines, and how many metres from its beginning */
  line: number;
  along: number;
  /** the nearest point itself, and the way the line goes there (one metre of it) */
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/** a side of the squares that the pieces are sorted by (metres) */
const SQUARE = 64;
const keyOf = (x: number, z: number): number => (Math.floor(x / SQUARE) + 4096) * 8192 + Math.floor(z / SQUARE) + 4096;

export class Lines {
  /** six numbers for each piece: where it begins, how far it goes to the east and the south, on which line it is, and how many
   *  metres from the beginning of that */
  private readonly pieces: number[] = [];
  private readonly squares = new Map<number, number[]>();

  /** `reach`: how far off they are ever asked about (metres). What is farther off is not found. */
  constructor(lines: readonly Line[], private readonly reach: number) {
    lines.forEach((line, n) => {
      let along = 0;
      for (let i = 1; i < line.length; i++) {
        const [x, z] = line[i - 1], [dx, dz] = [line[i][0] - x, line[i][1] - z], at = this.pieces.length;
        this.pieces.push(x, z, dx, dz, n, along);
        along += Math.hypot(dx, dz);
        for (let sx = Math.floor((Math.min(x, x + dx) - reach) / SQUARE); sx * SQUARE <= Math.max(x, x + dx) + reach; sx++) {
          for (let sz = Math.floor((Math.min(z, z + dz) - reach) / SQUARE); sz * SQUARE <= Math.max(z, z + dz) + reach; sz++) {
            const key = keyOf(sx * SQUARE, sz * SQUARE), there = this.squares.get(key);
            if (there) there.push(at); else this.squares.set(key, [at]);
          }
        }
      }
    });
  }

  /** how far (x, z) is from the nearest of them; Infinity where none is within reach */
  far(x: number, z: number): number {
    const there = this.squares.get(keyOf(x, z)), p = this.pieces;
    if (!there) return Infinity;
    let least = this.reach * this.reach;
    for (const at of there) {
      const dx = p[at + 2], dz = p[at + 3], [ox, oz] = [x - p[at], z - p[at + 1]];
      const t = Math.max(0, Math.min(1, (ox * dx + oz * dz) / (dx * dx + dz * dz || 1))), [wx, wz] = [ox - t * dx, oz - t * dz];
      const d = wx * wx + wz * wz;
      if (d < least) least = d;
    }
    return least < this.reach * this.reach ? Math.sqrt(least) : Infinity;
  }

  /** ...and where on it that is, or null */
  nearest(x: number, z: number): OnLine | null {
    const there = this.squares.get(keyOf(x, z)), p = this.pieces;
    let best: OnLine | null = null, least = this.reach;
    for (const at of there ?? []) {
      const dx = p[at + 2], dz = p[at + 3], long = Math.hypot(dx, dz) || 1;
      const t = Math.max(0, Math.min(1, ((x - p[at]) * dx + (z - p[at + 1]) * dz) / (long * long)));
      const nx = p[at] + t * dx, nz = p[at + 1] + t * dz, far = Math.hypot(x - nx, z - nz);
      if (far < least) {
        least = far;
        best = { far, line: p[at + 4], along: p[at + 5] + t * long, x: nx, z: nz, dx: dx / long, dz: dz / long };
      }
    }
    return best;
  }
}

/** whether a spot is within a line that comes back to where it began */
export function within(line: Line, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, az] = line[i], [bx, bz] = line[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
/** a line that comes back to where it began, with the last piece of it */
export const closed = (line: Line): Line => [...line, line[0]];

export const longOf = (line: Line): number => line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);

/** the spot so many metres along a line, and the way it goes there; its end for whoever goes farther */
export function alongLine(line: Line, metres: number): { x: number; z: number; dx: number; dz: number } {
  let left = Math.max(0, metres);
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], long = Math.hypot(bx - ax, bz - az);
    if (left <= long || i === line.length - 1) {
      const t = Math.min(left, long), dx = (bx - ax) / (long || 1), dz = (bz - az) / (long || 1);
      return { x: ax + dx * t, z: az + dz * t, dx, dz };
    }
    left -= long;
  }
  return { x: line[0][0], z: line[0][1], dx: 0, dz: -1 };
}
