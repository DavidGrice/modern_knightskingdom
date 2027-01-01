'use client';
// Wave 8 · Is the homestead actually WALLED IN?
//
// Every wall in this game has always been a decoration with collision: you
// could ring the whole holding in crenellated stone and nothing anywhere
// noticed. This is the check that notices — and the buff that makes ringing it
// worth the stone.
//
// WHY A FLOOD FILL AND NOT A GRAPH WALK. game/walls.ts derives the real
// connection graph the lab's `canConnectAsWall` data was collected for, and
// this module uses it — but only to describe the ring afterwards, not to
// decide the question. A graph walk answers "are these pieces joined", which
// is not the same question as "is the homestead inside them": a joined run can
// be a long straight line, a ring can be closed by butting against the keep,
// and a single open gate has to un-close whatever it is part of. Flooding in
// from outside the fence answers all three at once, the way water would.
//
// What stops the water is what stops a person: of every piece of the ring what is solid of it where somebody walks there, as it
// stands, turned any way and up to twice as large (data/shapes.ts). So whatever the player gets through themselves is a gap: a
// slot between two walls, and the space under one that is laid over the end of another.
//
// The grid is a flat lattice over the current land tier, made anew only when a piece of the ring, a gate, the keep, another site
// or the land tier has really changed: neither idle frames nor the builders at another piece cost anything.
import { useGameStore } from './store/gameStore';
import { BUILDABLE_BY_ID, landHalf, standsAt } from './data/buildables';
import { KEEP_PART_BY_ID } from './data/keep';
import { shapeOf, type Shape } from './data/shapes';
import { homeGroundY } from './ground';
import { frameOf } from './playerPhysics/body';
import { siteGate, siteSocketWorld, siteSockets, siteStands, sitesIn } from './sites/sites';
import { isRampart, wallLinks } from './walls';
import { isBuilt, isDoorLike, isHomeBuilding, standsOpen, type PlacedBuilding } from './types';
import { playerState } from './playerState';
import { exposeDebug } from '@/lib/debugHooks';
import { ownToWorld, worldToOwn } from '@/lib/math';

/** metres per cell: a cell is free if somebody has room to stand in the middle of it. So every gap is found that is this
 *  much wider than they are, and most of those that are only just wide enough */
const CELL = 0.25;
/** open ground kept outside the fence, so the fill always has somewhere to
 *  start even when a wall is built hard against the region boundary */
const MARGIN = 3;
/** how much free ground walls have to go round if they are not round the middle of the homestead: a pen is no castle (square
 *  metres; the yard of a keep has more, with its hall in it) */
const YARD = 40;
/** who the walls are to keep out, on foot */
const { r: ROUND, step: STEP, tall: TALL } = frameOf(false);

export const fortState = {
  /** the homestead's centre cannot be reached from outside the walls, or some other yard of it cannot */
  enclosed: false,
  /** wall/gate pieces actually standing in that perimeter */
  ring: 0,
  /** how many of those are gates or doors — the ones that can open it again */
  doors: 0,
  /** square metres of ground sealed in */
  area: 0,
  /** the largest run of pieces joined to each other (game/walls.ts) — what a
   *  player sees as "one wall" rather than a scatter of segments */
  longestRun: 0,
};

/** Sound Walls: the damage a closed ring takes off every blow landed on you
 *  inside it. Multiplies AFTER armour (game/combat.ts's armorReduction) rather
 *  than adding into that same capped pool, so plate and stone are two separate
 *  investments that both pay. */
export const FORT_DAMAGE_REDUCTION = 0.2;

// ---- the lattice ----------------------------------------------------------
let gridMin = 0;
let gridN = 0;
let outside: Uint8Array | null = null;
/** the ground that the pieces of the ring take up: whoever is up on them is behind the walls as well */
let stands: Plot[] = [];

/** the ground a piece takes up as it stands: how far it reaches from its middle, along its own x and z */
interface Plot { x: number; z: number; turn: number; u: number; v: number }
const isOn = ({ u, v, ...at }: Plot, x: number, z: number, by = 1e-6): boolean => {
  const own = worldToOwn(at, x, z);
  return Math.abs(own.u) <= u + by && Math.abs(own.v) <= v + by;
};

// memo keys: every one of these is replaced by identity when it changes
let lastBuildings: unknown = null;
let lastRing: readonly PlacedBuilding[] = [];
let lastGates: unknown = null;
let lastKeep: unknown = null;
let lastSites: unknown = null;
let lastTier = -1;
let everChecked = false;
/** identity of the character record, which newGame and loadFromSave both
 *  replace. Loading a save whose walls are already closed must not toast as
 *  though you had just closed them — this is what tells the two apart without
 *  gameStore having to know this module exists. */
let lastCharacter: unknown = null;

const idx = (i: number, j: number) => j * gridN + i;
const cellOf = (v: number) => Math.round((v - gridMin) / CELL);

/** `seen` by the cells whose middle is within so many metres of (x, z) to every side */
function eachCell(x: number, z: number, hx: number, hz: number, seen: (k: number, x: number, z: number) => void): void {
  const i0 = Math.max(0, Math.ceil((x - hx - gridMin) / CELL)), i1 = Math.min(gridN - 1, Math.floor((x + hx - gridMin) / CELL));
  const j0 = Math.max(0, Math.ceil((z - hz - gridMin) / CELL)), j1 = Math.min(gridN - 1, Math.floor((z + hz - gridMin) / CELL));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) seen(idx(i, j), gridMin + i * CELL, gridMin + j * CELL);
}
/** how far a plot reaches along the world's x and z */
const boundsOf = ({ turn, u, v }: Plot, by = 0): [number, number] => {
  const c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
  return [c * u + s * v + by, s * u + c * v + by];
};

/** blocks every cell where nobody has room to stand for what is solid of a piece that stands there */
function stamp(blocked: Uint8Array, { blocks }: Shape, { x, y = 0, z, turn }: { x: number; y?: number; z: number; turn: number }): void {
  for (const [x0, y0, z0, x1, y1, z1] of blocks) {
    const plot: Plot = { ...ownToWorld({ x, z, turn }, (x0 + x1) / 2, (z0 + z1) / 2), turn, u: (x1 - x0) / 2, v: (z1 - z0) / 2 };
    const cos = Math.cos(turn), sin = Math.sin(turn);
    eachCell(plot.x, plot.z, ...boundsOf(plot, ROUND), (k, cx, cz) => {
      if (blocked[k]) return;
      const dx = cx - plot.x, dz = cz - plot.z;
      const u = Math.max(0, Math.abs(dx * cos - dz * sin) - plot.u), v = Math.max(0, Math.abs(dx * sin + dz * cos) - plot.v);
      if (u * u + v * v >= ROUND * ROUND) return;
      const foot = homeGroundY(cx, cz);
      if (y + y1 > foot + STEP && y + y0 < foot + TALL) blocked[k] = 1;
    });
  }
}

/**
 * Recompute the ring, at most once per real change. Cheap to call often — the
 * HUD badge polls it twice a second and PlayerController ticks it in its
 * half-second sweep (game/worldTick.ts's sweepWorld), and both are no-ops
 * until something actually moves.
 */
export function refreshFort(force = false) {
  const st = useGameStore.getState();
  if (st.character !== lastCharacter) {
    lastCharacter = st.character;
    everChecked = false; // a fresh game or a freshly loaded one: report, don't announce
  }
  if (
    !force
    && st.buildings === lastBuildings
    && st.gateOpen === lastGates
    && st.keep === lastKeep
    && st.sites === lastSites
    && st.landTier === lastTier
  ) return;
  // (a staked-out site stops nothing: the homestead's own ring is what stands)
  const walls = st.buildings.filter((b) => isHomeBuilding(b) && isBuilt(b) && isRampart(b.type));
  const same = walls.length === lastRing.length && walls.every((b, i) => b === lastRing[i])
    && st.gateOpen === lastGates && st.keep === lastKeep && st.sites === lastSites && st.landTier === lastTier;
  lastBuildings = st.buildings;
  if (same && !force && everChecked) return;
  lastRing = walls;
  lastGates = st.gateOpen;
  lastKeep = st.keep;
  lastSites = st.sites;
  lastTier = st.landTier;

  const half = landHalf(st.landTier);
  gridMin = -half - MARGIN;
  gridN = Math.ceil(((half + MARGIN) * 2) / CELL) + 1;
  const cells = gridN * gridN;
  const blocked = new Uint8Array(cells);

  // a raised gate is a hole in your wall, and it should read as one
  const barriers = walls.filter((b) => !standsOpen(b, st.gateOpen));
  const plots = barriers.map((b): Plot => {
    const at = standsAt(b), [w, , d] = BUILDABLE_BY_ID[b.type].size;
    stamp(blocked, shapeOf(b.type, false, at.scale), at);
    return { x: b.x, z: b.z, turn: at.turn, u: (w / 2) * at.scale, v: (d / 2) * at.scale };
  });
  stands = [...plots];
  // the composed keep seals ground too — its pieces are not PlacedBuildings
  // (they live in KeepState), so they need their own pass here exactly the way
  // siege.ts's damageSitesNear needs one alongside its buildings loop. Wave 67:
  // every socket site at home. Wave 69 (G-02): a gatehouse standing open is a
  // hole in the ring, as a raised gate is — the same test that has it be a way
  // through for whoever walks (solids.ts)
  let ofSites = 0;
  for (const site of sitesIn(st, null)) {
    for (const s of siteSockets(site)) {
      if (!siteStands(site, s.id) || siteGate(site, s.id) === 'open') continue;
      const { x, z, yaw: turn, along, across } = siteSocketWorld(site, s.id)!;
      stamp(blocked, shapeOf(KEEP_PART_BY_ID[site.parts[s.id]].piece), { x, y: site.y, z, turn });
      stands.push({ x, z, turn, u: along, v: across });
      if (s.kind !== 'centre') ofSites++;
    }
  }

  // flood in from the boundary. Four-connected on purpose: a wall laid on the
  // diagonal is a wall, and eight-connected water would seep through the
  // corner where two pieces meet.
  const seen = new Uint8Array(cells);
  const queue = new Int32Array(cells);
  let head = 0;
  let tail = 0;
  const push = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= gridN || j >= gridN) return;
    const k = idx(i, j);
    if (seen[k] || blocked[k]) return;
    seen[k] = 1;
    queue[tail++] = k;
  };
  for (let i = 0; i < gridN; i++) {
    push(i, 0); push(i, gridN - 1); push(0, i); push(gridN - 1, i);
  }
  while (head < tail) {
    const k = queue[head++];
    const i = k % gridN;
    const j = (k - i) / gridN;
    push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1);
  }
  outside = seen;

  // The homestead's centre is what one walls in first: the signpost, the keep site, the first campfire every game starts around
  // all sit on it. But a castle may stand on any side of it, and it is walled in as well if it goes round a yard.
  const centre = idx(cellOf(0), cellOf(0));
  const wasEnclosed = fortState.enclosed;
  let area = 0;
  for (let k = 0; k < cells; k++) if (!seen[k] && !blocked[k]) area += CELL * CELL;
  const enclosed = barriers.length + ofSites > 0 && ((!seen[centre] && !blocked[centre]) || largestYard(seen, blocked) >= YARD);

  // which pieces are actually holding that line: a barrier with sheltered
  // ground against it, as opposed to a spare wall standing out in the meadow
  let ring = 0;
  let doors = 0;
  if (enclosed) {
    for (const [i, plot] of plots.entries()) {
      let onRing = false;
      eachCell(plot.x, plot.z, ...boundsOf(plot, 1), (k, x, z) => { onRing ||= !seen[k] && !blocked[k] && isOn(plot, x, z, 1); });
      if (!onRing) continue;
      ring++;
      if (isDoorLike(barriers[i].type)) doors++;
    }
  }

  // the longest joined run, straight off game/walls.ts's graph — the one place
  // the lab's connection data is read as a graph rather than as a snap hint
  const links = wallLinks(st.buildings, null);
  let longest = 0;
  const visited = new Set<string>();
  for (const id of links.keys()) {
    if (visited.has(id)) continue;
    let size = 0;
    const stack = [id];
    visited.add(id);
    while (stack.length) {
      const cur = stack.pop()!;
      size++;
      for (const nb of links.get(cur) ?? []) {
        if (visited.has(nb)) continue;
        visited.add(nb);
        stack.push(nb);
      }
    }
    if (size > longest) longest = size;
  }

  fortState.enclosed = enclosed;
  fortState.ring = ring;
  fortState.doors = doors;
  fortState.area = area;
  fortState.longestRun = longest;

  // announce the flip, never the state — loading a save with a finished wall
  // must not toast as though you had just closed it
  if (everChecked && enclosed !== wasEnclosed) {
    if (enclosed) {
      st.notify(`Your walls are closed all the way around! You take ${Math.round(FORT_DAMAGE_REDUCTION * 100)}% less damage inside them.`, true, 'keep');
    } else {
      st.notify('There is a gap in your walls now. Close it to be as safe inside them as before.', false, 'warn');
    }
  }
  everChecked = true;
}

/** how much ground is free in the largest yard that nobody gets into from outside (square metres) */
function largestYard(seen: Uint8Array, blocked: Uint8Array): number {
  const been = new Uint8Array(seen.length), todo: number[] = [];
  let most = 0;
  const add = (k: number) => {
    if (seen[k] || blocked[k] || been[k]) return;
    been[k] = 1;
    todo.push(k);
  };
  for (let k = 0; k < seen.length; k++) {
    let n = 0;
    for (add(k); todo.length; n++) {
      const at = todo.pop()!;
      // (the edge of the lattice is outside: none of these goes past it)
      for (const next of [at + 1, at - 1, at + gridN, at - gridN]) add(next);
    }
    most = Math.max(most, n);
  }
  return most * CELL * CELL;
}

/** true where the ground is sealed in by the ring (and the ring is closed), and on the walls themselves */
export function insideWalls(x: number, z: number): boolean {
  if (!fortState.enclosed || !outside) return false;
  const i = cellOf(x);
  const j = cellOf(z);
  if (i < 0 || j < 0 || i >= gridN || j >= gridN) return false;
  return !outside[idx(i, j)] || stands.some((plot) => isOn(plot, x, z));
}

/** the live Sound Walls reduction for whoever is asking (the player, right
 *  now): only at home, only outdoors, only actually inside your own walls. */
export function fortDamageReduction(): number {
  const st = useGameStore.getState();
  if (st.destination || st.interior) return 0;
  return insideWalls(playerState.x, playerState.z) ? FORT_DAMAGE_REDUCTION : 0;
}

exposeDebug('__kkfort', fortState);
exposeDebug('__kkfortCheck', () => { refreshFort(true); return fortState; });
