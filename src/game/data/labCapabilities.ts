'use client';
// The rig lab's classification of what each extracted asset actually is,
// loaded from public/assets/rigs/capabilities.json — built by
// scripts/prepare-assets.mjs out of the lab's PAK_ASSET_CAPABILITIES.json
// (all 264 PAK warehouse assets, base layer) overlaid with
// PAK_CAPABILITY_OVERRIDES.json (86 hand-curated, human-VERIFIED entries,
// always winning — see `seedSource` below to tell which is which for a
// given id).
//
// Before this, every one of these facts was hardcoded per-buildable in
// data/buildables.ts (or simply guessed): whether you can stand on a piece,
// whether it's destructible, whether a prop is a barrel that blows up walls.
// The lab answered all of it once, by hand, against the real meshes — so we
// look it up. (What a siege engine is, and what it can do, is read from the
// original's own files instead: data/engines.ts.)
//
// Loading is async (one 64 KB fetch) but every consumer wants a synchronous
// answer mid-frame, so the module keeps a warm snapshot and every accessor
// degrades to a sensible default until it lands. Nothing here is load-bearing
// for correctness on frame 1 — worst case a piece reads as non-destructible
// for a few hundred ms during startup.

type LabKind = 'minifig' | 'wall' | 'mount' | 'explosive' | 'vehicle' | 'scenery';

interface LabInteraction {
  isMovable?: boolean;
  isRotatable?: boolean;
  isDeletable?: boolean;
  isDestructible?: boolean;
  isPaintable?: boolean;
  isDriveable?: boolean;
  isSelectable?: boolean;
  canGrab?: boolean;
  canWear?: boolean;
  canSeat?: boolean;
  canStandOn?: boolean;
  canFire?: boolean;
  /** Wave 34 (G6.2) · the springboard prop oc6096b5's own flag */
  canLaunch?: boolean;
}

interface LabWallTraits {
  structureKind?: string;
  wallRole?: 'corner' | 'straight' | 'tower' | 'gate_flank' | string;
  canStandOn?: boolean;
  canConnectAsWall?: boolean;
  /** the lab's own flags on oc6096-5: a piece you climb, and one you can pick
   *  up and re-lean somewhere else (Wave 8 — see labIsLadder) */
  isLadder?: boolean;
  isMovableLadder?: boolean;
  isDestructible?: boolean;
  hasHole?: boolean;
  isRuined?: boolean;
  needsRepair?: boolean;
  /** 1 = intact … N = rubble, within a piece's own destruction chain */
  destructionPhase?: number;
  destructionPhaseCount?: number;
  // Wave 34 (G6.2) · the skeleton-display prop oc6095-1 and the springboard
  // oc6096b5, promoted from static decoration to real interactables.
  hasSkeleton?: boolean;
  hasStandSpot?: boolean;
  hasFlags?: boolean;
  hasFlames?: boolean;
  hasSpringboard?: boolean;
  /** the lab itself isn't sure which part is the actual launch mechanism on
   *  oc6096b5 — the player-jump-boost interaction sidesteps this by never
   *  needing to identify or animate a specific launching part */
  launchPartUncertain?: boolean;
  rigScope?: string;
}

interface LabMinifigTraits {
  isMountable?: boolean;
  defaultMountId?: string;
  laterality?: string;
  equipKind?: string;
  canGrab?: boolean;
  canWear?: boolean;
  equipmentSummary?: Record<string, boolean>;
}

interface LabExplosiveTraits {
  isExplosive?: boolean;
  damagesWalls?: boolean;
  damagesVehicles?: boolean;
  triggerKind?: 'manual' | 'fuse' | 'impact' | string;
}

interface LabMountTraits {
  isMount?: boolean;
  mountFamily?: 'horse' | 'dragon' | 'chest_team' | string;
  faction?: string;
  canSeat?: boolean;
  color?: string;
}

interface LabSceneryTraits {
  canStandOn?: boolean;
  isAnimal?: boolean;
  animalKind?: string;
  isDestructible?: boolean;
}

interface LabCapability {
  kind: LabKind | null;
  displayName: string;
  rigClass: string | null;
  rigStatus: string | null;
  traits: {
    wall?: LabWallTraits;
    minifig?: LabMinifigTraits;
    explosive?: LabExplosiveTraits;
    mount?: LabMountTraits;
    scenery?: LabSceneryTraits;
  };
  interaction: LabInteraction;
  /** named attach points; values are mesh names, `bone:<name>` or `empty:<name>` */
  sockets: Record<string, string>;
  /** requested 2026-08-03: 'verified' for the 86 hand-curated overrides,
   *  'auto' for the wider auto-seeded pool from PAK_ASSET_CAPABILITIES.json
   *  — absent on data written before this field existed. Not read by any
   *  predicate below; a hint for UI/tooling that wants to flag unverified
   *  data rather than trust it at the same confidence as a reviewed entry. */
  seedSource?: 'auto' | 'verified';
}

let warm: Record<string, LabCapability> = {};
let promise: Promise<Record<string, LabCapability>> | null = null;

function loadCapabilities(): Promise<Record<string, LabCapability>> {
  if (!promise) {
    promise = fetch('/assets/rigs/capabilities.json')
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: Record<string, LabCapability>) => {
        warm = d;
        return d;
      })
      .catch(() => ({}));
  }
  return promise;
}
// start the fetch as soon as anything imports this module
if (typeof window !== 'undefined') loadCapabilities();

export function capOf(assetId: string | undefined | null): LabCapability | null {
  if (!assetId) return null;
  return warm[assetId] ?? null;
}

// ---- convenience predicates, each with the pre-lab default as fallback ----

export function labCanStandOn(assetId: string | undefined, fallback = true): boolean {
  const c = capOf(assetId);
  if (!c) return fallback;
  return c.interaction.canStandOn ?? c.traits.wall?.canStandOn ?? c.traits.scenery?.canStandOn ?? fallback;
}

/** a prop the rig lab found a real launch mechanism on (oc6096b5's
 *  springboard) — any future piece the lab charts the same way lights up
 *  automatically, without a per-id branch. */
export function labCanLaunch(assetId: string | undefined): boolean {
  return !!capOf(assetId)?.interaction.canLaunch;
}

export function labCanConnectAsWall(assetId: string | undefined): boolean {
  return capOf(assetId)?.traits.wall?.canConnectAsWall ?? false;
}

/**
 * The straight-wall destruction chain, derived from the lab's own
 * `destructionPhase` / `destructionPhaseCount` rather than hardcoded.
 * mc009 is charted as phase 2 of 3 ("damaged (hole)") and mc010 as phase 3
 * ("ruined (last phase)"); any straight wall with no phase of its own is the
 * intact phase 1 that feeds into them. That matters because the old
 * hardcoded ladder only degraded mc006 — mc007 (the main Castle Wall in the
 * Walls tab) and mc008 shrugged off sieges without ever showing a scratch.
 */
let chainCache: string[] | null = null;
function straightChain(): string[] {
  if (chainCache) return chainCache;
  const phased: { id: string; phase: number }[] = [];
  for (const [id, c] of Object.entries(warm)) {
    const w = c.traits.wall;
    if (!w || w.structureKind !== 'wall_straight') continue;
    if (w.destructionPhase) phased.push({ id, phase: w.destructionPhase });
  }
  phased.sort((a, b) => a.phase - b.phase);
  chainCache = phased.map((p) => p.id);
  return chainCache;
}

/** what a damaged wall should turn into at this HP fraction, or null if the
 *  lab charted no destruction chain for it (most pieces) */
export function labDamagedForm(assetId: string | undefined, hpFrac: number): string | null {
  const w = capOf(assetId)?.traits.wall;
  if (!w || w.structureKind !== 'wall_straight') return null;
  const chain = straightChain();
  if (!chain.length) return null;
  const count = w.destructionPhaseCount ?? chain.length + 1;
  const current = w.destructionPhase ?? 1;
  // even split across the chain: with 3 phases, phase 2 at <2/3 HP, 3 at <1/3
  let target = 1;
  for (let p = count; p >= 2; p--) {
    if (hpFrac < (count - p + 1) / count) { target = p; break; }
  }
  if (target <= current) return null; // never un-break a wall
  const next = chain.find((id) => capOf(id)?.traits.wall?.destructionPhase === target);
  return next && next !== assetId ? next : null;
}

/** Wave 68 (G-05) · the intact phase 1 of the chain: the wall mc009 and mc010 are the broken forms of. The lab charts
 *  phases 2 and 3 only, so phase 1 is named here — mc006, the plain wall whose mold they are (byte for byte its raw
 *  size, and the one wall the old hardcoded ladder broke: mc006 → mc009 → mc010). */
const CHAIN_INTACT = 'mc006';

/** what a broken wall was before it broke: phase 1 of the straight chain for a damaged phase (mc009, mc010), else
 *  null. Only a save from before PlacedBuilding.baseType needs it — the damage phases overwrite a wall's type, and
 *  labDamagedForm never un-breaks. */
export function labIntactForm(assetId: string | undefined): string | null {
  const phase = capOf(assetId)?.traits.wall?.destructionPhase ?? 1;
  if (phase < 2 || !straightChain().includes(assetId!)) return null;
  return capOf(CHAIN_INTACT)?.traits.wall?.structureKind === 'wall_straight' ? CHAIN_INTACT : null;
}

/** A corner piece. Corners are bi-directional by nature — they turn a run
 *  either way — so a facing arrow on one is noise at best and misleading at
 *  worst. The lab labels them (`traits.wall.wallRole`), so this stays data
 *  driven rather than a hardcoded id list. */
export function labIsCorner(assetId: string | undefined): boolean {
  const role = capOf(assetId)?.traits.wall?.wallRole;
  return role === 'corner' || role === 'corner_connectable';
}

/** A piece you CLIMB (`traits.wall.isLadder`). Wave 8's Siege Stair is the
 *  one asset carrying it, but the interact never names that id — a second
 *  ladder mesh promoted out of the generic catalog would light up for free. */
export function labIsLadder(assetId: string | undefined): boolean {
  return !!capOf(assetId)?.traits.wall?.isLadder;
}

/** a charge that goes off and damages what's around it */
export function labIsExplosive(assetId: string | undefined): boolean {
  return !!capOf(assetId)?.traits.explosive?.isExplosive;
}

export function labExplosive(assetId: string | undefined): LabExplosiveTraits | null {
  return capOf(assetId)?.traits.explosive ?? null;
}
