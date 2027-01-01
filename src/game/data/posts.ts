// Where whoever is posted on a piece stands: up behind its battlements, before anything that is built on top of it, by the
// lowest gap of its parapet, which they see and shoot out of. Worked out from what is solid of the piece (shapes.ts), so
// that nobody stands in the stone, or over it. The same goes for a guard of the player's, an outlaws' crossbowman, and a
// raider who has come over the wall.
import { memoEach } from '@/lib/memo';
import { levelRound, roomFor, solidAt, topUnder } from '../solidGeometry';
import { spotOnPiece } from './buildables/footprints';
import { shapeOf } from './shapes';
import type { Side } from './stations';

/** Who stands where. In the middle of the gap: whoever comes over it. A little to the left of that, so that what he has in
 *  his right hand goes out through it: with a crossbow, up against the parapet; with a blade, a step back, where that and a
 *  shield are clear of the stone. */
export type Spot = 'gap' | 'bow' | 'blade';

/** the post up on a piece, `y` over its foot: its spots, from the middle of the foot as the piece stands at a turn of 0, when
 *  whoever is there looks to -z */
export type Post = { readonly y: number } & Readonly<Record<Spot, { readonly x: number; readonly z: number }>>;

/** how far from one another two stand who are posted on the same piece, and how far from the first of them at the most: along
 *  one floor (metres) */
const APART = 1, ALONG = 2.8;

/** how much room they take up (metres), and how high a step is nothing to them */
export const GUARD = { r: 0.3, tall: 1.8, step: 0.5 };
/** a post is no lower than this (metres), and is looked for in steps of so much */
const UP = 1, STEP = 0.1;
/** how far before them something still is their parapet, and how high the gaps of one are (metres): over what is higher
 *  than their chest nobody shoots */
const PARAPET = 1.3, LOW = 0.5, HIGH = 1.2;
/** the way of a crossbow that is levelled over the parapet, from the middle of whoever has it in his right hand (metres to
 *  his right) */
const CROSSBOW = [0.2, 0.4, 0.65];
/** how much nearer the parapet than anybody else a crossbowman stands, whose bow is to be out before it, and how far back
 *  from there somebody steps with a blade, if there is room (metres) */
const AGAINST_IT = 0.1, BACK = 0.8;

/** The posts of a piece of the catalogue, or of one `side` of it: on the highest floor there is behind a parapet, as far to the
 *  front as they can stand. The first is by its lowest gap, and the others for whoever else is posted there, each by the lowest
 *  that is left, beside the first and to be walked to from there. None if it has no such floor. */
export const postsOf = (type: string, side: Side = 0): readonly Post[] => posts(`${type}/${side}`);
const posts = memoEach((of: string): readonly Post[] => {
  const [type, side] = of.split('/');
  const { blocks, reach } = shapeOf(type), solids = [solidAt(shapeOf(type), { x: 0, z: 0 })];
  const steps = Math.ceil(reach / STEP), line = Array.from({ length: 2 * steps + 1 }, (_, i) => (i - steps) * STEP);
  const sideways = line.filter((x) => x * Number(side) >= 0);
  for (const y of [...new Set(blocks.map(([, , , , top]) => top))].filter((top) => top >= UP).sort((a, b) => b - a)) {
    const floor = blocks.filter(([, , , , top]) => top === y);
    const stands = (x: number, z: number) => floor.some(([x0, , z0, x1, , z1]) => x0 < x && x < x1 && z0 < z && z < z1)
      && levelRound(solids, x, z, y, GUARD.r) && roomFor(solids, [], x, z, { r: GUARD.r, low: y + GUARD.step, high: y + GUARD.tall });
    const parapet = (x: number, z: number) => {
      let top = -Infinity;
      for (let ahead = GUARD.r; ahead <= PARAPET; ahead += STEP) {
        // (a roof far over their heads is no part of it)
        const isOpen = roomFor(solids, [], x, z - ahead, { r: 0, low: y + HIGH, high: y + GUARD.tall });
        top = Math.max(top, isOpen ? topUnder(solids, x, z - ahead, 0, y + GUARD.tall) - y : Infinity);
      }
      return top;
    };
    const shootsOver = (x: number, z: number) => stands(x, z) && parapet(x, z) >= LOW && parapet(x, z) <= HIGH;
    for (const z of line) {
      const at = (bow: number, no = Infinity): Post => {
        let left = bow, right = bow, back = z;
        while (shootsOver(left - STEP, z) && parapet(left - STEP, z) <= parapet(bow, z)) left -= STEP;
        while (shootsOver(right + STEP, z) && parapet(right + STEP, z) <= parapet(bow, z)) right += STEP;
        while (back < Math.min(z + BACK, no) - 1e-6 && stands(bow, back + STEP)) back += STEP;
        return { y, gap: { x: (left + right) / 2, z }, bow: { x: bow, z: z - AGAINST_IT }, blade: { x: bow, z: back } };
      };
      // how high the stone before his crossbow is; where that is as low in two gaps, the one nearer the middle
      const gaps = sideways.filter((x) => shootsOver(x, z)).map((x) => ({ x, over: Math.max(parapet(x, z), ...CROSSBOW.map((right) => parapet(x + right, z))) }));
      const worth = ({ x, over }: typeof gaps[number]) => over * 100 + Math.abs(x);
      const posts: Post[] = [];
      for (;;) {
        let best: typeof gaps[number] | null = null;
        for (const gap of gaps) {
          const isFree = posts.every(({ bow }) => Math.abs(bow.x - gap.x) >= APART - 1e-6);
          if (isFree && (!posts.length || isBeside(posts[0], gap)) && (!best || worth(gap) <= worth(best) - 1e-6)) best = gap;
        }
        if (!best) break;
        posts.push(at(best.x, posts[0]?.blade.z));
      }
      if (posts.length) return posts;

      /** whether somebody can go straight there from where the first one stands with a blade, and shoot out there */
      function isBeside({ blade }: Post, { x, over }: typeof gaps[number]): boolean {
        const far = Math.abs(x - blade.x), to = at(x, blade.z).blade, steps = Math.ceil(far / STEP);
        return over <= HIGH && far <= ALONG && Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((t) => stands(blade.x + (to.x - blade.x) * t, blade.z + (to.z - blade.z) * t));
      }
    }
  }
  return [];
});
/** ...the first of them. Null if it has none. */
export const postOf = (type: string, side: Side = 0): Post | null => postsOf(type, side)[0] ?? null;

/** where somebody stands who is posted up on something in the world, and which way they look: out over its parapet */
export interface Posted { x: number; y: number; z: number; yaw: number }

/** A spot of the post on a piece that stands `at` a place, turned and scaled so: of the first on that `side` of it, or of the
 *  `nth` after that. Null if the piece has none. */
export function postOn(type: string, at: { x: number; y: number; z: number; turn: number; scale: number }, spot: Spot, side: Side = 0, nth = 0): Posted | null {
  const post = postsOf(type, side)[nth];
  return post ? { ...spotOnPiece(at, { ...post[spot], y: post.y }), yaw: at.turn } : null;
}
