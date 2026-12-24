// Where one can walk in a visited world: its valley, worked out from the landscape itself.
//
// Each of the original's eight places is a green bowl ringed by mountains, some 300 m across. From where a traveller
// arrives, everything he can walk to without climbing anything steep is the valley, as far as the mountains' foot; what is
// steep inside it (a cliff, a pillar of rock, the side of a raised plate) is no part of it. Nothing about it is written down
// anywhere, so a new world has a valley as soon as it has a landscape and a place to arrive.
//
// It is worked out at points a metre apart, which is close enough for where somebody may be set down and for the line of
// the mountains. What is thinner than that (a post, a fence, a catapult's arm) and just where a wall's side is, it does not
// know: whoever walks there is stopped by those themselves (playerPhysics/collide.ts's outOfLand).
//
// (Before this, a table held each world's walkable ground as rectangles. They were the boxes round whole pieces of the
// landscape, mountains and all, and they were measured from the map's corner but laid out as if from its middle: at the
// Siege Camp, the Rival Castle and the Frozen Pass the player walked the empty plain outside the mountains.)
//
// A leaf: numbers in, numbers out.

/** metres between the points it is worked out at */
const CELL = 1;
/** the most the ground may rise over one metre and still be walked: a slope of 45 degrees, or a step one brick high
 *  (0.96 m here: the bridge at the River Landing begins with one) */
export const STEEPEST = 1;
/** what rises higher than this at once is a wall: one steps up a brick, and out of the river there (its bank is 1.02 m) */
export const STEP = 1.1;
/** metres above the ground he arrives on: where the foot of the mountains turns into their flank */
export const FOOT = 8;
/** how far in the border is, from 0 (nothing round it is) to 1: on the last points that are in the valley, not halfway to
 *  the next, for the foot of a cliff may lie anywhere between the two and whoever stood past it would stand on top */
const BORDER = 0.75;
/** a step past the border is put back this far in */
const INSIDE = BORDER + 1e-3;

export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }

export interface Valley {
  readonly bounds: Bounds;
  /** how high its lowest ground is */
  readonly lowest: number;
  /** whether (x, z) is in it */
  holds(x: number, z: number): boolean;
  /** (x, z) itself where that is in it, else the nearest place that is, as good as: a step along the border slides along
   *  it, for it is put back straight across */
  keepIn(x: number, z: number): { x: number; z: number };
}

/** The valley round `from`, on the ground `heightAt` gives (null where there is none) as far as `reach`; null where there
 *  is no ground at `from`. */
export function valleyFrom(heightAt: (x: number, z: number) => number | null, reach: Bounds, from: { x: number; z: number }): Valley | null {
  if (!(from.x >= reach.minX && from.x <= reach.maxX && from.z >= reach.minZ && from.z <= reach.maxZ)) return null;
  const x0 = Math.floor(reach.minX) - 1, z0 = Math.floor(reach.minZ) - 1;
  const cols = Math.ceil((reach.maxX - x0) / CELL) + 2, rows = Math.ceil((reach.maxZ - z0) / CELL) + 2;

  // each point's height, asked for once: NaN where there is none, and all round the edge, so that nobody gets there
  const heights = new Float32Array(cols * rows).fill(UNASKED);
  for (let col = 0; col < cols; col++) heights[col] = heights[(rows - 1) * cols + col] = NaN;
  for (let row = 0; row < rows; row++) heights[row * cols] = heights[(row + 1) * cols - 1] = NaN;
  const ground = (col: number, row: number): number | null => heightAt(x0 + col * CELL, z0 + row * CELL);
  const height = (at: number): number => {
    const known = heights[at];
    return known !== UNASKED ? known : heights[at] = ground(at % cols, Math.floor(at / cols)) ?? NaN;
  };
  const start = Math.round((from.z - z0) / CELL) * cols + Math.round((from.x - x0) / CELL);
  const floor = height(start);
  if (Number.isNaN(floor)) return null;

  /** Whether the way from one point to the next is too steep. Not only what it rises itself counts, but what the ground
   *  does across it, or a mountainside could be climbed slantwise: the lesser of the slopes to either side, and none where
   *  they go different ways, so that level ground beside a cliff is level. */
  const steep = (at: number, next: number): boolean => {
    const y = height(next), rise = y - height(at), side = Math.abs(next - at) === 1 ? cols : 1;
    const before = y - height(next - side), after = height(next + side) - y;
    const across = before * after > 0 ? Math.min(Math.abs(before), Math.abs(after)) : 0;
    return !(rise * rise + across * across <= (STEEPEST * CELL) ** 2); // (nor is there a way where there is no ground)
  };
  /** Whether a wall stands between one point and the next, which it can without standing under either: a castle's are
   *  0.8 m thick. */
  const walled = (at: number, next: number): boolean => {
    const across = Math.abs(next - at) === 1, half = next > at ? 0.5 : -0.5;
    const y = ground(at % cols + (across ? half : 0), Math.floor(at / cols) + (across ? 0 : half));
    return y !== null && y - Math.min(height(at), height(next)) > STEP;
  };
  const mark = new Uint8Array(cols * rows);
  const queue = new Int32Array(cols * rows);
  const ways = [-1, 1, -cols, cols];
  /** walk on from the first `count` points of the queue to all that `may` be walked on, with nothing too steep and no wall
   *  on the way there, marking them `as`; how many there are then */
  const walk = (count: number, as: number, may: (at: number) => boolean): number => {
    for (let head = 0; head < count; head++) {
      const at = queue[head];
      for (const way of ways) {
        const next = at + way;
        if (mark[next] === as || !may(next) || steep(at, next) || walled(at, next)) continue;
        mark[next] = as;
        queue[count++] = next;
      }
    }
    return count;
  };

  mark[start] = IN;
  queue[0] = start;
  const count = walk(1, IN, (at) => height(at) <= floor + FOOT);

  // its hills: whatever it goes all the way round is climbed to the top, wherever that is not too steep
  const box = boxRound(queue, count, cols);
  markOutside(mark, cols, box);
  walk(count, IN, (at) => mark[at] !== OUT && inside(at, cols, box));

  // Its border runs a little inside of all that, and closes a neck no more than a point wide: what lies past one is not
  // walked to after all. So it is gone over once more, within the border, and what is not come to is taken out.
  const farIn = howFarIn(mark, cols, rows);
  mark[start] = REACHED;
  queue[0] = start;
  const reached = walk(1, REACHED, (at) => mark[at] === IN && farIn[at] >= BORDER);
  for (let at = 0; at < farIn.length; at++) if (farIn[at] >= BORDER && mark[at] !== REACHED) farIn[at] = 0;

  let lowest = floor;
  for (let i = 0; i < reached; i++) lowest = Math.min(lowest, height(queue[i]));
  const { left: west, right: east, top: north, bottom: south } = boxRound(queue, reached, cols);
  return {
    lowest, bounds: { minX: x0 + west * CELL, maxX: x0 + east * CELL, minZ: z0 + north * CELL, maxZ: z0 + south * CELL },
    ...borderOf(farIn, cols, rows, x0, z0),
  };
}

const UNASKED = -Infinity;
const IN = 1, OUT = 2, REACHED = 3;

interface Box { left: number; right: number; top: number; bottom: number }

/** the box round the first `count` points of `queue` */
function boxRound(queue: Int32Array, count: number, cols: number): Box {
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (let i = 0; i < count; i++) {
    const col = queue[i] % cols, row = Math.floor(queue[i] / cols);
    box.left = Math.min(box.left, col); box.right = Math.max(box.right, col);
    box.top = Math.min(box.top, row); box.bottom = Math.max(box.bottom, row);
  }
  return box;
}

const inside = (at: number, cols: number, { left, right, top, bottom }: Box): boolean => {
  const col = at % cols, row = Math.floor(at / cols);
  return col >= left && col <= right && row >= top && row <= bottom;
};

/** mark OUT whatever is not IN and can be reached from the edge of `box`: the rest of what is not IN lies in holes */
function markOutside(mark: Uint8Array, cols: number, { left, right, top, bottom }: Box): void {
  const stack: number[] = [];
  const visit = (at: number) => {
    if (mark[at] !== 0) return;
    mark[at] = OUT;
    stack.push(at);
  };
  for (let col = left; col <= right; col++) { visit(top * cols + col); visit(bottom * cols + col); }
  for (let row = top; row <= bottom; row++) { visit(row * cols + left); visit(row * cols + right); }
  while (stack.length) {
    const at = stack.pop()!, col = at % cols, row = Math.floor(at / cols);
    if (col > left) visit(at - 1);
    if (col < right) visit(at + 1);
    if (row > top) visit(at - cols);
    if (row < bottom) visit(at + cols);
  }
}

/** How far in each point is, 0 to 1: what is marked IN, spread over its neighbours each way. The points themselves have a
 *  border of steps, and whoever walks along it would catch on every one. */
function howFarIn(mark: Uint8Array, cols: number, rows: number): Float32Array {
  const across = new Float32Array(cols * rows), farIn = new Float32Array(cols * rows);
  const isIn = (at: number): number => (mark[at] === IN ? 1 : 0);
  // (none is IN along the edges)
  for (let at = 1; at < across.length - 1; at++) across[at] = (isIn(at - 1) + 2 * isIn(at) + isIn(at + 1)) / 4;
  for (let at = cols; at < farIn.length - cols; at++) farIn[at] = (across[at - cols] + 2 * across[at] + across[at + cols]) / 4;
  return farIn;
}

/** the border itself: read between the points, a line that turns as the land does */
function borderOf(farIn: Float32Array, cols: number, rows: number, x0: number, z0: number): Pick<Valley, 'holds' | 'keepIn'> {
  // how far in (x, z) is, and which way is further in (both left in `here`)
  const here = { far: 0, dx: 0, dz: 0 };
  const look = (x: number, z: number): typeof here => {
    const u = (x - x0) / CELL, v = (z - z0) / CELL, col = Math.floor(u), row = Math.floor(v);
    here.far = here.dx = here.dz = 0;
    if (!(col >= 0 && col < cols - 1 && row >= 0 && row < rows - 1)) return here;
    const at = row * cols + col, fu = u - col, fv = v - row;
    const a = farIn[at], b = farIn[at + 1], c = farIn[at + cols], d = farIn[at + cols + 1];
    here.far = (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv;
    here.dx = (b - a) * (1 - fv) + (d - c) * fv;
    here.dz = (c - a) * (1 - fu) + (d - b) * fu;
    return here;
  };

  const holds = (x: number, z: number): boolean => look(x, z).far >= BORDER;

  /** the nearest point well inside: looked for in squares round (x, z), each a point wider than the one before */
  const nearest = (x: number, z: number): { x: number; z: number } => {
    const col = Math.round((x - x0) / CELL), row = Math.round((z - z0) / CELL);
    const best = { x, z };
    let bestD2 = Infinity;
    const consider = (c: number, r: number) => {
      if (c < 0 || c >= cols || r < 0 || r >= rows || farIn[r * cols + c] < INSIDE) return;
      const px = x0 + c * CELL, pz = z0 + r * CELL, d2 = (px - x) ** 2 + (pz - z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best.x = px; best.z = pz; }
    };
    const from = Math.max(-col, col - cols, -row, row - rows, 0); // there is none nearer than that
    const to = Math.max(Math.abs(col), Math.abs(col - cols), Math.abs(row), Math.abs(row - rows));
    for (let away = from; away <= to && ((away - 1) * CELL) ** 2 <= bestD2; away++) {
      for (let i = -away; i <= away; i++) {
        consider(col + i, row - away); consider(col + i, row + away);
        consider(col - away, row + i); consider(col + away, row + i);
      }
    }
    return best;
  };

  return {
    holds,
    keepIn(x, z) {
      if (holds(x, z)) return { x, z };
      let nx = x, nz = z;
      // straight across the border, a step at a time: it bends
      for (let step = 0; step < 6; step++) {
        const { far, dx, dz } = look(nx, nz), rise2 = dx * dx + dz * dz;
        if (far >= INSIDE) return { x: nx, z: nz };
        if (rise2 < 1e-4) break; // so far out that no way leads in
        const by = (INSIDE + 1e-3 - far) / rise2, most = 1 / Math.sqrt(rise2);
        nx += dx * Math.min(by, most) * CELL;
        nz += dz * Math.min(by, most) * CELL;
      }
      return holds(nx, nz) ? { x: nx, z: nz } : nearest(x, z);
    },
  };
}
