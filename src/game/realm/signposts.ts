// The signposts of the realm: one by the road before the edge of every place, on the right of whoever goes there, and one within, where
// whoever travels there arrives. (The first of them stands at home: data/world.ts's SIGNPOST.) At each one has the travel map, and the
// merchant's cart comes by. A leaf.
import { SIGNPOST } from '../data/world';
import { TEMPLATE_ARRIVAL_SPAWN } from '../data/worlds';
import { GATES, ROADS } from './lines.data';
import { LOTS } from './plan';

/** how far before the edge it stands, and how far from the middle of the road (metres) */
const BEFORE = 14, BESIDE = 4.6;

export interface Post { /** the place it stands before */ place: string; x: number; z: number; /** turned to whoever goes there */ yaw: number }
export const SIGNPOSTS: readonly Post[] = Object.keys(LOTS).flatMap((place) => {
  if (!GATES[place]) return []; // (no road goes to the Ember Isle)
  const [gx, gz] = GATES[place];
  const road = ROADS.map((line) => (line[0][0] === gx && line[0][1] === gz ? line : [...line].reverse())).find(([[x, z]]) => x === gx && z === gz);
  if (!road) return [];
  const [bx, bz] = road[1], long = Math.hypot(gx - bx, gz - bz), along = { x: (gx - bx) / long, z: (gz - bz) / long };
  return { place, x: gx - along.x * BEFORE - along.z * BESIDE, z: gz - along.z * BEFORE + along.x * BESIDE, yaw: Math.atan2(-along.x, -along.z) };
});

/** ...and that within a place, a few steps to the left of where one arrives */
const ASIDE = 3.4;
export const postIn = (place: string): Post | null => {
  const at = place in LOTS ? TEMPLATE_ARRIVAL_SPAWN[place] : undefined;
  return at ? { place, x: at.x - Math.cos(at.yaw) * ASIDE, z: at.z + Math.sin(at.yaw) * ASIDE, yaw: at.yaw } : null;
};

/** how near one has to be to one to have what there is to be had there (metres) */
const BY = 6;
/** whether (x, z) is by a signpost, for whoever is in `place` */
export function byASignpost(place: string | null, x: number, z: number): boolean {
  const posts = place === null ? [SIGNPOST, ...SIGNPOSTS] : [postIn(place)];
  return posts.some((post) => !!post && Math.hypot(post.x - x, post.z - z) < BY);
}
