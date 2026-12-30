// Where a traveller comes in at each of the realm's eight other worlds, and where everybody there lives: one table.
//
// A world's landscape is one of the original game's own maps, with its castle, its bridge or its siege engines standing in
// it. Each place here was picked on that map: on level ground one can walk to, next to what belongs to whoever is there.
// It is written in the landscape's own units, from its middle: x grows to the east, z to the south, and 13⅓ of them make a
// metre at the scale the worlds are drawn at. A change of that scale takes everybody along. (placeAt in data/worlds.ts
// gives a place as a point of the world.)
//
// The ground under each has been measured (places.measured.json), and data/places.test.ts holds them all to it: level, and
// within reach. Move one, and that has to be done again, on a machine that has the landscapes: the test says how.
//
// A leaf: the worlds, the cast and the guilds are built from it while they load.
import { EAST, NORTH, SOUTH, yawTo } from '../facing';

interface Spot { x: number; z: number }
/** a spot, and the way whoever is there looks (game/facing.ts) */
export interface Place extends Spot { yaw: number }

/** (x, z), looking along `look`, or at it where that is a spot */
const at = (x: number, z: number, look: number | Spot): Place => ({ x, z, yaw: typeof look === 'number' ? look : yawTo({ x, z }, look) });

/** Every world has an `arrival`, and a `plot`: 28 m square and level, for a claim that could not be reached where it was
 *  (game/claims.ts). At a settlement that is round whoever sells the deed, and he stands a whole number of 14 m steps from
 *  where he stood before the worlds were laid out as they are now: a settlement founded at his feet then, brought in by
 *  such steps, has its houses round him as they were. A `castle` is told from the foot of its drawbridge, and a bridge from that
 *  of the ramp on the near side, each the way it looks (data/castles.ts). */
export const WORLD_PLACES = {
  // The King's Approach. A paved road runs south to the castle's gate; the court receives on it, before the gate.
  'template-01': {
    arrival: at(1435, -60, SOUTH),
    king: at(1407, 390, NORTH),
    queen: at(1447, 397, NORTH),
    john: at(1600, 210, NORTH),
    castle: at(1406.1, 549.15, NORTH),
    plot: at(880, 674, NORTH),
  },
  // The Tourney Grounds. A field of sand; the tilt runs north and south on it, with a stand at its south end.
  'template-02': {
    arrival: at(358, 330, SOUTH),
    richard: at(358, 745, NORTH),
    redPennant: at(360, 505, NORTH),
    bluePennant: at(360, 695, NORTH),
    /** the middle of the rail along which one jousts, on free sand west of the stand and the quintain */
    lists: at(213, 600, NORTH),
    /** Richard's horse grazes up to 13 m from it */
    steed: at(640, 580, NORTH),
    hall: at(640, 830, NORTH),
    plot: at(760, 1309, NORTH),
  },
  // The River Landing. The road comes from the east and crosses the river by a bridge.
  'template-03': {
    arrival: at(1185, -482.3, { x: 725, z: -482.3 }),
    wyeth: at(850, -380, { x: 1000, z: -482.3 }),
    bridge: at(817.4, -482.3, EAST),
    hall: at(960, -230, NORTH),
    plot: at(1000, 300, NORTH),
  },
  // The Siege Camp. Its engines stand in a row north of it, aimed at a keep they never breached.
  'template-04': {
    arrival: at(200, 3560, NORTH),
    garrick: at(130.73, 3289.467, SOUTH),
    hall: at(-180, 3330, { x: 200, z: 3560 }),
    plot: at(130.73, 3289.467, NORTH),
  },
  // The Rival Castle. Cedric's camp lies before its gate.
  'template-05': {
    arrival: at(1180, 300, SOUTH),
    cedric: at(1055, 800, NORTH),
    castle: at(1050.54, 1055.82, NORTH),
    walls: at(398.03, 1342.52, NORTH),
    plot: at(100, 760, NORTH),
  },
  // The Sister Keep. Storm's Battle Dome stands between the castle's gate and a siege tower that was left there.
  'template-06': {
    arrival: at(150, 330, { x: 455, z: 740 }),
    dome: at(455, 740, NORTH),
    /** in the ring, across from its entrance, which she looks at */
    storm: at(455, 764.667, NORTH),
    castle: at(455.6, 998.22, NORTH),
    plot: at(23, 1337, NORTH),
  },
  // The Frozen Pass. A field of snow, with the towers of a small keep under the cliff at its south side.
  'template-07': {
    arrival: at(400, -300, SOUTH),
    torvald: at(413.333, -40, NORTH),
    hall: at(720, -60, { x: 400, z: -300 }),
    plot: at(413.333, -40, NORTH),
  },
  // The Old Ruins. A wide green field; a low hill rises east of it.
  'template-08': {
    arrival: at(960, 40, SOUTH),
    fenwick: at(933.333, 360, NORTH),
    hall: at(620, 330, { x: 960, z: 40 }),
    plot: at(933.333, 360, NORTH),
  },
} satisfies Record<string, { arrival: Place; plot: Place } & Record<string, Place>>;

export type PlacedWorld = keyof typeof WORLD_PLACES;
