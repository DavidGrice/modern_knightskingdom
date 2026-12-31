// J51 · The Grand Keep, composed.
//
// The keep used to be a single buildable: one mesh, placed on one grid cell,
// finished. A castle is not a thing you place, it is a thing you assemble —
// so the keep is now a FOUNDATION with SOCKETS, and you fill each socket
// yourself. Pick a corner and you are offered what can stand on a corner;
// pick a wall run and you are offered walls and a gatehouse. What you end up
// with is a castle you laid out, not the castle the game shipped.
//
// Sockets rather than grid cells is the whole point of the mechanic: a corner
// is a NAMED place on the foundation with its own facing, so a piece dropped
// into it always lines up with its neighbours. The wall family was measured
// and unified to k=0.05 in the 2026-07-20 scale pass (see buildables.ts) —
// straights are 8m wide, corners and turrets 4m square — and the foundation
// below is sized off those numbers so a full ring closes exactly.
import type { ItemId } from '../types';

/** the foundation is 16m square: two 8m wall runs per side between 4m corners */
export const KEEP_SIZE = 16;
/** half, for laying sockets out around the edge */
const H = KEEP_SIZE / 2;

export type SocketKind = 'corner' | 'wall' | 'centre';

export interface KeepSocket {
  id: string;
  name: string;
  kind: SocketKind;
  /** local position on the foundation, metres from its centre */
  x: number;
  z: number;
  /** which way the piece faces, radians; yaw 0 faces -Z */
  yaw: number;
}

/** 4 corners, 4 wall runs, 1 great hall in the middle. */
export const KEEP_SOCKETS: KeepSocket[] = [
  { id: 'nw', name: 'Northwest Corner', kind: 'corner', x: -H + 2, z: -H + 2, yaw: 0 },
  { id: 'ne', name: 'Northeast Corner', kind: 'corner', x: H - 2, z: -H + 2, yaw: -Math.PI / 2 },
  { id: 'se', name: 'Southeast Corner', kind: 'corner', x: H - 2, z: H - 2, yaw: Math.PI },
  { id: 'sw', name: 'Southwest Corner', kind: 'corner', x: -H + 2, z: H - 2, yaw: Math.PI / 2 },
  { id: 'n', name: 'North Wall', kind: 'wall', x: 0, z: -H + 1.2, yaw: 0 },
  { id: 'e', name: 'East Wall', kind: 'wall', x: H - 1.2, z: 0, yaw: -Math.PI / 2 },
  { id: 's', name: 'South Wall', kind: 'wall', x: 0, z: H - 1.2, yaw: Math.PI },
  { id: 'w', name: 'West Wall', kind: 'wall', x: -H + 1.2, z: 0, yaw: Math.PI / 2 },
  { id: 'hall', name: 'The Bailey', kind: 'centre', x: 0, z: 0, yaw: 0 },
];

export const SOCKET_BY_ID: Record<string, KeepSocket> = Object.fromEntries(
  KEEP_SOCKETS.map((s) => [s.id, s]),
);

interface KeepPart {
  id: string;
  name: string;
  /** what it does for the castle, shown under the name */
  blurb: string;
  /** which socket kinds will take it */
  fits: SocketKind[];
  /** the piece of the catalogue it is: that says how it looks and how large it is */
  piece: string;
  cost: Partial<Record<ItemId, number>>;
  buildXp: number;
  /** guards are posted up on it (posts.ts has where they stand), and the raiders' ladder is put against it */
  manned?: true;
  /** G-02 · it opens and shuts (KeepState.gateOpen): a way in standing open, a wall shut */
  gate?: boolean;
}

/** What can stand where: pieces of the catalogue, all of them. */
const KEEP_PARTS: KeepPart[] = [
  {
    id: 'corner_turret', name: 'Corner Turret', blurb: 'A tall tower. A defender posted on it sees raiders coming sooner.',
    fits: ['corner'], piece: 'mc003', cost: { stone: 16, wood: 4 }, buildXp: 55, manned: true,
  },
  {
    id: 'corner_block', name: 'Corner Bastion', blurb: 'A low corner with thick walls. It costs less, and it closes the wall just as well.',
    fits: ['corner'], piece: 'mc004', cost: { stone: 10 }, buildXp: 35, manned: true,
  },
  {
    id: 'wall_crenel', name: 'Crenellated Wall', blurb: 'A wall with battlements, and a walk along the top.',
    fits: ['wall'], piece: 'stonewall', cost: { stone: 14 }, buildXp: 45, manned: true,
  },
  {
    id: 'wall_low', name: 'Low Wall', blurb: 'A plain stone wall. It will do until you have more stone.',
    fits: ['wall'], piece: 'mc005', cost: { stone: 8 }, buildXp: 25,
  },
  {
    id: 'gatehouse', name: 'Gatehouse', blurb: 'The way in. Every castle needs a gate.',
    fits: ['wall'], piece: 'gatehouse', cost: { stone: 10, iron_bar: 2 }, buildXp: 40, gate: true,
  },
  {
    id: 'great_hall', name: 'Great Hall', blurb: 'The heart of your castle. Nothing is a castle without it.',
    fits: ['centre'], piece: 'mc001', cost: { stone: 20, wood: 12, plank: 8 }, buildXp: 80,
  },
];

export const KEEP_PART_BY_ID: Record<string, KeepPart> = Object.fromEntries(
  KEEP_PARTS.map((p) => [p.id, p]),
);

/** what may be raised on this socket */
export function partsFor(kind: SocketKind): KeepPart[] {
  return KEEP_PARTS.filter((p) => p.fits.includes(kind));
}

/** The ground a socket's piece takes up (sites/sites.ts): half the length of a corner's square, of a run of wall, and half as
 *  deep as a run is. */
export const WALK_CORNER_HALF = 2, WALK_RUN_HALF = 4, WALK_DEEP_HALF = 1.2;

/** a keep as it is stored: where its foundation sits, and what is in each
 *  socket. Sockets with no entry are empty ground. */
export interface KeepState {
  x: number;
  z: number;
  /** Wave 31 · the foundation's own ground elevation (evalPlacement's
   *  computed y at the moment it was laid — see gameStore.ts's foundKeep).
   *  Absent on saves from before this field existed, same convention `hp`
   *  below already uses; read as `keep.y ?? 0`. Always 0 in practice today
   *  (the keep can only be placed inside the buildable fence, which never
   *  overlaps a TERRAIN_REGIONS box — see terrainRegions.ts's own dev-mode
   *  check), but real infrastructure rather than a hardcoded assumption. */
  y?: number;
  /** how far the foundation is turned, with all that stands on it: radians about the upright, by quarter turns (rotation.y).
   *  Absent = not at all, as on every save from before it could be turned. */
  rot?: number;
  /** socket id -> part id */
  parts: Record<string, string>;
  /** socket id -> 0..1 construction progress, same hammer work as any site */
  built: Record<string, number>;
  /** socket id -> current siege HP; absent = full (maxHpForPart). Absent
   *  entirely on saves from before a raised piece could be knocked down. */
  hp?: Record<string, number>;
  /** Wave 67 (G-36) · socket id -> the piece there lies in ruins. Nothing writes it yet: G-05's ruins will. Absent =
   *  none, on every save before it. */
  ruined?: Record<string, boolean>;
  /** Wave 67 (G-36) · socket id -> a gatehouse there stands open; absent = open, the same as the store's `gateOpen`
   *  for a placed gate, so no old save's keep is shut. Wave 69 (G-02): written by the gatehouse's own Open / Close
   *  (toggleSiteGate) and by a ram bursting it. */
  gateOpen?: Record<string, boolean>;
}

/** how far a foundation is turned that is laid at so many quarter turns, as KeepState keeps it */
export const keepTurn = (rot: number): number | undefined => (rot ? (rot * Math.PI) / 2 : undefined);

/** structural HP, the same cost-derived formula buildables.ts's maxHpFor
 *  uses for every other structure — pricier pieces shrug off more siege
 *  damage before they come down. */
export function maxHpForPart(part: KeepPart): number {
  const totalCost = Object.values(part.cost).reduce((s: number, n) => s + (n ?? 0), 0);
  return Math.max(15, Math.round(totalCost * 3));
}
