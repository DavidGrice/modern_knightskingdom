// G-15b · an outlaw band's stronghold: the ground plan its walls go up on (a socket site's layout, sites/sites.ts), and
// what stands on each socket as the band grows. The pieces are the Grand Keep's own castle set (data/keep.ts's
// KEEP_PART_BY_ID) — the squat bastion and the low wall a band of three raises first, the crenellated run, the turret and
// the gatehouse it raises at four — so that the first thing worth besieging (G-16b) is built, battered and breached
// exactly as the keep is, through the same site.
//
// Three runs a side between four corners: 32 m square, its gate the middle run of the side the layout faces (its +z,
// yaw π, as the keep's south wall), so the way in is in the middle of the face turned to the arrival
// (game/strongholds.ts). It stands inside the band's 40 m square of level, walkable ground (data/hideouts.ts's
// SITE_HALF; data/validate.ts holds it there), and the band's camp — its fire and tents — stands in its bailey.
import { WALK_DEEP_HALF, type KeepSocket } from './keep';

/** the plan is 32 m square: three 8 m runs a side between 4 m corners */
export const STRONGHOLD_SIZE = 32;
const H = STRONGHOLD_SIZE / 2;
/** a run's middle, in from the plan's edge by half its depth, as the keep's runs stand */
const RUN = H - WALK_DEEP_HALF;

/** the socket the gatehouse stands on */
export const STRONGHOLD_GATE = 'gate';

/** the corners and the twelve runs, laid out as data/keep.ts lays the keep's: a piece's yaw turns it to face out */
export const STRONGHOLD_SOCKETS: KeepSocket[] = [
  { id: 'nw', name: 'North-West Tower', kind: 'corner', x: -H + 2, z: -H + 2, yaw: 0 },
  { id: 'ne', name: 'North-East Tower', kind: 'corner', x: H - 2, z: -H + 2, yaw: -Math.PI / 2 },
  { id: 'se', name: 'Gate-East Tower', kind: 'corner', x: H - 2, z: H - 2, yaw: Math.PI },
  { id: 'sw', name: 'Gate-West Tower', kind: 'corner', x: -H + 2, z: H - 2, yaw: Math.PI / 2 },
  ...[-8, 0, 8].flatMap((a, i): KeepSocket[] => [
    { id: `n${i + 1}`, name: 'Back Wall', kind: 'wall', x: a, z: -RUN, yaw: 0 },
    { id: `e${i + 1}`, name: 'East Wall', kind: 'wall', x: RUN, z: a, yaw: -Math.PI / 2 },
    { id: i === 1 ? STRONGHOLD_GATE : `s${i + 1}`, name: i === 1 ? 'Gatehouse' : 'Gate Wall', kind: 'wall', x: a, z: RUN, yaw: Math.PI },
    { id: `w${i + 1}`, name: 'West Wall', kind: 'wall', x: -RUN, z: a, yaw: Math.PI / 2 },
  ]),
];

export const STRONGHOLD_SOCKET_BY_ID: Record<string, KeepSocket> = Object.fromEntries(STRONGHOLD_SOCKETS.map((s) => [s.id, s]));

/** the band's strength at which its camp is walled: its stronghold goes up */
export const STRONGHOLD_STRENGTH = 3;
/** the strength at which it raises its walls to a fortress: turrets, crenellated runs with a walk, and a gate */
export const FORTRESS_STRENGTH = 4;

/** G-16b · how many times a piece's own HP (data/keep.ts's maxHpForPart) it takes on a band's stronghold: a fortress
 *  takes a siege — its gatehouse 432, 24 balls, some 100 s of one hired crew's fire, 37 s with the player crewing beside
 *  it — where the keep's same piece at home falls to two (sites/sites.ts's siteMaxHp) */
export const STRONGHOLD_HP_FACTOR = 12;

/** What stands on each socket of a stronghold raised to `level` (3 and up): at 3 a ring of bastions and low walls with
 *  the gate's gap open; from 4 the turrets, the crenellated runs and the gatehouse. */
export function strongholdParts(level: number): Record<string, string> {
  const fortress = level >= FORTRESS_STRENGTH;
  const parts: Record<string, string> = {};
  for (const s of STRONGHOLD_SOCKETS) {
    if (s.kind === 'corner') parts[s.id] = fortress ? 'corner_turret' : 'corner_block';
    else if (s.id !== STRONGHOLD_GATE) parts[s.id] = fortress ? 'wall_crenel' : 'wall_low';
    else if (fortress) parts[s.id] = 'gatehouse';
  }
  return parts;
}

/** The wall-walks a band's crossbowmen are posted on at `strength` — crenellated runs, where a man stands behind the
 *  parapet with his head and shoulders over it (a turret's walk is inside its spire's base): none below 4; at 4 the two
 *  runs either side of the gate, which cover its approach; at full strength the middle of each side wall as well. */
export function crossbowPosts(strength: number): string[] {
  return strength >= 5 ? ['s1', 's3', 'e2', 'w2'] : strength >= FORTRESS_STRENGTH ? ['s1', 's3'] : [];
}

/** The crenellated run's walk as it is drawn (mc007 at its 5.28 m): 3.84 m above its ground, across the run's inner
 *  1.8 m, behind a parapet 0.4 m thick whose crenels stand at 4.80 and merlons at 5.28 — a crenel at the run's middle,
 *  where a crossbowman is posted. Measured on the rendered piece (scripts' w772_lvl.mjs: rays down through it at both
 *  sites). The part's own `walkway`, 3.6, is 0.24 m under it — a man stood there was sunk to the shins and hidden
 *  behind the parapet (ROADMAP.md). */
export const CRENEL_WALK_Y = 3.84;
