// The land over and round the Jewel Deeps: a hill of grass that a quarry has been cut into from the south, and the way that
// leads to it. The mine lies under the hill, north of the quarry; over it there is a shaft, on a level spot of the hilltop.
//
// Told in studs from the middle of the place, as the bricks are (the quarry's north side is at 0), and in metres up.
import { CatmullRomCurve3, MathUtils, Vector3 } from 'three';
import { mulberry32 } from '@/lib/rng';
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import type { Area } from '../brickwork/lay';

const { smoothstep } = MathUtils;
const STUD = 8 * UNIT, COURSE = 9.6 * UNIT;

/** the land's mesh: a square of so many studs to each side of the middle, and so many to a side of its cells */
export const LAND = { half: 544, cell: 8 } as const;
/** the floor of the quarry */
export const YARD: Area = { x: -48, z: 0, w: 96, d: 72 };
/** what of the land has the mine under it: it is a ground of its own, that lies over the mine's (ground.ts) */
export const OVER: Area = { x: -104, z: -240, w: 216, d: 240 };
/** the shaft that lets the daylight fall onto the lake, as wide as a cell of the mesh, and the course the hill ends at there */
export const SHAFT = { x: 8, z: -144, w: 8, d: 8, top: 30 } as const;
/** how high the floors are laid over the land, in plates */
export const LAID = 0.5;

/** three long waves across each other: -1 to 1 */
const rolling = (x: number, z: number): number => (
  0.45 * Math.sin(x * 0.0151 + 1.1 * Math.sin(z * 0.007)) + 0.35 * Math.sin(z * 0.017 + 2.1 + 0.9 * Math.sin(x * 0.0094)) + 0.2 * Math.sin((x - z) * 0.031 + 1)
);

/** how far a stud is into the hill from the quarry's floor, or from the open land to the south that it widens to */
export function intoTheHill(x: number, z: number): number {
  const side = YARD.w / 2 + Math.max(0, z - YARD.d) * 0.9;
  return Math.hypot(Math.max(0, Math.abs(x) - side), Math.max(0, -z));
}

/** how broad the hillside is, from its foot to its top: steep behind the brown rock of the quarry, gentle south of it */
const slope = (z: number): [from: number, to: number] => {
  const south = smoothstep(z, 30, 130);
  return [10 - 10 * south, 32 + 100 * south];
};

/** how high the hill is at a stud, once its side is behind one */
export const hilltop = (x: number, z: number): number => 12.6 + 2.2 * rolling(x, z) + 2.5 * smoothstep(-z, 60, 260);

export function landAt(x: number, z: number): number {
  // (it falls away again far off, to the plain that is all round, as low as the quarry's floor)
  const ends = 1 - smoothstep(Math.hypot(x, z + 20), LAND.half - 180, LAND.half - 28);
  const hill = hilltop(x, z) * smoothstep(intoTheHill(x, z), ...slope(z)) * ends;
  // round the shaft it is level, for a winding tower to stand on
  const near = 1 - smoothstep(Math.max(Math.abs(x - SHAFT.x - SHAFT.w / 2), Math.abs(z - SHAFT.z - SHAFT.d / 2)), 20, 60);
  return hill + (SHAFT.top * COURSE + LAID * 3.2 * UNIT - hill) * near;
}

/** the same, as the mesh has it: each of its cells is two even triangles, which meet from its south-west to its north-east */
export function onMesh(x: number, z: number): number {
  const { cell } = LAND, x0 = Math.floor(x / cell) * cell, z0 = Math.floor(z / cell) * cell, u = (x - x0) / cell, v = (z - z0) / cell;
  const southWest = landAt(x0, z0 + cell), northEast = landAt(x0 + cell, z0);
  if (u + v < 1) {
    const corner = landAt(x0, z0);
    return corner + u * (northEast - corner) + v * (southWest - corner);
  }
  const corner = landAt(x0 + cell, z0 + cell);
  return corner + (1 - u) * (southWest - corner) + (1 - v) * (northEast - corner);
}

/** the middle of the way in, so far to the south: from the quarry it goes round the foot of the hill */
export const wayInX = (z: number): number => -24 + 60 * Math.sin(Math.max(0, z - YARD.d) / 130);

/** The path from there over the shoulder of the hill to the shaft: so many studs from its beginning, and how long it is. */
const PATH = new CatmullRomCurve3([[8, 150], [-66, 134], [-118, 84], [-138, 10], [-112, -66], [-52, -112], [-6, -124]].map(([x, z]) => new Vector3(x, 0, z)));
export const PATH_LONG = PATH.getLength();
const _spot = new Vector3();
export function pathAt(along: number): [x: number, z: number] {
  const { x, z } = PATH.getPointAt(MathUtils.clamp(along / PATH_LONG, 0, 1), _spot);
  return [x, z];
}
const BESIDE = Array.from({ length: 60 }, (_, i) => pathAt(i / 59 * PATH_LONG));

/** a tree of the hills: where it stands (metres), which way it is turned, and how large (times its model at the size of a brick) */
interface Grown { x: number; y: number; z: number; yaw: number; scale: number }

/** The woods on the hill: none on the bare rock, on the way in, or round the shaft. */
export const WOODS = ((): { tall: Grown[]; low: Grown[] } => {
  const rnd = mulberry32(23), tall: Grown[] = [], low: Grown[] = [], reach = LAND.half - 40;
  while (tall.length + low.length < 260) {
    const x = (rnd() * 2 - 1) * reach, z = (rnd() * 2 - 1) * reach, y = landAt(x, z), into = intoTheHill(x, z);
    const atShaft = Math.hypot(x - SHAFT.x, z - SHAFT.z) < 52, atWay = z > 0 && Math.abs(x - wayInX(z)) < 26;
    const atPath = BESIDE.some(([a, b]) => Math.hypot(x - a, z - b) < 15);
    if (Math.hypot(x, z) > reach || atShaft || atWay || atPath || into < 36 || (into > 200 && rnd() < 0.5)) continue;
    (rnd() < 0.75 ? tall : low).push({ x: x * STUD, y: y - 0.1, z: z * STUD, yaw: rnd() * Math.PI * 2, scale: (0.85 + rnd() * 0.65) * WORLD_SCALE / UNIT });
  }
  return { tall, low };
})();
