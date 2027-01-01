// World-scoped types: buildings, resource/cultivated ground, water features,
// settlements/caravans, blueprints, and the traveling merchant's market
// state. Split out of the former monolithic game/types.ts (CLN-08).
//
// `RectSection` and `MarketEntry` are DEFINED here rather than in
// data/grounds.ts / data/trade.ts, which is a real move, not just a file
// split: those two data modules previously owned the canonical shape and
// game/types.ts imported it back — the actual edge in the reported 6-file
// cycle (data/grounds.ts -> data/buildables.ts -> game/types.ts, closed by
// game/types.ts -> data/grounds.ts). Every existing consumer of either type
// keeps importing it from '@/game/data/grounds' / '@/game/data/trade' —
// those files now `import type` from here and re-export, so zero call sites
// outside this split had to change.
import type { MarkName } from '@/lib/marks';
import type { Strength } from '../chess/opponent';
import type { Side } from '../chess/position';
import type { RiddleId } from '../wilds/field/riddles';
import type { Stone } from '../crafting/jewels';
import type { Build } from '../data/builds';
import type { EnemyKind } from '../data/enemies';
import type { Size } from '../data/modelSizes';
import type { ItemId } from './core';

/**
 * Empire arc, Wave 5 · the rectangle a resource cluster seeds inside, split
 * out of `Ground` so a cultivated plot (`CultivatedPlot` below) is the same
 * shape without inheriting the deed ladder — a plot is worked because you
 * planted it, not because a tier bought it. Everything that reasons about the
 * rectangle (the scatter in gameStore's scatterNodesInRect, data/grounds.ts's
 * overlap assertions, Grounds.tsx's fence run) takes one of these, so grounds
 * and plots can never drift apart on geometry.
 */
export interface RectSection {
  /** what seeds here */
  kind: 'tree' | 'rock' | 'herb';
  /** rock sections can be plain stone or the iron variant */
  variant?: 'iron';
  /** centre, and half-extents — sections are RECTANGULAR pieces on the same
   *  grid the homestead builds on, not circles. A circle cannot be checked
   *  against a square build region without leaving slivers, and its edge cuts
   *  across build tiles so a node could seed on half a square. */
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  /** how many nodes seed inside it */
  count: number;
  /** may seed inside the pond's shore ring. Only the Home Grove sets this:
   *  it is deliberately pond-adjacent (its own flavour text is written around
   *  that walk) and some of its candidates genuinely fall in the ring the
   *  scatter otherwise keeps clear. Was a literal `g.id !== 'grove'` test
   *  inside seedNodes before the scatter became section-driven. */
  pondShore?: boolean;
}

export type { Size };

export interface Buildable {
  id: string;
  name: string;
  thumb?: string;     // asset thumbnail url
  mark?: MarkName;    // ...and what it is known by where it has none
  /** the original's models it is built of; without them it is no build yet (Richard's jail, a castle's foundation) */
  made?: Build;
  /** if it is one single model, the address of that: what the rig lab knows of a piece goes by it (catalog.ts's labAssetId) */
  model?: string;
  category: 'essentials' | 'defense' | 'bricks' | 'decor' | 'castle' | 'walls' | 'prefab' | 'siege';
  size: Size;
  snap: number;       // placement grid pitch in meters
  stackable: boolean; // may rest on top of other pieces / support pieces above
  cost: Partial<Record<ItemId, number>>;
  requiresUnlock?: string;
  station?: 'workbench' | 'forge' | 'campfire'; // marks placed object as a crafting station
  buildXp: number;
  /** Wave 29 · a hand-picked bill of real bricks.generated.json catalogue
   *  SKUs (each `qty` at that piece's own real cost) whose costs SUM EXACTLY
   *  to this buildable's own `cost` above — "2× Wall Section 2×5, 2× Tower
   *  Piece 2×2" instead of one generic family total. Display-only: `cost` is
   *  still the sole economy truth (canAfford/addItems/refunds/maxHpFor all
   *  read it unchanged), and only a handful of buildables have one so far —
   *  every ItemId a piece could ever cost by resource FAMILY has a real
   *  catalogue SKU (see brickResources.ts's BRICK_RESOURCES), but the
   *  catalogue itself never authored a SKU costed in `iron_bar`/`iron_ore`/
   *  `flowers`/`gold`, so a buildable priced in any of those has no exact
   *  bill and correctly falls back to the old one-canonical-brick-per-family
   *  display (see buildables.ts's `costBill`) rather than a guessed one. */
  pieces?: { id: string; qty: number }[];
  /** G-12b · pushed in front of the player (E: findTarget's push_cart, carts.ts): what its prompts call it, and
   *  whether it is a ram that batters what it is run into (siege.ts's ramCheck). The lab's own `canPush` cannot say
   *  which pieces push — it is the generic shape every vehicle is seeded with, the hitched carts' too — so the pieces
   *  that do are named here. Which end of them goes ahead: data/fronts.ts. One that nobody could look over or past is
   *  pushed at its rear right corner (`atCorner`), and so whoever pushes it sees where they go. */
  pushable?: { name: string; rams?: boolean; atCorner?: true };
  /** drawn along behind the player, or their horse (E: findTarget's hitch_cart, carts.ts) */
  hitches?: true;
  /** A run of castle wall. Its stone stands on the middle of the ground it takes up, and what hangs out over that, its walk
   *  and its battlement, lies to the one side (buildables/footprints.ts's standsAt): so any two of them meet, and one that
   *  is turned about stands on the same line. */
  onItsStone?: true;
  /** It burns: nobody goes over the flames, however low its stones are, so it is as solid as a box of its size. */
  burns?: true;
  /** Something leans on it that is not of its bricks: it is as solid as a box of its size, too. */
  hung?: true;
  /** So thin that another such piece may run through it, as two of them do at a corner (buildables/footprints.ts's
   *  crossing). */
  crosses?: true;
  /** it is water that something can be on or over, and this is such a thing (a ship, a bridge, a mill): they stand in one place */
  flows?: true;
  afloat?: true;
  /** It closes a gap in a ring of walls though it is none itself: walls meet it, and raiders who are shut out batter it
   *  (walls.ts's isRampart). */
  seals?: true;
  /** G-12b · the one destination this piece may be placed at (a challenge ground's id): the piece Richard's challenge
   *  there has the player raise or push, offered by the Build Bar and placeable there only (catalog.ts's
   *  `buildableHere`) — so it is no unlocked, cheaper copy of the Castle Wall or the Cannon at home */
  onlyAt?: string;
  /** G-13 · stood at its ground by Richard's challenge there (data/campaign.ts's CampaignScript.engines), never
   *  built: no Build Bar offers it and no placement lays one, and its shots cost no stone (siege.ts's fireEngine). Or a
   *  part of a castle that is no piece by itself, as its gatehouse is (data/keep.ts) */
  fixture?: boolean;
  /** Offered no more, for the game has that same thing as a piece of its own, which is earned. One that a save has stands,
   *  is moved and taken down as ever; no blueprint lays it. */
  retired?: true;
  /** Whoever walks goes round it, low as some of it is: they would climb over a bench with somebody on it (nav/grid.ts). The
   *  player steps up on it as on anything else. */
  goneRound?: true;
  /** one of your people sleeps here (game/beds.ts): in a bed of their own, or in a house that has one in it */
  sleeps?: true;
  /** G-14a · a jail: how many prisoners there is room for in it (whether it is one: catalog.ts's `isJail`) */
  jail?: number;
}

/** Wave 9 · which tool the aerial build view's left button is holding.
 *  Wave 12 added 'dig' — the same drag-a-rectangle gesture as 'demolish', but
 *  it cuts a waterway instead of taking pieces down (see WaterFeature). */
export type BuildTool = 'build' | 'demolish' | 'dig';

/** Wave 9 · an axis-aligned patch of ground in world metres, dragged out in
 *  build mode. Used by the area-demolish marquee; deliberately plain data so
 *  the drag (BuildController) and the confirmation (hud/build) can be in two
 *  different components without either owning the other. */
export interface BuildRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** something that lives in a specific instance (the homestead, or a
 *  settlement/claimed destination) via an optional `world` id — every
 *  per-instance system (villager recruitment, taxes, raid triggers, the
 *  builder/merchant/bed-seek passes, per-world labour) should filter through
 *  `isHome`/`inWorld` below rather than re-deriving the `?? null` comparison
 *  by hand at each call site. New in CLN-08 — existing call sites keep their
 *  own inline `(x.world ?? null) === ...` checks for now and can migrate to
 *  these incrementally; both read identically.
 *  Whoever looks for something by WHERE it is asks for the things of one
 *  world, `buildingsIn` (game/byWorld.ts) or `foesIn` (combat/enemyStore.ts):
 *  the worlds lie across one another in coordinates. */
export interface WorldScoped {
  world?: string | null;
}

/** true for a homestead-scoped entity (world absent/null) */
export function isHome(x: WorldScoped): boolean {
  return (x.world ?? null) === null;
}

/** true when `x` belongs to the given world/destination id (null/undefined
 *  both mean "the homestead", matching every existing `world?: string|null`
 *  field's own convention) */
export function inWorld(x: WorldScoped, world: string | null | undefined): boolean {
  return (x.world ?? null) === (world ?? null);
}

export interface PlacedBuilding extends WorldScoped {
  id: string;
  type: string;      // buildable id
  x: number;         // world position (grid-snapped)
  z: number;
  y?: number;        // base elevation (stacking); 0 / undefined = on the ground
  rot: 0 | 1 | 2 | 3; // quarter turns
  /** The piece's TRUE facing in radians, when it was set down off the quarter-turn lattice (freeform mode, a cart left where
   *  it was let go). Absent (every snapped piece) means `rot * PI/2` exactly.
   *
   *  It is how the piece stands, and what of it is solid stands so with it (buildables/footprints.ts's standsAt,
   *  game/solids.ts). A SECOND field, rather than `rot` widened to a plain number, since the ground a piece takes up is told
   *  in squares: every footprint/overlap test there is (evalPlacement, sizeFor's width/depth swap, walls.ts's attach
   *  points) goes by `rot`, the quarter turn next to it. */
  yaw?: number;
  /** Freeform mode: how many times as large as in the catalogue it is. Absent means 1. It is that large to the eye and to
   *  whoever walks into it, as with `yaw`; the ground it takes up is the catalogue's. */
  scale?: number;
  /** G-14b · given to the player, not paid for (Richard's Jail, raised where his Challenge VI marks it): raised, it earns
   *  no experience and counts for no tally; undone, pulled down or smashed, it gives nothing back. Absent on everything
   *  else. */
  gift?: boolean;
  /** G-16b · a copy of a home engine deployed at the siege of the band at this destination (game/strongholdSiege.ts):
   *  stood there free and finished (a `gift`), aimed at the gate by its `yaw`, reloading between shots (siege.ts) — never
   *  saved, picked up, moved or caught in a blueprint, and packed away as the siege ends. Absent on everything else. */
  siegeOf?: string;
  /** Phase 19 build-then-construct: 0..1 construction progress. Absent = 1
   *  (fully built), so every building from an older save just works. */
  built?: number;
  /** Wave 57 (F5): true while this entry is a dragon-fire ruin rather than a
   *  fresh construction site — both reuse the exact same `built<1` state
   *  (see damageBuilding's own leaveRuin branch), so this is the ONE extra
   *  bit that distinguishes "burned back down, rebuild for free" from
   *  "never finished yet". Cleared the moment constructBuilding brings
   *  `built` back to 1; absent/false for every ordinary construction site
   *  and every older save. */
  ruin?: boolean;
  /** Wave 68 (G-05) · the piece as it was placed, once siege damage has turned `type` into a damaged form (a castle
   *  wall breached to mc009, ruined to mc010): what a repair or a rebuild puts back, and whose cost and HP it is
   *  priced by. Written the first time the piece takes damage; absent on an undamaged piece and on every save from
   *  before it (repair.ts's buildingBase reads those). */
  baseType?: string;
  /** which instance this stands in — a claimed template-world plot's own
   *  destination id, or absent/null for the homestead. Every destination's
   *  real coordinates sit far apart in one shared space (see the
   *  instance-separation doctrine), so anything placed at a remote plot
   *  MUST carry this or it renders everywhere at once, including the sky
   *  above the homestead (buildings have no terrain to sit "inside" from a
   *  distant viewer's angle). Older saves (pre-field) implicitly mean home. */
  world?: string | null;
  /** Requested 2026-07-30: "beds... should be exclusively owned by one
   *  villager, no other npc can take their place." Meaningful only for
   *  what somebody `sleeps` in, a bed or a hut: the villager id who has
   *  claimed it (see `gameStore.claimBed`). Absent/null, or somebody who
   *  does not live in its world = free to claim. */
  owner?: string | null;
}

/** a piece counts as real (interactable, standable, functional) only once
 *  its construction finished — absent `built` means a pre-Phase-19 save */
export function isBuilt(b: PlacedBuilding): boolean {
  return (b.built ?? 1) >= 1;
}

/** What opens and shuts, and as what. The gates, the Barred Door and the Window stand open until somebody shuts them; those among
 *  the original's bricks (`gen_...`) are `shut` until somebody opens them, as all of them stood before they could be. */
const OPENS: Readonly<Record<string, { as: 'gate' | 'door' | 'window'; shut?: true }>> = {
  gate: { as: 'gate' }, lion_gate: { as: 'gate' }, door: { as: 'door' }, window: { as: 'window' },
  gen_12_l407100: { as: 'door', shut: true }, gen_14_l453201: { as: 'window', shut: true }, gen_16_l453202: { as: 'window', shut: true },
};
/** whether a piece is a gate, a door or a window; null for one that is none, and does not open */
export const opensAs = (type: string): 'gate' | 'door' | 'window' | null => OPENS[type]?.as ?? null;

/** A piece that is shut or stands open: shut it is in the way as a wall is, of whoever comes and of a look or a shot, and open
 *  it lets them through. All of them share one record (the store's `gateOpen`), and whoever has to do with such things (the
 *  player's collision, the nav grid, what raiders and rams go for, the ring of a fort) asks this and not for a gate, so that a
 *  new one reaches them all. (A window is no wall of a fort all the same, for it is too low: walls.ts's isRampart.) */
export function isDoorLike(type: string): boolean {
  return type in OPENS;
}

/** Whether a placed piece stands open, as it does at first or as it was left (OPENS); none does that cannot. */
export function standsOpen({ id, type }: Pick<PlacedBuilding, 'id' | 'type'>, gateOpen: Readonly<Record<string, boolean>>): boolean {
  return isDoorLike(type) && (gateOpen[id] ?? !OPENS[type].shut);
}

/** true for a homestead building (world absent/null) — every homestead-only
 *  system (villager recruitment, taxes, raid triggers, the builder/merchant/
 *  bed-seek passes) should filter through this so a remote claimed-plot
 *  structure never counts toward or interferes with home-only mechanics. */
export function isHomeBuilding(b: PlacedBuilding): boolean {
  return (b.world ?? null) === null;
}

export interface ResourceNodeState extends WorldScoped {
  id: string;
  kind: 'tree' | 'rock' | 'fishing' | 'herb';
  variant?: 'iron'; // iron-vein boulders guarantee ore
  model?: string;
  x: number;
  z: number;
  scale: number;
  yaw: number;
  hitsLeft: number;
  respawnAt: number | null; // epoch ms when it comes back, null = alive
  /** J46 · the named ground this node seeded in (game/data/grounds.ts), or
   *  Wave 5's cultivated-plot id. Absent on saves from before grounds existed
   *  and on the open-water fishing spot, both of which are worked without a
   *  deed. A plot id is deliberately NOT in GROUND_BY_ID, so the deed lock in
   *  findTarget() never fires on something you planted yourself. */
  ground?: string;
  /** Empire arc, Wave 5: which instance this node stands in — a settlement's
   *  own destination id, or absent/null for the homestead. Mirrors
   *  `PlacedBuilding.world`/`Villager.world`'s instance-separation doctrine
   *  exactly; without it ResourceNodes.tsx drew (and instanced) every node in
   *  the world no matter where the player stood. */
  world?: string | null;
}

/** Empire arc, Wave 5 · a piece of ground you cleared and planted yourself.
 *  Same rectangle as a resource ground (RectSection), but earned by work
 *  rather than by a deed: it starts nearly bare and thickens a stage at a
 *  time as it is watered, seeding ordinary ResourceNodeState entries that
 *  chop/mine/forage through the existing harvest path unchanged.
 *  `stage`/`plantedAt`/`lastWateredAt` are LIVE state and only mean anything
 *  on a record inside `cultivatedPlots` — the hand-authored table in
 *  data/cultivatedPlots.ts carries placeholders for them. */
export interface CultivatedPlot extends RectSection, WorldScoped {
  id: string;
  /** absent/null = the homestead, same convention as PlacedBuilding.world */
  world?: string | null;
  /** 0 = just cleared and planted, climbing toward MAX_PLOT_STAGE */
  stage: number;
  plantedAt: number;      // epoch ms
  lastWateredAt: number | null;
}

/**
 * Wave 12 · a body of water the PLAYER cut into the homestead — a pond, a
 * stretch of river, or one side of a moat. Persisted; the static POND is not
 * one of these (it is world geography, declared in data/world.ts).
 *
 * An axis-aligned rectangle, not a circle, and that is the load-bearing
 * decision of the whole feature. `TerrainExclusion` already supports both
 * shapes at no schema cost, and the one water body in the game before this was
 * a circle — but a circle can only ever be a pond. A rectangle is all three
 * things the request asked for: one is a pond, a long thin one is a river or a
 * canal, and four round a keep are a moat. One drag gesture, one shape, and
 * the shape composes, which is what makes freeform unnecessary here rather
 * than merely out of budget.
 *
 * Home only today (there is no `world` field on purpose): the homestead is the
 * one region whose ground is genuinely flat at y=0, and a flat basin cut into
 * a template bake's real slope would hang in the air at one end. The refusal
 * lives in the store's `digPreview`, alongside the rest of the checks that need
 * to know which world you are standing in; `terrainConflict`
 * (game/waterworks.ts) holds the ones that are pure geometry.
 */
export interface WaterFeature {
  id: string;
  /** centre, world metres — always on the build grid (GRID = 2) */
  x: number;
  z: number;
  /** half-extents, world metres — always a whole number of grid cells */
  halfX: number;
  halfZ: number;
  /** gold paid to cut it, kept so filling it in can hand half of that back
   *  without re-deriving a price that may since have been rebalanced */
  paid: number;
}

/** Empire arc, Wave 4 · a founded settlement's own record, keyed by
 *  destination id in `SaveGame.settlements`/GameState.settlements.
 *  `since`/`lastCollectedAt` are both epoch ms; `lastCollectedAt` starts
 *  equal to `since` (no backlog owed on day one). Promoted from a repeated
 *  anonymous inline type (gameStore.ts and this file used to each spell out
 *  the same shape by hand) to one real interface when Wave 47 (B5/B7) had
 *  to touch both anyway. */
export interface Settlement {
  since: number;
  lastCollectedAt: number;
  /** Wave 47 (B5) · epoch ms this settlement last had a rival raid resolve
   *  (win OR loss) — absent means never raided. settlementRaidCooldownMs's
   *  own trigger falls back to `since` when this is absent, so a freshly
   *  founded settlement isn't instantly raidable the moment it's filed. */
  lastRaidAt?: number;
  /** Wave 47 (B7) · real, permanent yield-tier milestones earned by closing
   *  a settlement's own defend->expand quest link (see
   *  data/settlements.ts's SETTLEMENT_GROWTH_QUEST_DEST) — absent = 0.
   *  Read by collectSettlementYield's own amount formula (gameStore.ts). */
  growthTier?: number;
  /** the last of its phases for which all has been set out that is built for it (game/growing.ts); absent: not even its camp is */
  laid?: number;
  /** It is building: to become which phase, since which day, and the sites, once they are set out. */
  growing?: { to: number; day: number; sites?: string[] };
  /** what it has made of its own was last fetched on this day (absent: on none yet) */
  fetched?: number;
  /** What raiders have broken of its walls, by the piece and what it was: mended from the day on which it is free again (slices/growthSlice.ts). */
  broken?: Record<string, string>;
  /** the day of its last raid while the player was elsewhere, or else the one on which it was first looked at (game/garrisons.ts) */
  raidedOn?: number;
  /** Raiders lie around it, since that day: it pays nothing meanwhile (since `at`, in epoch ms), and is lost if nobody drives them
   *  off. Whose they are is told as a raid's is (game/hideouts.ts's RaidSource). */
  siege?: Held & { at: number };
  /** They hold it, since that day, until it is taken back. */
  lost?: Held & { at: number };
}
interface Held { day: number; house: 'leo' | 'cedric' | null; band: string | null }

/** What moved a place nearer to one house or the other, and which way: each is told in data/war.ts's DEEDS. */
export type WarDeed = 'camp' | 'captain' | 'held' | 'fell' | 'freed' | 'errand' | 'prisoner' | 'cedricBeaten' | 'riders' | 'castle';
/** SaveGame.war · the war between King Leo and Cedric (game/war.ts) */
export interface War {
  /** how far each place leans, from -100 (Cedric) to 100 (King Leo); one that is not here is as it was at the beginning */
  leans: Record<string, number>;
  /** what moved them last, the oldest first */
  moved: { day: number; world: string; to: 'leo' | 'cedric' | 'own'; deed: WarDeed }[];
  /** the day on which each of those who give errands was last helped with one of the war's (data/realmErrands.ts) */
  helped: Record<string, number>;
  /** the day on which the player took the Rival Castle */
  castle?: number;
  /** how it ended, and on which day */
  ending?: { as: 'crown' | 'bull' | 'own'; day: number; /** the player has read what has become of the realm */ told?: true };
}

/** what a raven can bring word of: how each is told is in data/ravens.ts */
export type RavenKind = 'coming' | 'tourney' | 'relieved' | 'grown' | 'placeWon' | 'placeLost' | 'settler' | 'caravan' | 'held' | 'pressed' | 'besieged' | 'lastDay' | 'fallen' | 'outlawsGrow' | 'outlawsRam';
/** Word that a raven has brought from somewhere the player was not (game/data/ravens.ts): SaveGame.ravens */
export interface Raven {
  kind: RavenKind;
  day: number;
  /** where it came from, by its destination */
  world?: string;
  /** who it is about, as it stands within a sentence */
  name?: string;
  /** so many days there are for it */
  days?: number;
  /** the player has read it */
  read?: true;
}

/**
 * Wave 27 · one in-flight Trade Caravan run between two owned settlements
 * (see data/caravan.ts's own header for why this is a wall-clock
 * abstraction, not a physically-simulated journey — no entity survives a
 * travelTo() scene-swap). `from`/`to` are destination ids (data/worlds.ts);
 * the caravan runs `from` -> `to`, but can be collected from either
 * settlement's own resident once `etaMs` has elapsed since `departedAt`.
 * Keyed in `SaveGame.caravans` by `caravanRouteKey(from, to)` (a sorted
 * pair), so only one run can ever be in flight per route at a time,
 * regardless of which direction it was dispatched.
 */
export interface CaravanRun {
  from: string;
  to: string;
  item: ItemId;
  amount: number;
  /** escort fee paid up front (CARAVAN_INSURANCE_RATE) — guarantees no loss
   *  from the risk roll on collection. */
  insured: boolean;
  departedAt: number;
  etaMs: number;
  /** G-15a · the risk quoted as it set out, which is the one rolled on collection: the outlaws' strength and the
   *  player's standing may both have changed on the way. Absent on a run from before it, rolled at what it then is. */
  risk?: number;
  /** a raven has said that it is there */
  told?: true;
}

/** G-15a · an outlaw band's hideout (data/hideouts.ts; its rules, game/hideouts.ts), one row of SaveGame.hideouts */
export interface Hideout {
  /** the away destination it lies at (data/worlds.ts) */
  destination: string;
  /** 0 (scattered) to 5 */
  strength: number;
  /** the player has found it: it is on the travel map, and its band is named when it raids */
  scouted: boolean;
  /** burnt out: nothing grows there before this day (the day count), 0 never */
  burntUntil: number;
  /** the day its next growth is counted from: when it last grew, or a little after it lost a raid */
  lastGrowthDay: number;
  /** who leads it: absent, the first of its captains, who has yet to rise */
  captain?: BandCaptain;
  /** those who led it before and fell, the last of them at the end (game/captains.ts keeps so many) */
  fallen?: FallenCaptain[];
}

/** what a band's captain last did to the player: struck him down, won a raid, went off with his goods, only got away, or came to
 *  defend their own camp against him */
export type CaptainDeed = 'felled' | 'won' | 'robbed' | 'escaped' | 'defended' | 'ransomed';

/** An outlaw band's captain. Who they are follows from the band and `n` (data/captains.ts), what they do from
 *  game/captains.ts. */
export interface BandCaptain {
  /** how many led the band before them */
  n: number;
  /** how high they have risen, from 1 to 5 */
  rank: number;
  deed?: CaptainDeed;
  /** the day they last rose */
  day?: number;
  /** they have beaten the player, and ride under his own shield ever since */
  tookShield?: true;
}
/** `taken`: they did not fall, but were taken prisoner */
export interface FallenCaptain { n: number; rank: number; day: number; taken?: true }

/** Somebody the player has bound (game/prisoners/). They are no foe any more from then on. */
export interface Prisoner {
  id: number;
  kind: EnemyKind;
  /** with the title, a captain's */
  name: string;
  /** the band they are of, by its hideout's destination; null: of none */
  band: string | null;
  /** they led it: as they did when they were taken */
  captain?: BandCaptain;
  /** the day they were taken */
  day: number;
  /** the building they are locked up in; null: the player leads them */
  jail: string | null;
  /** they have told the player what they know: nobody does so twice */
  told?: true;
}

/** What the road remembers of the player (game/encounters/): SaveGame.road */
export interface RoadMemory {
  /** each meeting they have had, by its name: how often, and the day of the last */
  met: Record<string, { times: number; day: number }>;
  /** what they did that somebody will come back to, by its name: the day they did it */
  notes: Record<string, number>;
  /** how many meetings in peace they have had since the last with robbers */
  calm: number;
}

/** What the places that the game has laid itself remember of the player (gardens/today.ts, deeps/loose.ts): SaveGame.places */
export interface PlacesMemory {
  /** the day of the last maze whose middle they found, and that of the last they were thanked for; -1: none yet */
  maze: number;
  thanked: number;
  /** the day they last dug out each jewel */
  dug: Partial<Record<Stone, number>>;
  /** the game they have begun against Old Wystan on the living chessboard, if there is one, and as whom they have beaten him */
  chess: ChessGame | null;
  beaten: Strength[];
  /** the riddles of the First Builders' Field that they have solved */
  riddles: RiddleId[];
  /** the day on which they last took each of the things that lie hidden in the wild places (wilds/finds.ts) */
  taken: Record<string, number>;
  /** the contests held there that they have won (wilds/contest.ts) */
  won: ContestId[];
}
export type ContestId = 'archers' | 'strand';

/** A game of the player's on the living chessboard (chess/match.ts): on which side they are, how well he plays, and its moves so far,
 *  as they are written down. */
export interface ChessGame {
  side: Side;
  against: Strength;
  moves: string;
  /** they have given it up, and have not seen the end of it yet */
  givenUp?: true;
}

/** what can happen in the realm that is worth keeping: how each is told is in data/happenings.ts */
export type HappeningKind =
  | 'raidWon' | 'raidLost' | 'settlementWon' | 'settlementLost' | 'fell'
  | 'dragonRouted' | 'dragonLeft' | 'blackDragonRouted' | 'blackDragonLeft'
  | 'cedricRouted' | 'cedricLeft' | 'cedricTaken' | 'cedricFree'
  | 'campBurned' | 'captainFell' | 'captainTaken' | 'captainFree' | 'lockedUp'
  | 'ransomed' | 'toLeo' | 'toCedric' | 'wonOver' | 'brokeOut' | 'joined' | 'newcomer' | 'founded' | 'kingFound' | 'chessWon' | 'riddlesSolved' | 'feast' | 'joust'
  | 'settlementFallen' | 'settlementRetaken' | 'grown' | 'tourney' | 'placeWon' | 'placeLost' | 'castleTaken' | 'warWon';

/** Something that happened (game/chronicle.ts): SaveGame.chronicle */
export interface Happening {
  kind: HappeningKind;
  day: number;
  /** who did it, what fell, or where it was, as it stands within a sentence */
  name?: string;
  /** how many fell; absent: one */
  count?: number;
}

/** a claimed template-world building plot: centered wherever the player
 *  stood when they claimed it, leveled to that one sampled ground height */
export interface ClaimedPlot {
  x: number;
  z: number;
  groundY: number;
}

/** one piece of a blueprint: a buildable, where it stands from the blueprint's middle, and how it is turned — `yaw` and
 *  `scale` as PlacedBuilding has them, absent on a piece set down on the grid (and on every piece captured before
 *  blueprints kept them) */
export interface BlueprintPiece {
  type: string;
  dx: number;
  dz: number;
  rot: 0 | 1 | 2 | 3;
  yaw?: number;
  scale?: number;
}

export interface Blueprint {
  id: string;
  name: string;
  /** in the order they are laid: a piece comes after whatever it rests on (heights are not kept — see game/blueprints.ts) */
  pieces: BlueprintPiece[];
  starter?: boolean;
}

/**
 * Traveling merchant / market-stall pricing pressure for one item — moved
 * here from data/trade.ts (CLN-08) for the same reason RectSection moved out
 * of data/grounds.ts: this is the shape SaveGame.marketState persists, and
 * data/trade.ts now `import type`s it back rather than owning it, closing
 * the game/types.ts <-> data/trade.ts edge in the reported import cycle.
 */
export interface MarketEntry {
  /** signed supply/demand pressure, clamped to [-1, 1]; 0 = baseline */
  level: number;
  /** epoch ms of the last trade that moved this item's level */
  lastTradeAt: number;
}
