// The signposts of the realm: one by the road before the edge of every place, on the right of whoever goes there. (The first of them
// stands at home: data/world.ts's SIGNPOST.) A leaf.
import { GATES, ROADS } from './lines.data';
import { LOTS } from './plan';

/** how far before the edge it stands, and how far from the middle of the road (metres) */
const BEFORE = 14, BESIDE = 4.6;

export interface Post { /** the place it stands before */ place: string; x: number; z: number; /** turned to whoever goes there */ yaw: number }
export const SIGNPOSTS: readonly Post[] = Object.keys(LOTS).flatMap((place) => {
  const [gx, gz] = GATES[place];
  const road = ROADS.map((line) => (line[0][0] === gx && line[0][1] === gz ? line : [...line].reverse())).find(([[x, z]]) => x === gx && z === gz);
  if (!road) return [];
  const [bx, bz] = road[1], long = Math.hypot(gx - bx, gz - bz), along = { x: (gx - bx) / long, z: (gz - bz) / long };
  return { place, x: gx - along.x * BEFORE - along.z * BESIDE, z: gz - along.z * BEFORE + along.x * BESIDE, yaw: Math.atan2(-along.x, -along.z) };
});
