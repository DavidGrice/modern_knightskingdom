// What is drawn of the open country (components/realm/Country.tsx), piece by piece of its lattice (country.ts): its ground, near by
// in all of its squares and farther off in larger ones; its water; and its roads.
//
// Numbers in, numbers out: arrays for the graphics card, and nothing of three.
import { CELL, countryY, PICTURE, PIECE, pieceOf, REACH, soilAt, WATER, type Soil } from './country';
import type { Line } from './lines';
import { alongLine, longOf } from './lines';
import { boxOf, isWild, LOTS } from './plan';

export interface Drawn { position: number[]; normal: number[]; uv: number[]; index: number[] }
export interface DrawnGround extends Drawn { soil: number[] }

/** as deep under water as this nobody sees the ground, and none is drawn */
const UNSEEN = WATER - 2.6;
/** how far down the edge of a piece hangs that is drawn in larger squares than all: whatever gap there is between it and the next
 *  is closed by that (metres) */
const SKIRT = 4;
/** the squares of the places, whose ground is their own; and of those that see to the country's water there as well */
const OWN = Object.values(LOTS).map(boxOf), WILDS = Object.entries(LOTS).filter(([place]) => isWild(place)).map(([, it]) => boxOf(it));

/** The ground of a piece in squares of `step` cells of the lattice, but where a place has its own; or null where there is nothing
 *  to be seen of it. */
export function groundOf(px: number, pz: number, step: 1 | 2 | 4): DrawnGround | null {
  const heights = pieceOf(px, pz), row = PIECE + 1, x0 = REACH.x0 + px * PIECE * CELL, z0 = REACH.z0 + pz * PIECE * CELL;
  const near = OWN.filter((box) => box.x0 < x0 + PIECE * CELL && box.x1 > x0 && box.z0 < z0 + PIECE * CELL && box.z1 > z0);
  const out: DrawnGround = { position: [], normal: [], uv: [], soil: [], index: [] };
  const known = new Int32Array(row * row).fill(-1), soil: Soil = { r: 0, g: 0, b: 0, share: 0 };
  const add = (x: number, y: number, z: number, down = 0): number => {
    out.position.push(x, y - down, z);
    // (told from as far to either side as a small square is wide, so that no seam is seen where two sizes of them meet)
    const nx = countryY(x - CELL, z) - countryY(x + CELL, z), nz = countryY(x, z - CELL) - countryY(x, z + CELL), long = Math.hypot(nx, nz, 2 * CELL);
    out.normal.push(nx / long, 2 * CELL / long, nz / long);
    out.uv.push(x / PICTURE, -z / PICTURE);
    const { r, g, b, share } = soilAt(x, z, y, soil);
    out.soil.push(r, g, b, share);
    return out.position.length / 3 - 1;
  };
  const corner = (i: number, j: number): number => {
    const at = j * row + i;
    return known[at] < 0 ? (known[at] = add(x0 + i * CELL, heights[at], z0 + j * CELL)) : known[at];
  };
  const square = (i: number, j: number, by: number): void => {
    if (Math.max(heights[j * row + i], heights[j * row + i + by], heights[(j + by) * row + i], heights[(j + by) * row + i + by]) < UNSEEN) return;
    const [nw, ne, sw, se] = [corner(i, j), corner(i + by, j), corner(i, j + by), corner(i + by, j + by)];
    out.index.push(nw, sw, ne, ne, sw, se);
    if (by === 1) return;
    // the skirt
    const hang = (a: number, b: number): void => {
      const [c, d] = [a, b].map((of) => {
        const [x, y, z] = out.position.slice(of * 3, of * 3 + 3);
        return add(x, y, z, SKIRT);
      });
      out.index.push(a, c, b, b, c, d);
    };
    if (j === 0) hang(ne, nw);
    if (j + by === PIECE) hang(sw, se);
    if (i === 0) hang(nw, sw);
    if (i + by === PIECE) hang(se, ne);
  };
  for (let j = 0; j < PIECE; j += step) for (let i = 0; i < PIECE; i += step) {
    const [a, b, c, d] = [x0 + i * CELL, z0 + j * CELL, x0 + (i + step) * CELL, z0 + (j + step) * CELL];
    const there = near.filter((box) => box.x0 < c && box.x1 > a && box.z0 < d && box.z1 > b);
    if (!there.length) { square(i, j, step); continue; }
    if (there.some((box) => box.x0 <= a && box.x1 >= c && box.z0 <= b && box.z1 >= d)) continue;
    // where the edge of a place goes through a large square, that is drawn in small ones
    for (let l = 0; l < step; l++) for (let k = 0; k < step; k++) {
      const [x, z] = [a + (k + 0.5) * CELL, b + (l + 0.5) * CELL];
      if (!there.some((box) => box.x0 < x && box.x1 > x && box.z0 < z && box.z1 > z)) square(i + k, j + l, 1);
    }
  }
  return out.index.length ? out : null;
}

/** what the picture of the water covers once (metres) */
const RIPPLES = 9;
/** The water of a piece, level, wherever the ground there is lower than that; or null. */
export function waterOf(px: number, pz: number): Drawn | null {
  const heights = pieceOf(px, pz), row = PIECE + 1, x0 = REACH.x0 + px * PIECE * CELL, z0 = REACH.z0 + pz * PIECE * CELL;
  const near = WILDS.filter((box) => box.x0 < x0 + PIECE * CELL && box.x1 > x0 && box.z0 < z0 + PIECE * CELL && box.z1 > z0);
  const isTheirs = (x: number, z: number): boolean => near.some((box) => box.x0 < x && box.x1 > x && box.z0 < z && box.z1 > z);
  const wet = (i: number, j: number): boolean => !(near.length && isTheirs(x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL)) && Math.min(heights[j * row + i], heights[j * row + i + 1], heights[(j + 1) * row + i], heights[(j + 1) * row + i + 1]) < WATER;
  const out: Drawn = { position: [], normal: [], uv: [], index: [] };
  // as few rectangles as there are: the same run of squares in one row after the other is one
  let open: { from: number; to: number; since: number }[] = [];
  const lay = ({ from, to, since }: (typeof open)[number], until: number): void => {
    const at = out.position.length / 3;
    for (const [i, j] of [[from, since], [to, since], [from, until], [to, until]]) {
      const [x, z] = [x0 + i * CELL, z0 + j * CELL];
      out.position.push(x, WATER, z);
      out.normal.push(0, 1, 0);
      out.uv.push(x / RIPPLES, -z / RIPPLES);
    }
    out.index.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
  };
  for (let j = 0; j <= PIECE; j++) {
    const runs: typeof open = [];
    for (let i = 0; j < PIECE && i < PIECE; i++) {
      if (!wet(i, j)) continue;
      const from = i;
      while (i < PIECE && wet(i, j)) i++;
      const same = open.find((run) => run.from === from && run.to === i);
      runs.push(same ?? { from, to: i, since: j });
    }
    for (const run of open) if (!runs.includes(run)) lay(run, j);
    open = runs;
  }
  return out.index.length ? out : null;
}

/** The sea past the last piece of the lattice, as far as anybody sees. */
export function seaRound(far: number): Drawn {
  const { x0, x1, z0, z1 } = REACH, out: Drawn = { position: [], normal: [], uv: [], index: [] };
  for (const [a, b, c, d] of [[x0 - far, z0 - far, x1 + far, z0], [x0 - far, z1, x1 + far, z1 + far], [x0 - far, z0, x0, z1], [x1, z0, x1 + far, z1]]) {
    const at = out.position.length / 3;
    for (const [x, z] of [[a, b], [c, b], [a, d], [c, d]]) {
      out.position.push(x, WATER, z);
      out.normal.push(0, 1, 0);
      out.uv.push(x / RIPPLES, -z / RIPPLES);
    }
    out.index.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
  }
  return out;
}

// ---- roads ----

/** How long the pieces are that a road bends in (metres), how many it has across, and how far it lies over the ground: with longer
 *  ones, or lower, the ground would come up through it. */
const STEP = 1.6, ACROSS = 6, OVER = 0.05;
/** how much higher over a fold in the ground, at the most (metres): what stands up more than that is no fold but a rock */
const FOLD = 0.25;
/** what it is trodden of: earth, darker in the two ruts, and grass coming in from the sides */
const EARTH = [0.48, 0.33, 0.125], RUT = [0.33, 0.215, 0.08], EDGE = [0.27, 0.32, 0.06];

/** over how many metres its end is lost in what lies there, where it `ends` so */
const FADES = 4;

/** A road along `line`, `half` metres to each side of its middle, on the ground as `heightAt` has it. It has no edge: the fourth of its
 *  colours is how much of it there is, and that is none at its sides, nor at its end if it `ends`, on a paved road for one. */
export function roadOf(line: Line, half: number, heightAt: (x: number, z: number) => number, ends = false): Drawn & { color: number[] } {
  const long = longOf(line), rows = Math.max(1, Math.round(long / STEP)), out = { position: [], normal: [], uv: [], index: [], color: [] } as Drawn & { color: number[] };
  const { position } = out, up: number[] = [];
  for (let k = 0; k <= rows; k++) {
    const s = k * long / rows, { x, z } = alongLine(line, s), [p, q] = [alongLine(line, s - 4), alongLine(line, s + 4)];
    const way = Math.hypot(q.x - p.x, q.z - p.z) || 1, [ax, az] = [(p.z - q.z) / way, (q.x - p.x) / way]; // (to the right)
    for (let i = 0; i <= ACROSS; i++) {
      const u = i / ACROSS * 2 - 1, wavers = 1 + 0.12 * Math.sin(s * 0.7 + Math.sign(u) * 2) * Math.abs(u), [cx, cz] = [x + ax * u * half * wavers, z + az * u * half * wavers];
      position.push(cx, heightAt(cx, cz) + OVER, cz);
      up.push(0);
      out.normal.push(0, 1, 0);
      out.uv.push(u, s);
      const rut = Math.abs(u) > 0.2 && Math.abs(u) < 0.5 ? 0.85 : 0, isSide = Math.abs(u) > 0.9, edge = isSide ? 0.8 : 0;
      for (let c = 0; c < 3; c++) out.color.push((EARTH[c] + (RUT[c] - EARTH[c]) * rut) * (1 - edge) + EDGE[c] * edge);
      out.color.push(isSide ? 0 : ends ? Math.min(1, (long - s) / FADES) : 1);
      if (k && i) {
        const at = k * (ACROSS + 1) + i;
        out.index.push(at - ACROSS - 2, at - ACROSS - 1, at - 1, at - 1, at - ACROSS - 1, at);
      }
    }
  }
  // Where the ground has a fold between two corners it would come up through the road, so both of them go up by as much.
  for (let t = 0; t < out.index.length; t += 3) {
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]].map((side) => side.map((c) => out.index[t + c]))) {
      const [x, y, z] = [0, 1, 2].map((c) => (position[3 * a + c] + position[3 * b + c]) / 2), more = heightAt(x, z) + OVER - y;
      up[a] = Math.max(up[a], more);
      up[b] = Math.max(up[b], more);
    }
  }
  for (const [i, more] of up.entries()) position[3 * i + 1] += Math.min(more, FOLD);
  return out;
}
