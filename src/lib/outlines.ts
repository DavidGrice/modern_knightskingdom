// The lines along which a field of numbers has one value, as a map has them: round an area, or along a hillside at one height
// (what is called marching squares).

export type Point = readonly [x: number, y: number];

/** Numbers read off at points that lie `step` apart, row by row. The first is at (x0, y0), and NaN is where there is none. */
export interface Field {
  readonly x0: number;
  readonly y0: number;
  readonly step: number;
  readonly cols: number;
  readonly rows: number;
  readonly at: ArrayLike<number>;
}

/** A line with what is higher at its right hand, y growing downward: round something high it goes as a clock does, and round a
 *  hollow in that the other way about. `closed`: it ends where it began, which is not said twice. */
export interface Line {
  readonly points: Point[];
  readonly closed: boolean;
}

/** The lines on which `field` is `level`. One that is not closed ends at the field's edge, or where the field has a hole. */
export function linesAt({ x0, y0, step, cols, rows, at }: Field, level: number): Line[] {
  // A line goes from one of the short ways between two neighbouring points to the next. Those have a number each: twice the
  // point's own for the way to the east of it, and one more than that for the way to the south.
  const next = new Int32Array(2 * cols * rows).fill(-1), comesFrom = new Uint8Array(2 * cols * rows);
  const lead = (from: number, to: number) => { next[from] = to; comesFrom[to] = 1; };
  const ways: number[] = [];
  for (let j = 0; j + 1 < rows; j++) {
    for (let i = 0; i + 1 < cols; i++) {
      const n = j * cols + i, sum = at[n] + at[n + 1] + at[n + cols] + at[n + cols + 1];
      if (Number.isNaN(sum)) continue;
      const nw = at[n] > level, ne = at[n + 1] > level, sw = at[n + cols] > level, se = at[n + cols + 1] > level;
      if (nw === ne && ne === se && se === sw) continue;
      const north = 2 * n, west = north + 1, south = north + 2 * cols, east = west + 2;
      ways.push(north, west, south, east);
      if (nw === se && ne === sw) { // two corners across from each other: are they joined in the middle?
        const joined = sum / 4 > level;
        if (nw) {
          lead(north, joined ? east : west);
          lead(south, joined ? west : east);
        } else {
          lead(west, joined ? north : south);
          lead(east, joined ? south : north);
        }
        continue;
      }
      const from = nw && !ne ? north : sw && !nw ? west : se && !sw ? south : east;
      const to = ne && !nw ? north : nw && !sw ? west : sw && !se ? south : east;
      lead(from, to);
    }
  }
  const pointOn = (way: number): Point => {
    const n = way >> 1, down = way & 1, share = (level - at[n]) / (at[down ? n + cols : n + 1] - at[n]);
    return [x0 + ((n % cols) + (down ? 0 : share)) * step, y0 + (Math.floor(n / cols) + (down ? share : 0)) * step];
  };
  const lines: Line[] = [];
  const follow = (start: number) => {
    const points = [pointOn(start)];
    let way = next[start];
    next[start] = -1;
    while (way !== start && way >= 0) {
      points.push(pointOn(way));
      const on = next[way];
      next[way] = -1;
      way = on;
    }
    lines.push({ points, closed: way === start });
  };
  for (const way of ways) if (next[way] >= 0 && !comesFrom[way]) follow(way); // first those that begin somewhere
  for (const way of ways) if (next[way] >= 0) follow(way);
  return lines;
}
