// The straight way from one spot to another, against a box: what a shot or a look meets of a wall, and of a figure's arm.
//
// A leaf: numbers in, numbers out. Thousands of boxes are asked about in a frame, so nothing is made here along the way.

/** How far along the way that starts at (x, y, z) and is (dx, dy, dz) long, 0 to 1, it enters the box from (x0, y0, z0)
 *  to (x1, y1, z1); 0 when it starts inside; null when it passes the box by, or ends before it. */
export function entersBox(
  x: number, y: number, z: number, dx: number, dy: number, dz: number,
  x0: number, x1: number, y0: number, y1: number, z0: number, z1: number,
): number | null {
  let from = 0, to = 1;
  if (dx === 0) { if (x < x0 || x > x1) return null; } else {
    const a = (x0 - x) / dx, b = (x1 - x) / dx;
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
    if (from > to) return null;
  }
  if (dz === 0) { if (z < z0 || z > z1) return null; } else {
    const a = (z0 - z) / dz, b = (z1 - z) / dz;
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
    if (from > to) return null;
  }
  if (dy === 0) { if (y < y0 || y > y1) return null; } else {
    const a = (y0 - y) / dy, b = (y1 - y) / dy;
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
    if (from > to) return null;
  }
  return from;
}
