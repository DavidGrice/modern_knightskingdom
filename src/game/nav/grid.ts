'use client';
// CLN-14 · one region's navigation grid — obstacle rasterization, the height field, and A* — moved verbatim out of
// game/navgrid.ts (which re-exports NavGrid; its header explains what the grid is derived from).
import { activeTerrainExclusions, terrainBlocks } from '../navTerrain';
import { frameOf, STEP_UP } from '../playerPhysics/body';
import { waterworks } from '../waterworks';
import { getMountedRegion, groundYIn, isBeneath, visitedGroundAt } from '../ground';
import { barredAt, roomFor, within, type Body, type Round, type Solid } from '../solidGeometry';
import { solidsIn, solidsToOwnPeople, standingSolids } from '../solids';
import { onRoad } from '../data/road';
import { hasSettlementRoad, onSettlementRoad } from '../data/settlementRoads';
import { memoEach } from '@/lib/memo';
import { laneThrough, openingsOf, type OnLane, type Opening } from './lanes';
import navgridConfig from '../../ai/config/navgrid.json';

// Phase 2, iteration 2.4 — grid geometry now lives in one place,
// src/ai/config/navgrid.json, rather than as a hardcoded constant here plus
// a second copy in that JSON for iteration 2.7's LOD tier-B fix to read.
// `CELL` stays exported (unused externally today, but was already a public
// export before this iteration and nothing requires removing it).
/** metres per cell — fine enough to find a gate, coarse enough to stay cheap */
export const CELL = navgridConfig.home.cellSize;

/** half-width of the home grid, centred on the homestead */
export const HOME_HALF = navgridConfig.home.halfExtent;

/** how fat the walkers are; obstacles are inflated by this so a path never
 *  hugs a wall so tightly that the collision solver undoes it */
export const AGENT_RADIUS = 0.55;

/** a box only blocks if it actually intersects the band a walker occupies: what is lower is a kerb to them as it is to the
 *  player, and what is higher they pass beneath */
export const WALK_LOW = STEP_UP, WALK_HIGH = 1.7;
/** ...and how far off the benches of a table a way keeps, which one could step over (types/world.ts's goneRound): so little that
 *  there is a way past a table in the middle of a yard (metres) */
const BY_A_BENCH = 0.2;

/** A spot on a way, and how near to it one has to come before one goes on for the next, if that matters: on the way through a
 *  door it does, or they would cut the corner into the jamb. */
export interface WayPoint { x: number; z: number; near?: number }
/** ...how near, on a lane (metres) */
const ON_LANE = 0.25;
/** the openings that somebody on foot could go through, of each shape */
const openingsFor = memoEach((shape: Solid['shape']) => openingsOf(shape, WALK_LOW, WALK_HIGH));

/** What the player's own people go by (ownWays): the cells that are shut to them, those that are so but for a lane that leads
 *  over them, and by the cell where on its line they are who go over it. */
interface OwnWays { mask: Uint8Array; walls: Uint8Array; lanes: Map<number, OnLane>; /** which cells one gets between on these (regionOf), once somebody has asked */ of?: Int32Array }

/** Requested 2026-07-30: A* prefers a road cell over open ground by this
 *  fraction of its ordinary step cost — real enough to route someone onto
 *  the carriageway for a route that already runs near it, not so cheap a
 *  route detours far out of the way to touch one. */
const ROAD_STEP_MULT = 0.6;

/** Between two blocked cells one goes slantwise only if any other way is longer by so many: it is as narrow as a way can be
 *  (cells). And so it is with a cell by a tree or a rock (besideRounds). */
const SQUEEZE = 20;

/** Straight through a gap is no way for whoever is no slimmer than this: less than any of them is, who may be up against a wall
 *  where they are (metres to every side). */
export const SLIM = 0.3;
/** ...and so wide is whoever is stopped by what is solid (walking.ts) */
const AS_WIDE = frameOf(false).r;
/** how many cells from a spot an open one is looked for, and for how many spots the one that was found is kept */
const NEAR_BY = 6, SPOTS_KEPT = 64;
/** The open cell a way to a spot leads to, and the corners there are to go round from there to the spot itself (cellToGoBy) */
interface GoBy { cell: [number, number]; corners: { x: number; z: number }[] }
/** as many cells from where a way ends no tree or rock is gone round: one works at it there */
const AT_WORK = 3;
/** the steps in which a way is felt out of a nook (metres) */
const STEP = 0.25;
/** how much ground a way is looked for on, before it is given up (square metres): more cells of a finer grid */
const SEARCHED = 4000;

const NEIGHBOURS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

interface NavGridOptions {
  /** null = home. Matches Agent.region (src/ai/core/Agent.ts) and
   *  PlacedBuilding.world — the same "null means home" convention used
   *  everywhere else in this codebase (isHomeBuilding, TemplateWorld, etc). */
  region: string | null;
  /** grid centre, in world space. Home is always 0,0; a destination's
   *  starting centre is its declared teleport origin (game/data/worlds.ts),
   *  corrected to the player's exact position by the first recentre() call. */
  originX: number;
  originZ: number;
  halfExtent: number;
  cellSize: number;
  /** 'fixed' (default) never moves — home, and the Crypt from iteration 2.6.
   *  'window' follows a moving centre (recentre()) and lets findPath route
   *  toward an out-of-bounds target instead of rejecting it outright — see
   *  the "path-chaining" note on findPath below. */
  mode?: 'fixed' | 'window';
  /** window mode only: recentre once the tracked point has moved this far
   *  from the grid's current centre — the "quarter window" hysteresis
   *  PHASE_2_NAVIGATION_AND_GATHERING.md §2.0 specifies, so the grid does not
   *  rebuild every frame the player merely shifts a metre. */
  recentreAt?: number;
  /** window mode only (§2.3): the largest per-cell height step a walker can
   *  climb. A neighbour pair whose rasterized `|Δy|` exceeds this is
   *  unlinked during search, same as a blocked cell. Deliberately just above
   *  the player's own ~0.55 m step height (STEP_UP, game/playerPhysics/body.ts), so agent traversal matches
   *  what the player can climb. Unset (fixed/home grids) means no height
   *  field is ever built and this check never fires. */
  maxStep?: number;
}

/**
 * Phase 2, iteration 2.3 — the module-level singleton this file used to be
 * is now an instantiable class. This iteration's own scope, stated in
 * PHASE_STATUS.md: "getNavGrid(null) returns the home grid, behaviourally
 * identical to today." It is NOT the iteration that adds window mode,
 * layers, or links — those are 2.4 onward, once this extraction is proven
 * safe. `layer` parameters below already exist in the method signatures
 * (matching NPC_AI_SPEC's layer-indexing note, §0.1) but everything today
 * only ever populates layer 0 — there is exactly one NavGrid instance
 * (home) and nothing yet calls with layer !== 0.
 *
 * Search scratch (gScore/fScore/cameFrom/stamp/heap/heapPos, iteration 2.2)
 * is now PER-INSTANCE rather than module-level, sized to this instance's own
 * cellCount. That is a forward-looking choice, not something 2.3's own
 * "behaviourally identical" scope strictly requires yet (only one instance
 * exists) — but it is the one piece of this refactor that would need doing
 * again at 2.4 if skipped now, since a destination grid's cell count differs
 * from home's, and a shared module-level array sized for one grid cannot
 * safely serve another.
 */
export class NavGrid {
  readonly region: string | null;
  // NOT readonly — a window-mode grid's centre moves under recentre().
  originX: number;
  originZ: number;
  readonly halfExtent: number;
  readonly cellSize: number;
  readonly dim: number;
  readonly mode: 'fixed' | 'window';
  private readonly recentreAt: number;

  private blocked: Uint8Array;
  // ...and which of its cells are blocked by what the open ones may come close to: water, the rock round a mine, a bench
  private close: Uint8Array;
  // what the obstacle grid was last made of (rebuild): all that is solid in its world, the water that has been cut there
  // (waterworks.rev), and the ground they stand on
  private builtFrom: { solids: readonly Solid[]; water: number; ground: Float32Array | null } | null = null;
  // the tables with benches among it (overBenches)
  private benches: readonly Solid[] = [];
  // the mask a wide walker plans on (wideMask), with the obstacle mask and the trees and rocks it was made from
  private wide: { from: Uint8Array; standing: readonly Round[]; mask: Uint8Array } | null = null;
  // the player's own people's ways (ownWays), with the obstacle mask and the solids they were made from
  private own: { from: Uint8Array; solids: readonly Solid[]; ways: OwnWays } | null = null;
  // the cells by the trees and rocks (besideRounds), with those, and where the grid's middle was
  private rough: { standing: readonly Round[]; x: number; z: number; mask: Float32Array } | null = null;
  // which cells a walker can get between at all (regionOf): the grid's regions, with the obstacle mask and the height
  // field they were told apart on, and once somebody has asked (landFrom), how many cells are in each
  private regions: { from: Uint8Array; heights: Float32Array | null; of: Int32Array; cells?: Int32Array } | null = null;
  // which open cell one comes from to a spot that is in no open one (cellToGoBy), for the spots last asked about
  private besides = new Map<string, GoBy | null>();

  // Phase 2, iteration 2.5 — ground-height field, window-mode grids only.
  // null means "no height data yet" (nothing mounted, or nothing mounted
  // for THIS region) or "mounted but zero triangles found" — both cases
  // mean the maxStep check below never fires, matching §2.3's "no terrain
  // mesh found → flat, skip step checks entirely."
  private heights: Float32Array | null = null;
  private heightsStale = true;
  // ...and of which of two floors they are, where one lies over the other (ground.ts), with the cells that are rock down there
  private beneath = false;
  private rock: Uint8Array | null = null;
  private readonly maxStep: number;

  // Requested 2026-07-30: NPCs should prefer the road over cutting across
  // grass. Each region's own route is fixed for the whole run, so it is
  // built once, lazily, rather than per rebuild() call like the (building-
  // dependent) obstacle grid above it.
  //
  // Wave 46 (B8) · this used to hard-gate on `this.region !== null` — ANY
  // non-home region, not "no data exists yet for a destination." That was a
  // real architecture gap, not just an authoring one: road.ts's own
  // SIGNPOST-anchored LEGS are home-coordinate-space (a destination/dungeon
  // grid's own coordinates could coincidentally fall in the same numeric
  // range without this meaning anything there), so even hand-placing real
  // road data for a settlement couldn't have satisfied this gate — it
  // refused every non-null region unconditionally, before ever asking
  // whether that region had geometry. Generalized below to consult
  // data/settlementRoads.ts (real per-destination path segments, resolved
  // from the same live NPC/guild-hall/arrival-spawn coordinates
  // Waves 4/26/44 already placed) for any region that has one, and to keep
  // the exact old no-op for every region that doesn't.
  private roadMask: Uint8Array | null = null;

  private ensureRoadMask(): void {
    if (this.roadMask) return;
    if (this.region !== null && !hasSettlementRoad(this.region)) return;
    const n = this.dim * this.dim;
    const mask = new Uint8Array(n);
    for (let i = 0; i < this.dim; i++) {
      for (let j = 0; j < this.dim; j++) {
        const wx = this.toWorldX(i), wz = this.toWorldZ(j);
        const onIt = this.region === null ? onRoad(wx, wz) : onSettlementRoad(this.region, wx, wz);
        if (onIt) mask[this.idx(i, j)] = 1;
      }
    }
    this.roadMask = mask;
  }

  // A* scratch, allocated once per instance — see iteration 2.2's own
  // comment (still accurate) on why this is not allocated per search.
  private gScore: Float32Array;
  private fScore: Float32Array;
  private cameFrom: Int32Array;
  private stamp: Uint32Array;
  private searchId = 0;
  private heap: Int32Array;
  private heapPos: Int32Array;

  constructor(opts: NavGridOptions) {
    this.region = opts.region;
    this.originX = opts.originX;
    this.originZ = opts.originZ;
    this.halfExtent = opts.halfExtent;
    this.cellSize = opts.cellSize;
    this.mode = opts.mode ?? 'fixed';
    this.recentreAt = opts.recentreAt ?? Infinity;
    this.maxStep = opts.maxStep ?? Infinity;
    this.dim = Math.round((opts.halfExtent * 2) / opts.cellSize);

    const n = this.dim * this.dim;
    this.blocked = new Uint8Array(n);
    this.close = new Uint8Array(n);
    this.gScore = new Float32Array(n);
    this.fScore = new Float32Array(n);
    this.cameFrom = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.heap = new Int32Array(n);
    this.heapPos = new Int32Array(n);
  }

  get cellCount(): number {
    return this.dim * this.dim;
  }

  private idx(i: number, j: number): number {
    return i * this.dim + j;
  }

  private toCellX(x: number): number {
    return Math.floor((x - this.originX + this.halfExtent) / this.cellSize);
  }

  private toCellZ(z: number): number {
    return Math.floor((z - this.originZ + this.halfExtent) / this.cellSize);
  }

  private toWorldX(i: number): number {
    return this.originX + (i + 0.5) * this.cellSize - this.halfExtent;
  }

  private toWorldZ(j: number): number {
    return this.originZ + (j + 0.5) * this.cellSize - this.halfExtent;
  }

  inBounds(x: number, z: number): boolean {
    return x > this.originX - this.halfExtent && x < this.originX + this.halfExtent
      && z > this.originZ - this.halfExtent && z < this.originZ + this.halfExtent;
  }

  /** Clamp a point into this grid's bounds, `margin` cells shy of the true
   *  edge (so the clamped result never sits exactly on the boundary, which
   *  could otherwise land in a half-covered edge cell). Used by findPath's
   *  path-chaining for a window-mode grid — see the note there. */
  private clampToBounds(x: number, z: number, margin = 1): { x: number; z: number } {
    const lo = -this.halfExtent + margin;
    const hi = this.halfExtent - margin;
    return {
      x: this.originX + Math.max(lo, Math.min(hi, x - this.originX)),
      z: this.originZ + Math.max(lo, Math.min(hi, z - this.originZ)),
    };
  }

  /**
   * Window mode only (a no-op otherwise): recentre on (x, z) — typically the
   * player's live position — if it has moved more than `recentreAt` from the
   * grid's current centre. This is the "quarter window" hysteresis §2.0
   * specifies: cheap to call every frame, since most calls just measure the
   * distance and return.
   *
   * The SAME array indices now address different world cells (the origin
   * moved), so the obstacle data is stale regardless of whether anything
   * solid has changed, and is made anew at once: until the next `rebuild()`
   * of the game's clock, up to a second later, whoever is in the maze would
   * be sent through its hedges.
   *
   * Wave 46 (B8) · `roadMask` gets the same treatment now, for the same
   * reason: it is keyed by the same indices as `blocked`/`heights`, so it is
   * exactly as stale as either the moment the origin moves. This was a real
   * latent bug, not cosmetic, once `ensureRoadMask()` could build a non-empty
   * mask for a destination at all (see that method's own Wave 46 comment): a
   * window-mode grid starts centred on the destination's declared teleport
   * origin, not its real content — e.g. template-04's origin (1900, 1000)
   * vs. its actual hall/resident cluster ~(2100, 1820), hundreds of units
   * away — so the FIRST `ensureRoadMask()` call (from the first `findPath`)
   * always lands before the first real recentre. Left uninvalidated, that
   * first call would build a real mask once, over entirely the wrong patch
   * of space, and then never rebuild — silently no-opping the whole feature
   * the moment the grid actually recentred onto the settlement.
   */
  recentre(x: number, z: number): void {
    if (this.mode !== 'window') return;
    if (Math.hypot(x - this.originX, z - this.originZ) <= this.recentreAt) return;
    this.originX = x;
    this.originZ = z;
    this.builtFrom = null;
    // the height field is keyed by the same indices as `blocked`, so it is
    // exactly as stale as the obstacle grid the moment the origin moves —
    // same reasoning as builtFrom = null just above.
    this.heightsStale = true;
    this.roadMask = null;
    this.rebuild();
  }

  /** Rasterized ground height at (x, z), or null if this grid has no height
   *  field right now (fixed/home grids, a window grid whose terrain has not
   *  mounted yet, or one whose mounted bake had zero triangles). Public so
   *  callers besides `findPath` — a future foot-placement actuator, or a
   *  smoke test — can read real per-cell heights without reaching into
   *  private state. */
  heightAt(x: number, z: number): number | null {
    this.ensureHeights();
    if (!this.heights || !this.inBounds(x, z)) return null;
    return this.heights[this.idx(this.toCellX(x), this.toCellZ(z))];
  }

  private ensureHeights(): void {
    if (this.mode !== 'window' || (!this.heightsStale && this.beneath === isBeneath())) return;
    this.rasterizeHeights();
  }

  /** The ground's height under the middle of every cell. A cell with no ground under it has the last height found, row
   *  after row (0 before the first): the ground there may be metres up, and at 0 its edge would be a cliff. Down in a mine it
   *  is rock, which nobody walks through.
   *
   *  Only one place's ground is laid at a time, so while another's is (or none yet), this grid's heights stay stale and
   *  are read when its own is there. */
  private rasterizeHeights(): void {
    if (getMountedRegion() !== this.region) return;
    this.heightsStale = false;
    this.beneath = isBeneath();
    this.rock = this.beneath ? new Uint8Array(this.dim * this.dim) : null;
    const heights = new Float32Array(this.dim * this.dim);
    let last = 0;
    let any = false;
    for (let i = 0; i < this.dim; i++) {
      for (let j = 0; j < this.dim; j++) {
        const y = visitedGroundAt(this.toWorldX(i), this.toWorldZ(j));
        if (y !== null) {
          last = y;
          any = true;
        } else if (this.rock) this.rock[this.idx(i, j)] = 1;
        heights[this.idx(i, j)] = last;
      }
    }
    this.heights = any ? heights : null;
  }

  /** True if (x, z) is walkable — in bounds and not blocked (`wide`: for a
   *  wide walker, by wideMask). `layer` is accepted now (spec §0.1) but unused
   *  until multi-layer grids exist. */
  isWalkable(x: number, z: number, _layer = 0, wide = false): boolean {
    if (!this.inBounds(x, z)) return false;
    return (wide ? this.wideMask() : this.blocked)[this.idx(this.toCellX(x), this.toCellZ(z))] === 0;
  }

  /** Whether the straight way from one point to another is open: no cell it goes over is blocked. What lies outside of the grid
   *  is taken to be. `clear`: nor is any by a tree or a rock (besideRounds). */
  isOpenTo(ax: number, az: number, bx: number, bz: number, clear = false): boolean {
    const rough = clear ? this.besideRounds() : null;
    const u = (ax - this.originX + this.halfExtent) / this.cellSize, v = (az - this.originZ + this.halfExtent) / this.cellSize;
    const du = (bx - ax) / this.cellSize, dv = (bz - az) / this.cellSize;
    let i = Math.floor(u), j = Math.floor(v);
    const di = Math.sign(du), dj = Math.sign(dv);
    // how far along the way it crosses into the next cell to the side, and into the next one ahead (0 to 1)
    let nextI = di ? (i + (di > 0 ? 1 : 0) - u) / du : Infinity, nextJ = dj ? (j + (dj > 0 ? 1 : 0) - v) / dv : Infinity;
    for (;;) {
      if (i >= 0 && j >= 0 && i < this.dim && j < this.dim && (this.blocked[this.idx(i, j)] || rough?.[this.idx(i, j)])) return false;
      if (Math.min(nextI, nextJ) > 1) return true;
      if (nextI < nextJ) {
        i += di;
        nextI += di / du;
      } else {
        j += dj;
        nextJ += dj / dv;
      }
    }
  }

  /** Whether the straight way from one point to another leads over the benches of a table: they are so low that one could step
   *  over them, but nobody does (types/world.ts's goneRound). */
  overBenches(ax: number, az: number, bx: number, bz: number): boolean {
    const near = within(this.benches, ax, az, Math.hypot(bx - ax, bz - az));
    if (!near.length) return false;
    const low = this.mode === 'window' ? groundYIn(this.region, ax, az) : 0;
    return barredAt(near, ax, az, bx - ax, bz - az, { r: SLIM, low, high: low + WALK_HIGH }) !== Infinity;
  }

  /**
   * Rebuild the obstacle grid, from all that is solid in this grid's world (solids.ts). Cheap to call as often as one
   * likes: it does nothing as long as nothing solid is any different, no waterway has been dug or filled in, and the
   * ground of a visited place is the one it was made on.
   */
  rebuild(): void {
    this.ensureHeights();
    const solids = solidsIn(this.region), water = waterworks.rev, ground = this.heightsStale ? null : this.heights;
    if (this.builtFrom?.solids === solids && this.builtFrom.water === water && this.builtFrom.ground === ground) return;
    this.builtFrom = { solids, water, ground };
    this.benches = solids.filter(({ goneRound }) => goneRound);
    this.besides.clear();
    this.close = this.rock && ground ? this.rock.slice() : new Uint8Array(this.dim * this.dim);
    // Phase 2, iteration 2.1 — terrain exclusions (water). Wave 12: the list is now the static
    // table PLUS whatever the player has dug, which is why this reads
    // activeTerrainExclusions() rather than the raw array.
    for (const ex of activeTerrainExclusions()) {
      if (ex.traversal !== 'blocked' || ex.region !== this.region) continue;
      const [ex0, ex1, ez0, ez1] = ex.shape.kind === 'circle'
        ? [ex.shape.x - ex.shape.r, ex.shape.x + ex.shape.r, ex.shape.z - ex.shape.r, ex.shape.z + ex.shape.r]
        : [ex.shape.x - ex.shape.hx, ex.shape.x + ex.shape.hx, ex.shape.z - ex.shape.hz, ex.shape.z + ex.shape.hz];
      const i0 = Math.max(0, this.toCellX(ex0));
      const i1 = Math.min(this.dim - 1, this.toCellX(ex1));
      const j0 = Math.max(0, this.toCellZ(ez0));
      const j1 = Math.min(this.dim - 1, this.toCellZ(ez1));
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          if (terrainBlocks(this.toWorldX(i), this.toWorldZ(j), this.region)) this.close[this.idx(i, j)] = 1;
        }
      }
    }
    this.blocked = this.close.slice();
    // (a door is too narrow for a cell: one that stands open is no obstacle at all, or it would be shut to everybody)
    for (const s of solids) if (!s.narrow) this.stampSolid(s, ground);
  }

  /** The ways of the player's own people: as everybody's, but that none of his gates and doors is shut to them, and that they go
   *  through a door, which is too narrow for a cell to be free in it, by a lane down its middle (lanes.ts). */
  private ownWays(): OwnWays {
    const solids = solidsToOwnPeople(this.region)();
    if (this.own?.from === this.blocked && this.own.solids === solids) return this.own.ways;
    const ground = this.builtFrom?.ground ?? null, walls = this.close.slice();
    for (const s of solids) if (!s.narrow) this.stampSolid(s, ground, walls);
    const ways: OwnWays = { mask: walls.slice(), walls, lanes: new Map() };
    for (const s of solids) if (s.narrow && this.inBounds(s.x, s.z)) for (const opening of openingsFor(s.shape)) this.openLane(ways, s, opening, solids);
    this.own = { from: this.blocked, solids, ways };
    return ways;
  }

  /** Frees the cells that the way through an opening of `thing` goes over (lanes.ts), if there is one from open ground to open
   *  ground, for whoever keeps to the line of it: all that they can be in on it, a little to either side of the line too. Each
   *  cell on the line has a side in common with the next, so that it is a way for the search as well. */
  private openLane(ways: OwnWays, thing: Solid, opening: Opening, solids: readonly Solid[]): void {
    const level = this.mode === 'window' ? this.heightAt(thing.x, thing.z) ?? thing.y : 0, low = level + WALK_LOW, high = level + WALK_HIGH;
    const near = within(solids, thing.x, thing.z, thing.shape.reach + 4 * this.cellSize + AGENT_RADIUS);
    const spots = laneThrough(thing, opening, {
      far: AGENT_RADIUS + 2 * this.cellSize,
      isOpen: (x, z) => this.inBounds(x, z) && !ways.walls[this.idx(this.toCellX(x), this.toCellZ(z))],
      hasRoom: (x, z, r) => roomFor(near, [], x, z, { r, low, high }),
    });
    const add = (x: number, z: number, on: OnLane): void => {
      const i = this.toCellX(x), j = this.toCellZ(z), cell = this.idx(i, j);
      if (!this.inBounds(x, z) || ways.lanes.has(cell)) return;
      // (the spot on the line that is the nearest to the middle of the cell)
      const along = (this.toWorldX(i) - on.x) * on.dx + (this.toWorldZ(j) - on.z) * on.dz;
      ways.mask[cell] = 0;
      ways.lanes.set(cell, { ...on, x: on.x + on.dx * along, z: on.z + on.dz * along });
    };
    let before: OnLane | null = null;
    for (const at of spots ?? []) {
      if (before) add(at.x, before.z, at);
      for (const side of [0, at.room, -at.room]) add(at.x + at.dz * side, at.z - at.dx * side, at);
      before = at;
    }
  }

  /** The corners of a way over `cells`, without the one it begins in: whoever follows it needs no more. Where it goes through a
   *  narrow opening it keeps to the line of that, from the last open cell before it to the first after it, and one who is
   *  somewhere on the way there, or in the wall beside it (not `isIn` the first cell), comes to that line first. */
  private byLanes({ walls, lanes }: OwnWays, cells: readonly number[], isIn: boolean): WayPoint[] {
    const narrow = cells.map((cell) => walls[cell] === 1), first = isIn ? 1 : 0;
    const lane = cells.map((cell, k) => (narrow[k] || narrow[k - 1] || narrow[k + 1] ? lanes.get(cell) : undefined));
    return cells.flatMap((cell, k): WayPoint[] => {
      const turns = cells[k + 1] - cell !== cell - cells[k - 1], line = lane[k];
      if (line && k >= first && (turns || k === first || !lane[k - 1] || !lane[k + 1])) return [{ x: line.x, z: line.z, near: ON_LANE }];
      return line || !k || !turns ? [] : [{ x: this.toWorldX(Math.floor(cell / this.dim)), z: this.toWorldZ(cell % this.dim) }];
    });
  }

  /** Whether one can go slantwise from an open cell to another between these two, which are both blocked. No part of an open
   *  cell is within AGENT_RADIUS of a wall, and so neither is the corner in which the two open ones meet. But there may be water
   *  up to it, or a bench as good as. */
  private isBetween(one: number, other: number): boolean {
    return !!this.blocked[one] && !!this.blocked[other] && !this.close[one] && !this.close[other];
  }

  /**
   * The mask a wide walker plans on (findPath's `wide`; today the merchant, who leads his cart and team, two horses
   * abreast, 2.8 m across, along his own track: Merchant.tsx): every cell the grid blocks, and every cell within
   * AGENT_RADIUS of a tree or a rock — which the grid does not hold, and every other walker steers round
   * (nav/steering.ts), but a team must not be seen passing through a tree — and then every cell next to one of those, the
   * eight round it. The centre of a cell it leaves open is then at least a whole cell further from anything than the grid
   * keeps a walker: 2.05 m or more from a box (a cell is blocked when any of it comes within AGENT_RADIUS of one, and it
   * is a metre across). Water and the terrain the walkers keep off are grown the same cell. Made when first asked for,
   * and again once the grid has been rebuilt or a tree or a rock has gone or come.
   */
  private wideMask(): Uint8Array {
    const standing = standingSolids(this.region);
    if (this.wide && this.wide.from === this.blocked && this.wide.standing === standing) return this.wide.mask;
    const dim = this.dim;
    const near = this.blocked.slice();
    for (const s of standing) this.stampRound(near, s);
    // grown by a cell: along each column (index i * dim + j: j runs along z), then along each row
    const cols = new Uint8Array(dim * dim);
    for (let i = 0; i < dim; i++) {
      for (let j = 0; j < dim; j++) {
        const k = i * dim + j;
        if (near[k] || (j > 0 && near[k - 1]) || (j < dim - 1 && near[k + 1])) cols[k] = 1;
      }
    }
    const mask = new Uint8Array(dim * dim);
    for (let i = 0; i < dim; i++) {
      for (let j = 0; j < dim; j++) {
        const k = i * dim + j;
        if (cols[k] || (i > 0 && cols[k - dim]) || (i < dim - 1 && cols[k + dim])) mask[k] = 1;
      }
    }
    this.wide = { from: this.blocked, standing, mask };
    return mask;
  }

  /** The cells that anything `ex` and `ez` metres to either side of (x, z) could come within AGENT_RADIUS of, each with where
   *  its middle is from there. */
  private forCellsBy(x: number, z: number, ex: number, ez: number, cb: (cell: number, dx: number, dz: number) => void): void {
    const i0 = Math.max(0, this.toCellX(x - ex - AGENT_RADIUS)), i1 = Math.min(this.dim - 1, this.toCellX(x + ex + AGENT_RADIUS));
    const j0 = Math.max(0, this.toCellZ(z - ez - AGENT_RADIUS)), j1 = Math.min(this.dim - 1, this.toCellZ(z + ez + AGENT_RADIUS));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) cb(this.idx(i, j), this.toWorldX(i) - x, this.toWorldZ(j) - z);
    }
  }

  /** Block every cell that comes within AGENT_RADIUS of a box of `s` which meets the band that whoever walks there takes up:
   *  by the gap between the box and the cell's square along each of the four axes they could be told apart on (the cell's
   *  two and the box's own two), the largest of them. The walkers' band stands on the ground of the cell: at home, and in
   *  the Crypt, that is 0; at a destination it lies metres up, and while its ground is not laid yet it is taken to be where
   *  the thing itself stands. */
  private stampSolid({ x, y, z, cos, sin, shape, goneRound }: Solid, ground: Float32Array | null, mask = this.blocked): void {
    const low = goneRound ? 0 : WALK_LOW, h = this.cellSize / 2, ax = Math.abs(cos), az = Math.abs(sin), level = this.mode === 'window' ? y : 0;
    for (const [x0, y0, z0, x1, y1, z1] of shape.blocks) {
      if (!ground && (y + y1 - level <= low || y + y0 - level >= WALK_HIGH)) continue;
      const u = (x0 + x1) / 2, v = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
      const ex = hx * ax + hz * az, ez = hx * az + hz * ax;
      this.forCellsBy(x + u * cos + v * sin, z - u * sin + v * cos, ex, ez, (cell, dx, dz) => {
        if (ground && (y + y1 - ground[cell] <= low || y + y0 - ground[cell] >= WALK_HIGH)) return;
        const gapU = Math.abs(dx * cos - dz * sin) - h * (ax + az) - hx, gapV = Math.abs(dx * sin + dz * cos) - h * (ax + az) - hz;
        const off = y + y1 - (ground ? ground[cell] : level) <= WALK_LOW ? BY_A_BENCH : AGENT_RADIUS;
        if (Math.max(Math.abs(dx) - h - ex, Math.abs(dz) - h - ez, gapU, gapV) > off) return;
        mask[cell] = 1;
        if (off < AGENT_RADIUS) this.close[cell] = 1;
      });
    }
  }

  /** ...and in `mask` every cell that comes as near to a tree or a rock */
  private stampRound(mask: Uint8Array, { x, z, r }: Round): void {
    const h = this.cellSize / 2;
    this.forCellsBy(x, z, r, r, (cell, dx, dz) => {
      if (Math.hypot(Math.max(0, Math.abs(dx) - h), Math.max(0, Math.abs(dz) - h)) <= r + AGENT_RADIUS) mask[cell] = 1;
    });
  }

  /** The cells by the trees and rocks, too near to them to walk there: two of these that stand close together, or one that stands
   *  close to a wall, leave no open cell in between. They are not blocked, for a gatherer works in one, but a way leads through
   *  them only where any other is much longer (SQUEEZE), the more so the nearer they are (0 to 1), and whoever walks there is steered round the tree (steering.ts). Made
   *  when first asked for, and again once one of them has gone or come. */
  private besideRounds(): Float32Array {
    const standing = standingSolids(this.region);
    if (this.rough?.standing === standing && this.rough.x === this.originX && this.rough.z === this.originZ) return this.rough.mask;
    const mask = new Float32Array(this.dim * this.dim);
    for (const { x, z, r } of standing) {
      this.forCellsBy(x, z, r, r, (cell, dx, dz) => {
        mask[cell] = Math.max(mask[cell], Math.min(1, (r - Math.hypot(dx, dz)) / AGENT_RADIUS + 1));
      });
    }
    this.rough = { standing, x: this.originX, z: this.originZ, mask };
    return mask;
  }

  /** Nearest open cell of `blocked` (the grid's own mask unless another is
   *  given) to (i, j), searched outward to `maxRadius` cells — so
   *  a walker that has been shoved inside geometry can still find its way
   *  back out. `findPath` uses the default (matches the original module's
   *  hardcoded r<=6); `nearestWalkable` exposes the radius to its caller. */
  private nearestOpenCell(
    i: number, j: number, maxRadius = NEAR_BY, blocked = this.blocked, suits: (i: number, j: number) => boolean = () => true,
  ): [number, number] | null {
    if (i >= 0 && j >= 0 && i < this.dim && j < this.dim && !blocked[this.idx(i, j)]) return [i, j];
    for (let r = 1; r <= maxRadius; r++) {
      for (let di = -r; di <= r; di++) {
        for (let dj = -r; dj <= r; dj++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const a = i + di;
          const b = j + dj;
          if (a < 0 || b < 0 || a >= this.dim || b >= this.dim) continue;
          if (!blocked[this.idx(a, b)] && suits(a, b)) return [a, b];
        }
      }
    }
    return null;
  }

  /** Whether somebody is on the last bit of their way, which goes over no open cell any more: from the cell that it led to
   *  (cellToGoBy) straight in to a spot by a bed or a store. A way planned from there would lead them out again first. */
  private isOnLastBit(sx: number, sz: number, gx: number, gz: number): boolean {
    const si = this.toCellX(sx), sj = this.toCellZ(sz), gi = this.toCellX(gx), gj = this.toCellZ(gz), cells = Math.max(Math.abs(si - gi), Math.abs(sj - gj));
    if (cells > NEAR_BY || !this.blocked[this.idx(si, sj)] || !this.blocked[this.idx(gi, gj)]) return false;
    // (nobody wades to it, nor climbs)
    let height = this.heights?.[this.idx(si, sj)] ?? 0, lowest = height, highest = height;
    for (let k = 0; k <= 2 * cells; k++) {
      const part = cells && k / (2 * cells), x = sx + (gx - sx) * part, z = sz + (gz - sz) * part, cell = this.idx(this.toCellX(x), this.toCellZ(z));
      const was = height;
      height = this.heights?.[cell] ?? 0;
      if (this.rock?.[cell] || terrainBlocks(x, z, this.region) || Math.abs(height - was) > this.maxStep) return false;
      lowest = Math.min(lowest, height);
      highest = Math.max(highest, height);
    }
    // on a slope a fence may stand lower than the spot, and a wall higher: neither is a step there, or a bridge to go under
    const body = { r: AS_WIDE, low: lowest + WALK_LOW, high: highest + WALK_HIGH };
    return barredAt(this.solidsNear(gx, gz), gx, gz, sx - gx, sz - gz, body) === Infinity && !this.overBenches(gx, gz, sx, sz);
  }

  /** what is solid within the few cells round a spot */
  private solidsNear(x: number, z: number): Solid[] {
    return within(this.builtFrom?.solids ?? [], x, z, (NEAR_BY + 1) * Math.SQRT2 * this.cellSize);
  }

  /** The cell that a way from a spot, or to it, begins or ends in: its own if that is open, and else the nearest open one that
   *  is on the same side of whatever stands there: one comes from it straight to the spot, through nothing but what the spot
   *  itself is in (a store, a bed). If there is none, the first that one gets to round the corners of the nook that the spot is
   *  in, such as a stall of the stable. Null if there is none either: the nook is shut off on all sides. */
  private cellToGoBy(x: number, z: number, blocked = this.blocked): GoBy | null {
    const i = this.toCellX(x), j = this.toCellZ(z);
    if (!blocked[this.idx(i, j)]) return { cell: [i, j], corners: [] };
    const key = `${x} ${z}`, known = blocked === this.blocked ? this.besides.get(key) : undefined;
    if (known !== undefined) return known;
    const ground = this.mode === 'window' ? groundYIn(this.region, x, z) : 0, body = { r: SLIM, low: ground + WALK_LOW, high: ground + WALK_HIGH };
    const near = this.solidsNear(x, z);
    const straight = this.nearestOpenCell(i, j, NEAR_BY, blocked, (a, b) => {
      const ax = this.toWorldX(a), bz = this.toWorldZ(b);
      return barredAt(near, x, z, ax - x, bz - z, body) === Infinity && !this.overBenches(x, z, ax, bz);
    });
    const by = straight ? { cell: straight, corners: [] } : this.cellRoundCorners(x, z, near, body, blocked);
    if (blocked === this.blocked) {
      if (this.besides.size >= SPOTS_KEPT) this.besides.clear();
      this.besides.set(key, by);
    }
    return by;
  }

  /** The open cell that somebody comes to first who goes out of the nook round (x, z), step by step wherever there is room, and
   *  the corners he goes round on his way in from there. */
  private cellRoundCorners(x: number, z: number, near: readonly Solid[], body: Body, blocked: Uint8Array): GoBy | null {
    if (!roomFor(near, [], x, z, body)) return null;
    const reach = Math.round((NEAR_BY * this.cellSize) / STEP), wide = 2 * reach + 1, been = new Uint8Array(wide * wide);
    const steps: { x: number; z: number; u: number; v: number; from?: number }[] = [{ x, z, u: 0, v: 0 }];
    been[reach * wide + reach] = 1;
    for (let n = 0; n < steps.length; n++) {
      const at = steps[n], i = this.toCellX(at.x), j = this.toCellZ(at.z);
      if (!blocked[this.idx(i, j)]) {
        const corners: { x: number; z: number }[] = [];
        let last = { x: this.toWorldX(i), z: this.toWorldZ(j) };
        for (let to = at; to.from !== undefined; to = steps[to.from]) {
          const next = steps[to.from];
          if (barredAt(near, last.x, last.z, next.x - last.x, next.z - last.z, body) !== Infinity) corners.push(last = { x: to.x, z: to.z });
        }
        return { cell: [i, j], corners };
      }
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const u = at.u + du, v = at.v + dv, spot = (u + reach) * wide + v + reach;
        if (Math.max(Math.abs(u), Math.abs(v)) > reach || been[spot]) continue;
        been[spot] = 1;
        const next = { x: x + u * STEP, z: z + v * STEP, u, v, from: n };
        if (this.isGround(i, j, next.x, next.z) && roomFor(near, [], next.x, next.z, body) && !this.overBenches(at.x, at.z, next.x, next.z)) steps.push(next);
      }
    }
    return null;
  }

  /** Whether there is ground to step on to at (x, z) from cell (i, j): neither water, nor rock, nor too high or low. */
  private isGround(i: number, j: number, x: number, z: number): boolean {
    if (!this.inBounds(x, z) || terrainBlocks(x, z, this.region)) return false;
    const cell = this.idx(this.toCellX(x), this.toCellZ(z));
    return !this.rock?.[cell] && (!this.heights || Math.abs(this.heights[cell] - this.heights[this.idx(i, j)]) <= this.maxStep);
  }

  /** Whether a spot is in a nook that no way leads into or out of, so small that no cell of the grid is open in it. */
  isShutAway(x: number, z: number): boolean {
    return this.inBounds(x, z) && !this.cellToGoBy(x, z);
  }

  /** Nearest walkable world point to (x, z), searched outward cell by cell
   *  up to `maxRadius` cells, or null if nothing within range is open. Not
   *  wired up anywhere yet — iteration 2.9 (anchor resolution) is the first
   *  real caller; exposed now since it is a direct rename/expose of the
   *  private search this class already needed for `findPath` itself. */
  nearestWalkable(x: number, z: number, maxRadius = 6, _layer = 0): { x: number; z: number } | null {
    const found = this.nearestOpenCell(this.toCellX(x), this.toCellZ(z), maxRadius);
    return found ? { x: this.toWorldX(found[0]), z: this.toWorldZ(found[1]) } : null;
  }

  /** First touch of `i` in the current search: stamp it and give it fresh
   *  g/f/came/heapPos values. A no-op on every subsequent touch this search.
   *  heapPos = -1 means "not currently in the heap" — Int32Array defaults
   *  every entry to 0, which is a valid heap POSITION, so "not in the heap"
   *  needs its own explicit sentinel rather than relying on the zero-value
   *  default the way gScore/fScore can rely on Infinity-via-fresh-touch. */
  private touch(i: number): void {
    if (this.stamp[i] === this.searchId) return;
    this.stamp[i] = this.searchId;
    this.gScore[i] = Infinity;
    this.fScore[i] = Infinity;
    this.cameFrom[i] = -1;
    this.heapPos[i] = -1;
  }

  // Binary min-heap on fScore, with an index map (heapPos) for O(log n)
  // decrease-key. No explicit closed-set: a cell is only ever in the heap
  // once (fresh push OR decrease-key, never both), and the existing
  // `tentative >= gScore[n]` dominance check already rejects any worse
  // re-relaxation of an already-finalized cell — the same guarantee a
  // closed-set would provide, without a fourth array to maintain.
  private heapSiftUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.fScore[this.heap[parent]] <= this.fScore[this.heap[i]]) return;
      const tmp = this.heap[parent]; this.heap[parent] = this.heap[i]; this.heap[i] = tmp;
      this.heapPos[this.heap[parent]] = parent;
      this.heapPos[this.heap[i]] = i;
      i = parent;
    }
  }

  private heapSiftDown(size: number, i: number): void {
    for (;;) {
      const l = i * 2 + 1;
      const r = i * 2 + 2;
      let smallest = i;
      if (l < size && this.fScore[this.heap[l]] < this.fScore[this.heap[smallest]]) smallest = l;
      if (r < size && this.fScore[this.heap[r]] < this.fScore[this.heap[smallest]]) smallest = r;
      if (smallest === i) return;
      const tmp = this.heap[smallest]; this.heap[smallest] = this.heap[i]; this.heap[i] = tmp;
      this.heapPos[this.heap[smallest]] = smallest;
      this.heapPos[this.heap[i]] = i;
      i = smallest;
    }
  }

  /** Fresh push (cell not currently in the heap) — appends and sifts up. */
  private heapPush(size: number, cell: number): number {
    this.heap[size] = cell;
    this.heapPos[cell] = size;
    this.heapSiftUp(size);
    return size + 1;
  }

  /**
   * A* from one world point to another. Returns waypoints in world space
   * (already string-pulled to drop collinear runs), or null when there is no
   * route — a caller that gets null should fall back to steering straight,
   * which is what the old behaviour was everywhere.
   *
   * Path-chaining (window mode only): §2.0 specifies picking the window-edge
   * cell that minimises `travelled + straightLineRemainder` — evaluating
   * every boundary cell with its own search. That is roughly 4×halfExtent
   * separate A* runs per chained request, which is not a cost this function
   * should pay. Clamping the target into the window (leaving the target's
   * DIRECTION from the start point intact, just capped at the edge) reaches
   * the same practical outcome — a path that uses the window's full extent,
   * heading the right way, re-requested as the window recentres — for the
   * cost of the one search this function already runs. A fixed-mode grid
   * keeps the original behaviour exactly: an out-of-bounds target is simply
   * unreachable, same as before this iteration.
   *
   * `wide`: a way for a wide walker — the merchant, leading his team
   * (Merchant.tsx) — found on wideMask's cells, a cell further from anything
   * than an ordinary way and round the trees and rocks, which the grid does
   * not hold; where there is no such way, the ordinary one, so that he never
   * walks straight on through a wall instead.
   */
  findPath(
    sx: number, sz: number, tx: number, tz: number, maxNodes = SEARCHED / this.cellSize ** 2, _layer = 0, wide = false,
  ): { x: number; z: number }[] | null {
    this.ensureHeights();
    this.ensureRoadMask();
    if (!this.inBounds(sx, sz)) return null;
    let gx = tx, gz = tz;
    if (!this.inBounds(tx, tz)) {
      if (this.mode !== 'window') return null;
      const clamped = this.clampToBounds(tx, tz);
      gx = clamped.x;
      gz = clamped.z;
    }
    return (wide ? this.search(sx, sz, gx, gz, maxNodes, this.wideMask()) : null)
      ?? this.search(sx, sz, gx, gz, maxNodes, this.blocked, true) ?? this.search(sx, sz, gx, gz, maxNodes, this.blocked);
  }

  /** Whether one of the player's own people is on the way through a narrow opening here: findPath would take them out of it by the
   *  nearest open cell, past the jamb, and so findOwnWay is the one to ask. */
  isInNarrow(x: number, z: number): boolean {
    if (!this.inBounds(x, z)) return false;
    const cell = this.idx(this.toCellX(x), this.toCellZ(z));
    return this.blocked[cell] === 1 && this.ownWays().lanes.has(cell);
  }

  /** A way for one of the player's own people, where findPath has none for everybody: however long it is, and through his gates and
   *  doors, be they open or shut (ownWays). Null if there is none for them either. */
  findOwnWay(sx: number, sz: number, tx: number, tz: number): WayPoint[] | null {
    this.ensureHeights();
    if (!this.inBounds(sx, sz)) return null;
    const { x: gx, z: gz } = this.inBounds(tx, tz) ? { x: tx, z: tz } : this.clampToBounds(tx, tz), all = this.dim * this.dim;
    if (!this.isInNarrow(sx, sz) && this.reachable(sx, sz, gx, gz)) return this.search(sx, sz, gx, gz, all, this.blocked);
    const ways = this.ownWays();
    return this.search(sx, sz, gx, gz, all, ways.mask, false, ways);
  }

  /**
   * Whether there is any way at all from one world point to another — which findPath's null does not say: its search
   * gives up after `maxNodes` cells, so a long way round (a standing ring's, from far off, to its open gate) comes back
   * null as a sealed one does. True when both ends' cells (cellToGoBy, and a target out of a window's bounds brought
   * into them, as findPath takes it) lie in one region of the grid (regionOf): a search between them with no cap on it
   * is then sure of a way. No way leads into a nook that is too small for an open cell, or out of one.
   */
  reachable(sx: number, sz: number, tx: number, tz: number): boolean {
    this.ensureHeights();
    if (!this.inBounds(sx, sz)) return false;
    let gx = tx, gz = tz;
    if (!this.inBounds(tx, tz)) {
      if (this.mode !== 'window') return false;
      const clamped = this.clampToBounds(tx, tz);
      gx = clamped.x;
      gz = clamped.z;
    }
    const from = this.regionBy(sx, sz);
    return from !== -1 && from === this.regionBy(gx, gz);
  }

  /** Whether there is any way for one of the player's own people (findOwnWay). From where no open cell is at hand there is no telling, and
   *  it is taken for one. */
  ownReachable(sx: number, sz: number, tx: number, tz: number): boolean {
    if (this.reachable(sx, sz, tx, tz)) return true;
    if (!this.inBounds(sx, sz) || !this.inBounds(tx, tz)) return false;
    const ways = this.ownWays(), of = (ways.of ??= this.regionsOf(ways.mask));
    const [from, to] = [this.cellToGoBy(sx, sz, ways.mask)?.cell, this.cellToGoBy(tx, tz, ways.mask)?.cell].map((cell) => cell && this.regionAt(of, this.idx(cell[0], cell[1])));
    return to !== undefined && (from === undefined || from === to);
  }

  /** what the grid was made from: another object each time it is made anew */
  get made(): object { return this.blocked; }

  /** How much ground there is to go about on from a spot: how many cells one gets to. None from a nook that is shut off. */
  landFrom(x: number, z: number): number {
    const region = this.regionBy(x, z), regions = this.regions;
    if (region === -1 || !regions) return 0;
    if (!regions.cells) {
      regions.cells = new Int32Array(regions.of.length);
      for (let i = 0; i < regions.of.length; i++) if (!regions.from[i]) regions.cells[this.regionAt(regions.of, i)]++;
    }
    return regions.cells[region];
  }

  /** Which region of the grid (regionOf) one gets about in from a spot: a number that is the same for all of them until the
   *  grid is made anew. -1 for a spot in a nook too small for an open cell, or out of bounds. */
  regionBy(x: number, z: number): number {
    const cell = this.inBounds(x, z) && this.cellToGoBy(x, z)?.cell;
    return cell ? this.regionAt(this.regionOf(), this.idx(cell[0], cell[1])) : -1;
  }

  /**
   * The grid's regions — the cells a walker can get between, by the steps search takes: to any of the eight round a
   * cell, diagonally between two open ones or between two blocked ones (isBetween), and not up or down more than maxStep — as a forest: each cell points
   * at another of its region, and the one that points at itself names it (regionAt follows them). One pass over the
   * grid, each open cell joined to the open ones before it, made when first asked for and again once the grid has been
   * rebuilt or its heights read anew. (With no heights a diagonal step between two open cells need not
   * be joined: the two straight steps round it do that already.)
   */
  private regionOf(): Int32Array {
    if (this.regions && this.regions.from === this.blocked && this.regions.heights === this.heights) return this.regions.of;
    const of = this.regionsOf(this.blocked);
    this.regions = { from: this.blocked, heights: this.heights, of };
    return of;
  }
  private regionsOf(blocked: Uint8Array): Int32Array {
    const { dim, heights } = this;
    const of = new Int32Array(dim * dim);
    const join = (a: number, b: number) => {
      if (heights && Math.abs(heights[a] - heights[b]) > this.maxStep) return;
      const ra = this.regionAt(of, a);
      const rb = this.regionAt(of, b);
      if (ra !== rb) of[ra] = rb;
    };
    for (let i = 0; i < dim; i++) {
      for (let j = 0; j < dim; j++) {
        const c = i * dim + j;
        of[c] = c;
        if (blocked[c]) continue;
        const west = i > 0 && !blocked[c - dim];
        const north = j > 0 && !blocked[c - 1];
        if (west) join(c, c - dim);
        if (north) join(c, c - 1);
        if (i > 0 && j > 0 && !blocked[c - dim - 1] && this.isBetween(c - dim, c - 1)) join(c, c - dim - 1);
        if (i > 0 && j < dim - 1 && !blocked[c - dim + 1] && this.isBetween(c - dim, c + 1)) join(c, c - dim + 1);
        if (!heights || !west) continue;
        if (north && !blocked[c - dim - 1]) join(c, c - dim - 1);
        if (j < dim - 1 && !blocked[c + 1] && !blocked[c - dim + 1]) join(c, c - dim + 1);
      }
    }
    return of;
  }

  /** The cell that names `cell`'s region in regionOf's forest (the pointers it follows shortened as it goes). */
  private regionAt(of: Int32Array, cell: number): number {
    while (of[cell] !== cell) {
      of[cell] = of[of[cell]];
      cell = of[cell];
    }
    return cell;
  }

  /** findPath's A*, from (sx, sz) to (gx, gz) — both in bounds — over the cells `blocked` leaves open; `past`: past
   *  the trees and rocks, where there is a way that is not much longer (besideRounds). */
  private search(
    sx: number, sz: number, gx: number, gz: number, maxNodes: number, blocked: Uint8Array, past = false, own?: OwnWays,
  ): WayPoint[] | null {
    // (out of a nook, or into one, as far as the way goes outside of it)
    const by = (x: number, z: number) => this.nearestOpenCell(this.toCellX(x), this.toCellZ(z), NEAR_BY, blocked);
    const out = this.cellToGoBy(sx, sz, blocked), into = this.cellToGoBy(gx, gz, blocked), corners = into?.corners ?? [];
    const start = out ? out.cell : by(sx, sz), goal = into ? into.cell : by(gx, gz);
    if (!start || !goal) return null;
    const [si, sj] = start;
    const [gi, gj] = goal;
    if (blocked === this.blocked && this.isOnLastBit(sx, sz, gx, gz)) return [];
    if (si === gi && sj === gj) return [...corners];

    const rough = past ? this.besideRounds() : null;
    this.searchId++;
    let heapSize = 0;
    const h = (i: number, j: number) => {
      const dx = Math.abs(i - gi);
      const dz = Math.abs(j - gj);
      return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); // octile
    };

    const s = this.idx(si, sj);
    const goalIdx = this.idx(gi, gj);
    this.touch(s);
    this.gScore[s] = 0;
    this.fScore[s] = h(si, sj);
    heapSize = this.heapPush(heapSize, s);
    let visited = 0;

    while (heapSize > 0) {
      const cur = this.heap[0];
      heapSize--;
      this.heapPos[cur] = -1;
      // when the heap has just emptied, heap[0] is still `cur` in memory —
      // skip touching it again so the -1 just written is not immediately
      // clobbered back to a stale 0
      if (heapSize > 0) {
        this.heap[0] = this.heap[heapSize];
        this.heapPos[this.heap[0]] = 0;
        this.heapSiftDown(heapSize, 0);
      }

      if (cur === goalIdx) {
        const cells: [number, number][] = [];
        for (let n = cur; n !== -1; n = this.cameFrom[n]) cells.push([Math.floor(n / this.dim), n % this.dim]);
        cells.reverse();
        if (own) return [...this.byLanes(own, cells.map(([i, j]) => this.idx(i, j)), s === this.idx(this.toCellX(sx), this.toCellZ(sz))), ...corners];
        // drop the interior of straight runs: the follower only needs corners
        const way: { x: number; z: number }[] = [];
        for (let k = 1; k < cells.length; k++) {
          const prev = cells[k - 1];
          const at = cells[k];
          const next = cells[k + 1];
          if (next && (at[0] - prev[0]) === (next[0] - at[0]) && (at[1] - prev[1]) === (next[1] - at[1])) continue;
          way.push({ x: this.toWorldX(at[0]), z: this.toWorldZ(at[1]) });
        }
        return [...way, ...corners];
      }
      if (++visited > maxNodes) return null;
      const ci = Math.floor(cur / this.dim);
      const cj = cur % this.dim;
      for (const [di, dj, cost] of NEIGHBOURS) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= this.dim || nj >= this.dim) continue;
        const n = this.idx(ni, nj);
        if (blocked[n]) continue;
        // no cutting a corner diagonally past a blocked cell, but where the only way leads between two of them (a team is too
        // wide for that)
        let squeeze = rough && Math.max(Math.abs(ni - gi), Math.abs(nj - gj)) > AT_WORK ? SQUEEZE * rough[n] : 0;
        if (di && dj) {
          const one = this.idx(ci + di, cj), other = this.idx(ci, cj + dj);
          if (blocked[one] || blocked[other]) {
            if (blocked !== this.blocked || !this.isBetween(one, other)) continue;
            squeeze += SQUEEZE;
          }
        }
        // §2.3 maxStep: unlink a neighbour pair whose rasterized heights
        // differ by more than a walker can climb. this.heights is null for
        // fixed/home grids and for a window grid with no height data yet, so
        // this never fires there — exactly "skip step checks entirely."
        if (this.heights && Math.abs(this.heights[n] - this.heights[cur]) > this.maxStep) continue;
        this.touch(n);
        // Requested 2026-07-30: "use roads first, then grass" — a road cell
        // costs less to step onto, so a route that runs alongside or through
        // one is preferred over an equally-short line across open ground,
        // without being SO cheap that a walker detours far out of their way
        // chasing it. This makes the heuristic below mildly inadmissible
        // (h() assumes unit cost) in road-heavy stretches — accepted, same
        // as every other "good enough, not provably optimal" tradeoff this
        // search already makes (maxNodes cutoff, octile approximation).
        const stepCost = (this.roadMask && this.roadMask[n] ? cost * ROAD_STEP_MULT : cost) + squeeze;
        const tentative = this.gScore[cur] + stepCost;
        if (tentative >= this.gScore[n]) continue;
        this.cameFrom[n] = cur;
        this.gScore[n] = tentative;
        this.fScore[n] = tentative + h(ni, nj);
        if (this.heapPos[n] === -1) {
          heapSize = this.heapPush(heapSize, n);
        } else {
          // already in the heap this search — f just decreased, so it can
          // only need to move up, never down (decrease-key)
          this.heapSiftUp(this.heapPos[n]);
        }
      }
    }
    return null;
  }
}
