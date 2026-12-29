// Where people live in a visited world: its valley, worked out from the landscape itself.
//
// Each of the original's eight places is a green bowl ringed by mountains, some 300 m across. From where a traveller
// arrives, everything they can walk to without climbing anything steep is the valley, as far as the mountains' foot; what
// is steep inside it (a cliff, a pillar of rock, the side of a raised plate) is no part of it. That is where land is
// claimed and built on, where settlers live and raiders come up. The player goes on from there over the mountains, as far
// as there is land (playerPhysics/collide.ts). Nothing about it is written down anywhere, so a new world has a valley as
// soon as it has a landscape and a place to arrive.
//
// It is worked out at points a metre apart, which is close enough for where somebody may be set down and for the line of
// the mountains. What is thinner than that (a post, a fence, a catapult's arm) and just where a wall's side is, it does not
// know: whoever walks there is stopped by those themselves (playerPhysics/collide.ts's outOfLand).
//
// A leaf: numbers in, numbers out.

/** metres between the points it is worked out at */
const CELL = 1;
/** the most the ground may rise over one metre and still be walked: a slope of 45 degrees, or a step one brick high
 *  (0.96 m here: the bridge at the River Landing begins with one) */
export const STEEPEST = 1;
/** what rises higher than this at once is a wall: one steps up a brick, and out of the river there (its bank is 1.02 m) */
export const STEP = 1.1;
/** metres above the ground one arrives on: where the foot of the mountains turns into their flank */
export const FOOT = 8;
/** how far in the border is, from 0 (nothing round it is) to 1: on the last points that are in the valley, not halfway to
 *  the next, for the foot of a cliff may lie anywhere between the two and whoever stood past it would stand on top */
const BORDER = 0.75;

interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }

export interface Valley {
  /** whether (x, z) is in it */
  holds(x: number, z: number): boolean;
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
  walk(1, REACHED, (at) => mark[at] === IN && farIn[at] >= BORDER);
  for (let at = 0; at < farIn.length; at++) if (farIn[at] >= BORDER && mark[at] !== REACHED) farIn[at] = 0;

  return {
    // read between the points, so that its border turns as the land does
    holds(x, z) {
      const u = (x - x0) / CELL, v = (z - z0) / CELL, col = Math.floor(u), row = Math.floor(v);
      if (!(col >= 0 && col < cols - 1 && row >= 0 && row < rows - 1)) return false;
      const at = row * cols + col, fu = u - col, fv = v - row;
      const north = farIn[at] * (1 - fu) + farIn[at + 1] * fu, south = farIn[at + cols] * (1 - fu) + farIn[at + cols + 1] * fu;
      return north * (1 - fv) + south * fv >= BORDER;
    },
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

/** how far in each point is, 0 to 1: what is marked IN, spread over its neighbours each way */
function howFarIn(mark: Uint8Array, cols: number, rows: number): Float32Array {
  const across = new Float32Array(cols * rows), farIn = new Float32Array(cols * rows);
  const isIn = (at: number): number => (mark[at] === IN ? 1 : 0);
  // (none is IN along the edges)
  for (let at = 1; at < across.length - 1; at++) across[at] = (isIn(at - 1) + 2 * isIn(at) + isIn(at + 1)) / 4;
  for (let at = cols; at < farIn.length - cols; at++) farIn[at] = (across[at - cols] + 2 * across[at] + across[at + cols]) / 4;
  return farIn;
}
