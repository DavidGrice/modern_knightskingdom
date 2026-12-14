// G-14a · Richard's Jail: the tenth set of the workshop (lib/setBuild.ts's SET_PLANS), and the one Richard's Challenge V
// has the player build at Challenge Ground V (data/campaign.ts) — the workshop's starter set (OD-10).
//
// It is the original's own jail. Challenge Ground V's bake holds it twice, side by side by the arrival: finished, and as
// the original's challenge began it — a dark foot and the walls at either side, the back and the front open. The
// finished one's 24 parts are objects of the original's "challenge 5" model (c5_ground here), and the challenge's four
// loose bricks (c5_2x4, c5_window, c5_door, c5_roof) are, vertex for vertex, the ones of them the player lays: the three
// yellow 2x4s at the back, the barred window on them, the door and its frame in the front, the two roof plates. So every
// piece is at its one scale and at its place in that jail, unlike the nine generated sets', whose modules are each drawn
// 2 m tall and stand beside one another.
//
// Measures are in studs: 8 units of the OBJ, a brick 1.2 high. A module's `at` is where its own origin goes in the jail,
// whose own is the middle of its footprint at the ground, y up, the front (its door) toward +z.
import type { ModulePlan, SetPlan } from '@/lib/setBuild';

/** the set's id, in SET_PLANS and builtSets */
export const JAIL_SET = 'richards-jail';

/** G-14b · what the player paints on it in Richard's Challenge VI, in the order he says them: the barred door, the barred
 *  window, his battlements — each a palette index (data/minifigs.ts, data/dyes.ts), or null while it is in the colour the
 *  original has it. One paint for every Richard's Jail of the player's, saved (SaveGame.jailPaint). */
export type JailPart = 'door' | 'window' | 'battlements';
export const JAIL_PARTS: readonly JailPart[] = ['door', 'window', 'battlements'];
export type JailPaint = Record<JailPart, number | null>;
export const JAIL_UNPAINTED: JailPaint = { door: null, window: null, battlements: null };

/** metres a stud: the castle family's scale (catalog.ts's k = 0.05 a unit), the Jail Cell's beside it */
const STUD = 0.4;

/** one part of a module: its object's name, its size and its near-left-bottom corner from the module's origin — x right,
 *  y up, and -z away from the front, as the OBJ's lie once turned upright */
function part(name: string, [w, h, d]: [number, number, number], [x, y, z]: [number, number, number] = [0, 0, 0]): ModulePlan['steps'][number] {
  return {
    name, baseY: y * STUD, topY: (y + h) * STUD, cx: (x + w / 2) * STUD, cz: (z - d / 2) * STUD, vol: w * h * d * STUD ** 3,
  };
}
const brick = (at: [number, number, number]): ModulePlan => ({
  asset: 'c5_2x4', stud: STUD, at, steps: [part('004_L_300100_PART_1_2461', [4, 1.2, 2])],
});
const plate = (at: [number, number, number]): ModulePlan => ({
  asset: 'c5_roof', stud: STUD, at, steps: [part('004_L_235600_PART_1_2477', [4, 1.2, 6])],
});
/** parts of the original's finished jail, in place: c5_ground's origin is the ground's, so it goes where it puts them */
const standing = (names: string[]): ModulePlan => ({
  asset: 'c5_ground', stud: STUD, at: [-270.519 / 8, 0, 398.649 / 8], steps: names.map((n) => part(n, [0, 0, 0])),
});

export const JAIL_PLAN: SetPlan = {
  name: "Richard's Jail",
  faction: 'lion',
  ground: 'challenge-5',
  modules: [
    brick([-2, 2.4, -1]),
    brick([-2, 3.6, -1]),
    brick([-2, 4.8, -1]),
    { asset: 'c5_window', stud: STUD, at: [-2, 6, -2], steps: [part('004_L_3005500_PART_1_2482', [4, 2.4, 1])] },
    {
      asset: 'c5_door', stud: STUD, at: [-3, 0, 3.4],
      steps: [part('011_L_407100', [6, 8.4, 2], [0, 0, -0.4]), part('005_L_461100', [5.2, 7.6, 0.8], [0.4, 0.4, 0])],
    },
    plate([0, 8.4, 3]),
    plate([-4, 8.4, 3]),
  ],
  // what Richard has standing as the player comes: the base's three courses, the walls at either side and their returns
  before: standing([
    '418_shape143', '427_shape143', '430_shape143', '421_shape144', '424_shape145', '433_shape145',
    '394_shape137', '410_shape137', '397_shape138', '407_shape138',
  ]),
  // and what he finishes it with: his battlements, the four corners and the two between
  after: standing(['390_shape131', '381_shape135', '372_shape131', '378_shape131', '384_shape135', '369_shape131']),
};

/** G-14b · which of the jail's parts (by name, as its modules have them) each paint goes on */
export const JAIL_PAINTED: Readonly<Record<JailPart, readonly string[]>> = {
  door: ['005_L_461100'],
  window: ['004_L_3005500_PART_1_2482'],
  battlements: JAIL_PLAN.after!.steps.map((s) => s.name),
};
