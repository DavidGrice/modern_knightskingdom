// What Cedric goes to war with, standing ready round his camp before the gate of his castle: the original's own set of it, the Bull's
// Attack, beside the siege tower that is in the camp itself (dressing.ts). They look the way he looks, at whoever comes up the road.
// Nobody mans them here, and nobody can take them along.
import { NORTH } from '../facing';
import type { SetDown, ThingName } from './dressing';
import { turnToLook } from './fronts';

/** things that stand together, each group on the ground where it is: so far to the east and to the south of the Bull, as the original's map
 *  of that world lies (world.ts, inCedricsCamp). He looks north, and his castle is behind him. */
export interface Stand { x: number; z: number; of: SetDown[] }

/** an engine that looks north, with what else is by it */
const engine = (what: ThingName, type: string, x: number, z: number, ...by: SetDown[]): Stand => ({ x, z, of: [{ what, x: 0, z: 0, yaw: turnToLook(type, NORTH) }, ...by] });
/** the bull on its flag, whose pole is what stands on the ground at (x, z) */
const POLE = 1.32;
const bull = (x: number, z: number, toTheWest = false): Stand => ({ x, z, of: [{ what: 'bullFlag', x: toTheWest ? -POLE : POLE, z: 0, yaw: toTheWest ? Math.PI : 0 }] });
const torch = (x: number, z: number): Stand => ({ x, z, of: [{ what: 'torch', x: 0, z: 0 }] });

export const CEDRICS_ENGINES: readonly Stand[] = [
  // to his right: the ram with the bull's head, and what throws stones over a wall
  engine('ram', 'oc6096-1', -13.5, 5.5), torch(-10.6, 0.4),
  engine('catapult', 'oc6096-4', -19, 1.5, { what: 'shot', x: 0, z: 4.2 }),
  // to his left, beyond the tower
  engine('stoneThrower', 'oc6096-3', 17, 5.5, { what: 'shot', x: 0, z: 4.3 }), torch(13.4, 0.8),
  engine('cannon', 'oc6096b4', 21.5, 0.5, { what: 'barrel', x: 2.3, z: 1.2 }),
  engine('bladeCart', 'oc4807', 14.5, -5.5),
  // and his flag on either side of the way up to him
  bull(-10.5, -5, true), bull(10.5, -9),
];
