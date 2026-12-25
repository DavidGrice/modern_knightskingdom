// The siege engines of the catalogue as whoever works them sees them: which way each of them shoots, what it throws and
// from where, how far round that can be turned, and where its crew stands.
//
// Whatever can be measured is measured on the original's own models (lib/movingParts.ts: what on them moves, and about
// what). A piece is an engine if something flies off its model, and by nothing else: no list says which they are.
import { movingPartsOf, throwings, type MovingParts, type InFile, type Load, type Throwing } from '@/lib/movingParts';
import { wrapAngle } from '@/lib/math';
import { BUILDABLE_BY_ID, labAssetId } from './buildables';

/** A place on an engine, metres: ahead of what it is told from, to the left of that, and over the ground */
export interface Place { readonly ahead: number; readonly left: number; readonly up: number }

/** What throws one load. It looks a way of its own, and the places on it are told along that, from what it turns about. */
export interface Thrower {
  /** its parts on the model */
  readonly parts: Throwing;
  /** what it turns about, told from the middle of the engine: the axis of its turntable or its own, or that very middle */
  readonly pivot: Place;
  /** the way it looks at rest, to the left of the engine's front (radians) */
  readonly rest: number;
  /** how far round it can be turned by itself, from the farthest to the right of that front to the farthest to its left */
  readonly turns?: readonly [right: number, left: number];
  /** where its load lies */
  readonly load: Place;
  /** what throws that, if it does not fly off by itself: how far from its axle the load lies, and which way from there
   *  (radians: 0 ahead of it, a quarter turn above it, and half a turn behind) */
  readonly arm?: { readonly axle: Place; readonly length: number; readonly angle: number };
}

/** Where whoever works an engine is: what is under his feet, or the seat */
export interface Crew {
  readonly at: Place;
  readonly seated: boolean;
  /** whether he goes round with the first of its throwers (`at` is told as the places on that are), and not only with the
   *  engine itself */
  readonly onTurret: boolean;
}

export interface Engine {
  /** how far its front is turned from the +z of its model, as that turns (rotation.y: towards +x) */
  readonly front: number;
  /** metres to a unit of its model */
  readonly unit: number;
  /** whether it is brought round to its target as a whole */
  readonly rolls: boolean;
  /** all that throws on it, in the order they take turns */
  readonly throwers: readonly Thrower[];
  /** nobody mans one that has none: it is fired from beside it */
  readonly crew?: Crew;
}

/** How a load flies: at what speed over the ground (m/s), and how fast it goes up at the least. A stone goes in a high
 *  arc, and a bolt nearly straight. */
export const FLIGHTS: Readonly<Record<Load, { readonly speed: number; readonly lift: number }>> = {
  stone: { speed: 17, lift: 4.5 },
  barrel: { speed: 17, lift: 4.5 },
  bolt: { speed: 30, lift: 0 },
  missile: { speed: 30, lift: 0 },
};

/** The one engine that has its front told: its crossbows look out to either side, and between them sits its crew, whose
 *  face is where its shields are. They are turned to the front to shoot, and its crew has to come round with them. */
const LOOKS_AHEAD_OF_ITS_CREW: Readonly<Record<string, number>> = { oc4806b2: Math.PI };

/** A pair of bows stand at either side of what they are on, and each turns about its own axis: on its own side all the way
 *  from the front to the back, and this far (radians) across to the other's at both ends */
const ACROSS = 0.35;

/** Where the crew is, in units of the model as it stands in the game: x, the height, and z. Chosen by eye (each has been
 *  looked through), for one thing: that he sees where it shoots. So he stands beside an engine that is taller than he is, on
 *  the ground, a little behind its middle and clear of its arm; on a castle piece where there is a floor from which one
 *  looks out over its wall; and he sits where the original has a seat. */
const CREWS: Readonly<Record<string, { readonly at: readonly [number, number, number]; readonly seated?: true; readonly onTurret?: true }>> = {
  c3_cannon: { at: [-44, 0, -30] },
  oc4801: { at: [-46, 0, -20], onTurret: true }, // (he walks round it with its bows: from the turntable its mask hides everything)
  oc4806b2: { at: [0, 16, 2], seated: true },
  oc4806b3: { at: [52, 0, 15] },
  oc6032: { at: [41, 0, 20] },
  oc6032b1: { at: [0, 32, -1], seated: true },
  oc6032b2: { at: [46, 0, 18] },
  'oc6096-3': { at: [-30, 0, 38] },
  'oc6096-4': { at: [-40, 0, -20] },
  oc6096b3: { at: [0, 131.2, -20] }, // the middle one of its planks
  'oc6098-3': { at: [24, 80, 12.2], onTurret: true }, // beside the house on its turret
  'oc6098-5': { at: [0, 9.6, -5] },
  oc6098b1: { at: [-2, 73.6, 32] }, // on top of its wall: on the deck round the turret the bucket would strike him
  oc6098b2: { at: [0, 134.4, -22] }, // on its wall walk
};

/** a place on a model that stands in the game: x, the height, and z, metres from the middle of its foot */
interface Stood { x: number; y: number; z: number }

/** `place` as it is told from `from` by something that looks along `way` (radians from +z towards +x) */
const seen = (place: Stood, from: Stood, way: number): Place => {
  const x = place.x - from.x, z = place.z - from.z;
  return { ahead: x * Math.sin(way) + z * Math.cos(way), left: x * Math.cos(way) - z * Math.sin(way), up: place.y };
};
const MIDDLE: Stood = { x: 0, y: 0, z: 0 };

/** The way something throws or points on the standing model, (x, z). An arm goes up and over about its axle; what has none
 *  flies off nose first. (The heights of a file grow downwards: standing upright, it is turned half round about x.) */
function wayOf({ arm, load }: Throwing): readonly [x: number, z: number] {
  if (arm) return [arm.axle![2], arm.axle![0]];
  return [load.nose![0], -load.nose![2]];
}

function make(asset: string, moving: MovingParts, unit: number): Engine {
  const { foot } = moving, throwing = throwings(moving);
  const stood = ([x, y, z]: InFile): Stood => ({ x: (x - foot[0]) * unit, y: (foot[1] - y) * unit, z: (z - foot[2]) * -unit });
  const ways = throwing.map(wayOf);
  const front = LOOKS_AHEAD_OF_ITS_CREW[asset] ?? Math.atan2(...([0, 1].map((i) => ways.reduce((sum, way) => sum + way[i], 0)) as [number, number]));
  const throwers = throwing.map((parts, i): Thrower => {
    const { turns, arm, load } = parts, way = Math.atan2(...ways[i]), axis = turns ? stood(turns.about) : MIDDLE;
    const pivot = { ...seen(axis, MIDDLE, front), up: 0 }, lies = seen(stood(load.about), axis, way);
    const axle = arm && seen(stood(arm.about), axis, way);
    return {
      parts, pivot, rest: wrapAngle(way - front), load: lies,
      ...(turns && { turns: turns.is === 'turret' ? [-Infinity, Infinity] : pivot.left > 0 ? [-ACROSS, Math.PI + ACROSS] : [-Math.PI - ACROSS, ACROSS] }),
      ...(axle && {
        arm: {
          axle, length: Math.hypot(lies.ahead - axle.ahead, lies.up - axle.up),
          angle: (Math.atan2(lies.up - axle.up, lies.ahead - axle.ahead) + 2 * Math.PI) % (2 * Math.PI),
        },
      }),
    };
  });
  const rolls = asset in LOOKS_AHEAD_OF_ITS_CREW || throwers.every(({ turns }) => !turns), stands = CREWS[asset];
  if (!stands) return { front, unit, rolls, throwers };
  const { at: [x, y, z], seated = false, onTurret = false } = stands, there = { x: x * unit, y: y * unit, z: z * unit };
  const at = onTurret ? seen(there, stood(throwing[0].turns!.about), front + throwers[0].rest) : seen(there, MIDDLE, front);
  return { front, unit, rolls, throwers, crew: { at, seated, onTurret } };
}

const made = new Map<string, Engine | null>();

/** how a piece of `type` works as a siege engine; null if it is none */
export function engineOf(type: string): Engine | null {
  let engine = made.get(type);
  if (engine === undefined) {
    const asset = labAssetId(type), moving = movingPartsOf(asset);
    made.set(type, engine = moving && throwings(moving).length ? make(asset, moving, BUILDABLE_BY_ID[type].made!.unit) : null);
  }
  return engine;
}
