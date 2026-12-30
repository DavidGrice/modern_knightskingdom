// Shapes that are told by their corners, for a test to ask: how large one is, what it covers, and where its edge runs.
import { farFromLine, isWithin } from '@/lib/land';
import type { Line, Point } from '@/lib/outlines';

/** how much a closed line goes round, more than nothing where it goes as a clock does */
export const area = (points: readonly Point[]): number => points.reduce((sum, [x, z], i) => {
  const [nx, nz] = points[(i + 1) % points.length];
  return sum + (x * nz - nx * z) / 2;
}, 0);

/** whether the `nonzero` rule fills a spot */
export const fills = (areas: readonly (readonly Point[])[], x: number, z: number): boolean => (
  areas.reduce((round, line) => round + (isWithin(line, x, z) ? Math.sign(area(line)) : 0), 0) !== 0
);

/** whether any of the lines goes through (x, z), or passes it as closely as `by` */
export const passes = (lines: readonly Line[], x: number, z: number, by = 0.01): boolean => lines.some(({ points, closed }) => points.some((point, i) => {
  const next = points[i + 1] ?? (closed ? points[0] : undefined);
  return !!next && farFromLine(point, next, x, z) < by;
}));
