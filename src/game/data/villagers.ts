import type { CarrierTier, ClaimedPlot, DefenderLoadout, ItemId, ResourceNodeState, Villager, VillagerJob } from '../types';
import { clamp } from '@/lib/math';
import { hashId } from '@/lib/rng';
import { BUILD_REGION, plotSquare } from './buildables/region';
import { WORLD_DESTINATION_BY_ID } from './worlds';
import { activeWindow } from './schedule';
import { meleeTierItem, type MeleeTier } from './melee';
import type { MeleeWeaponId } from './weapons';

// Villager recruitment: once your homestead has enough beds and buildings,
// generic villagers (the extraction's unnamed good/bad minifig variants)
// wander in and can be assigned a job for slow passive production.

// Alric and Beda are excluded — those names belong to the recruitable
// farmer_alric/miller_beda NPCs (see recruitVillageFolk), so the automatic
// arrival pool must never coincidentally mint a generic duplicate.
export const VILLAGER_NAMES = [
  'Cuthbert', 'Edda', 'Godwin', 'Hilda', 'Osric', 'Wynn',
];
/** ...and of those who come once life is good (newcomers.ts), at home and in the settlements */
export const LATER_NAMES = [
  'Alfred', 'Berta', 'Cynric', 'Dunna', 'Edgar', 'Freda', 'Harold', 'Judith', 'Kenric', 'Mildred', 'Oswin', 'Tetta', 'Swithin', 'Elfrida', 'Wystan',
  'Aldith', 'Bartle', 'Bennet', 'Cateline', 'Denise', 'Ebba', 'Edwin', 'Emeline', 'Everard', 'Felise', 'Gilda', 'Hamon', 'Hobb', 'Lettice', 'Lora',
  'Magnus', 'Martin', 'Milo', 'Muriel', 'Nesta', 'Olive', 'Parnell', 'Ralf', 'Sabin', 'Selwin', 'Ulric', 'Yvette', 'Aylmer', 'Botolf', 'Dudda',
  'Estrild', 'Hereward', 'Ingrith', 'Norman', 'Orrin', 'Amice', 'Averil', 'Bardolf', 'Clement', 'Dowsabel', 'Eadgyth', 'Godiva', 'Golda', 'Hesper', 'Idonea',
  'Isolda', 'Kinna', 'Lucan', 'Maude', 'Milburga', 'Nigel', 'Reynold', 'Serle', 'Simond', 'Tibalt', 'Turstin', 'Umfrey',
];

// Working hours (shipped 2026-07-20): a workaday folk hour, not a night
// shift — villagers down tools once dusk properly sets in and pick back up
// at dawn instead of laboring around the clock. Defenders are exempt (their
// job IS the night watch, driven separately by Defenders.tsx).
export const WORK_START = 5 / 24;
export const WORK_END = 20 / 24;
// Wave 53 (E5) · both thin wrappers around the shared activeWindow primitive
// (data/schedule.ts) now — same values, same inclusive `>=`/`<=` boundary,
// byte-identical behavior to the hand-rolled checks these replace. Built
// while auditing every "is this active right now" check in the codebase and
// finding three independent ones (this pair, plus trade.ts's own
// merchantPresent) sharing no code despite being the same question asked
// three times — see schedule.ts's own header for the full reasoning.
export function isWorkingHours(time: number): boolean {
  return activeWindow(time, WORK_START, WORK_END);
}

/** The villagers' night: from ten in the evening until the first light. What lies between the end of their work and this is
 *  the evening, which they spend by the fire (villagerRoutine.ts), with their supper (supper.ts). */
export const BED_FROM = 22 / 24;
const BED_TO = 5.5 / 24;
export const isBedtime = (time: number): boolean => activeWindow(time, BED_FROM, BED_TO);
export const isEvening = (time: number): boolean => time > WORK_END && time < BED_FROM;

// Defenders keep the OPPOSITE shift to the working folk (2026-07-20): the
// skeletons rise and the raiders come at night, so that's when the watch
// stands. By day they stand down and rest. Note this window WRAPS midnight
// (start > end) — activeWindow's own wrap branch, exercised for real here.
export function isWatchHours(time: number): boolean {
  return activeWindow(time, WORK_END, WORK_START);
}

// The middle of the homestead, where its folk run to in a raid. Not the middle of BUILD_REGION, whose south side stays
// where it is while the land tiers push out the other three (landTiers.ts).
export const HOME_X = 0;
export const HOME_Z = 0;

/** The middle of the place a villager lives at: the homestead's (no world), or their settlement's claimed plot. A
 *  settlement without one, which founding never leaves behind, is taken to stand at its destination's origin. */
export function settlementAnchor(
  world: string | null | undefined,
  claimedWorlds: Record<string, ClaimedPlot>,
): { x: number; z: number } {
  if (!world) return { x: HOME_X, z: HOME_Z };
  const { x, z } = claimedWorlds[world] ?? WORLD_DESTINATION_BY_ID[world]?.origin ?? { x: HOME_X, z: HOME_Z };
  return { x, z };
}

/** A villager's own spot at the place they live at, 6 to 10 m from its middle: always the same one, told by the id. */
export function villagerHomeSpot(
  id: string,
  world: string | null | undefined,
  claimedWorlds: Record<string, ClaimedPlot>,
): { x: number; z: number } {
  const h = hashId(id);
  const angle = (h % 360) * (Math.PI / 180);
  const anchor = settlementAnchor(world, claimedWorlds);
  return {
    x: anchor.x + Math.cos(angle) * (6 + (h % 5)),
    z: anchor.z + Math.sin(angle) * (6 + (h % 5)),
  };
}

/** how far from their home spot a villager strolls, at least and at most, and how far inside the edge of their land
 *  they stay (metres) */
const STROLL_NEAR = 2;
const STROLL_FAR = 14;
const LAND_EDGE = 2;

/** Somewhere to stroll to when nothing else calls: a point round the villager's home spot, on the land they live on —
 *  the homestead at its widest, or their settlement's plot. */
export function strollPoint(v: Pick<Villager, 'id' | 'world'>, claimedWorlds: Record<string, ClaimedPlot>): { x: number; z: number } {
  const home = villagerHomeSpot(v.id, v.world, claimedWorlds);
  const a = Math.random() * Math.PI * 2;
  const r = STROLL_NEAR + Math.random() * (STROLL_FAR - STROLL_NEAR);
  const land = v.world ? plotSquare(settlementAnchor(v.world, claimedWorlds)) : BUILD_REGION;
  return {
    x: clamp(home.x + Math.cos(a) * r, land.minX + LAND_EDGE, land.maxX - LAND_EDGE),
    z: clamp(home.z + Math.sin(a) * r, land.minZ + LAND_EDGE, land.maxZ - LAND_EDGE),
  };
}

/** The world a villager lives in: their settlement's, or null for the homestead. Guards come from the homestead alone
 *  (tradesFor), so a settler sworn a defender in a save from before that rule lives at home with the rest of them; but one of
 *  them can be sent to keep watch in a settlement, and lives there for as long. */
export const livesIn = (v: Pick<Villager, 'job' | 'world' | 'garrison'>): string | null => (v.job === 'defender' ? v.garrison ?? null : v.world ?? null);

/** whether somebody is one of the guards of the homestead, and is there: none who keeps watch in a settlement */
export const guardsHome = (v: Pick<Villager, 'job' | 'garrison'>): boolean => v.job === 'defender' && !v.garrison;


interface JobDef {
  id: VillagerJob;
  label: string;
  produces: ItemId;
  perTrip: number;
  tripSeconds: number; // real seconds of game time per delivery
}

export const JOBS: JobDef[] = [
  { id: 'idle', label: 'Unassigned', produces: 'wood', perTrip: 0, tripSeconds: 0 },
  { id: 'lumberjack', label: 'Lumberjack', produces: 'wood', perTrip: 2, tripSeconds: 45 },
  { id: 'miner', label: 'Miner', produces: 'stone', perTrip: 2, tripSeconds: 55 },
  { id: 'farmer', label: 'Farmer', produces: 'wheat', perTrip: 2, tripSeconds: 60 },
  // Wave 10 · the two trades the world already had nodes for and nobody to
  // work them (game/types.ts's ResourceNodeState 'herb'/'fishing' — player-
  // harvest-only until now, which is exactly why gather.ts's job_match could
  // never claim either kind). tripSeconds sit either side of the miner's 55:
  // herbs are close, shallow work, a day on the water is not.
  { id: 'herbalist', label: 'Herbalist', produces: 'herb', perTrip: 2, tripSeconds: 50 },
  { id: 'fisherman', label: 'Fisherman', produces: 'fish', perTrip: 2, tripSeconds: 65 },
  // only actually produces once a Market Stall is built (see tickVillagers) —
  // represents the stall's stock quietly selling to passersby while you're
  // off adventuring, same passive-delivery shape as every other job
  { id: 'merchant', label: 'Merchant', produces: 'gold', perTrip: 6, tripSeconds: 70 },
  // no passive delivery at all (see tickVillagers, which skips this job
  // outright) — a defender's "production" is fighting off raiders instead,
  // driven by Defenders.tsx
  { id: 'defender', label: 'Defender', produces: 'wood', perTrip: 0, tripSeconds: 0 },
  // no delivery either — builders advance the oldest under-construction
  // piece a little every tick instead (see tickVillagers' builder pass)
  { id: 'builder', label: 'Builder', produces: 'wood', perTrip: 0, tripSeconds: 0 },
];

/** The trades a villager can be put to. The homestead alone keeps a watch: a settlement's resident sworn a defender
 *  left it, to stand guard at home. */
export function tradesFor(v: Pick<Villager, 'world'>): VillagerJob[] {
  return JOBS.filter((j) => j.id !== 'defender' || !v.world).map((j) => j.id);
}

// Weapons are drawn from the shared homestead Armory (2026-07-20 rework), the
// same pool that already stocks helmets/chestplates — never straight from the
// player's own Satchel. A defender starts bare-handed (no loadout at all) and
// only fights properly once you've spent real Armory stock arming them; the
// weapon returns to the Armory if you unequip or switch them to another
// loadout. As of Wave 7 the halberd IS craftable (a forge recipe, and a real
// player melee weapon), but that changes nothing here: crafting fills the
// Satchel, and arming a defender still spends Armory stock only — Sealed
// Crypt salvage, or a deliberate donation. The two pools never mix.
export const DEFENDER_LOADOUTS: { id: DefenderLoadout; label: string }[] = [
  { id: 'sword_shield', label: 'Sword and Shield' },
  { id: 'halberd', label: 'Halberd' },
  { id: 'bow', label: 'Crossbow' },
];

/** Armory stock a loadout spends when equipped, refunded when unequipped or switched away from. */
export const LOADOUT_REQUIRES: Record<DefenderLoadout, Partial<Record<ItemId, number>>> = {
  sword_shield: { sword: 1, shield: 1 },
  halberd: { halberd: 1 },
  bow: { crossbow: 1 },
};

/** what each of them strikes or shoots with */
export const LOADOUT_KIND: Readonly<Record<DefenderLoadout, MeleeWeaponId | 'crossbow'>> = { sword_shield: 'sword', halberd: 'halberd', bow: 'crossbow' };

/** G-08 · the forge's ladder each loadout's weapon climbs (data/melee.ts): the bow has none */
export const LOADOUT_WEAPON: Partial<Record<DefenderLoadout, MeleeWeaponId>> = {
  sword_shield: 'sword',
  halberd: 'halberd',
};

/** G-08 · Armory stock a loadout spends at a tier: LOADOUT_REQUIRES with its weapon swapped for that tier's item (a
 *  Forged Sword and a Shield …). 'base', or a loadout with no ladder, is LOADOUT_REQUIRES itself. */
export function loadoutNeeds(loadout: DefenderLoadout, tier: MeleeTier = 'base'): Partial<Record<ItemId, number>> {
  const weapon = LOADOUT_WEAPON[loadout];
  const item = weapon && tier !== 'base' ? meleeTierItem(weapon, tier) : null;
  if (!weapon || !item) return LOADOUT_REQUIRES[loadout];
  const { [weapon]: n, ...rest } = LOADOUT_REQUIRES[loadout];
  return { ...rest, [item]: n };
}

/** the Armory with what a villager fights with back in it... */
export function withArmsOf(armory: Partial<Record<ItemId, number>>, { loadout, loadoutTier }: Pick<Villager, 'loadout' | 'loadoutTier'>): Partial<Record<ItemId, number>> {
  const all = { ...armory };
  if (loadout) for (const [id, n] of Object.entries(loadoutNeeds(loadout, loadoutTier))) all[id as ItemId] = (all[id as ItemId] ?? 0) + n;
  return all;
}
/** ...and the villager without it */
export const unarmed = (v: Villager): Villager => (v.loadout ? { ...v, loadout: undefined, loadoutTier: undefined } : v);

// Wave 9 · carriers. Same Armory-backed, mutually-exclusive shape as the
// loadouts directly above (one field on the villager, the old tier refunded
// when you switch), NOT the boolean helmet/chestplate shape — a villager
// wears a basket OR a cart, never both, so a straight upgrade must hand the
// basket back rather than quietly consuming it. Any job may wear one:
// carry capacity is a working stat, and a defender who also hauls is fine.
export const CARRIERS: { id: CarrierTier; label: string; blurb: string }[] = [
  { id: 'basket', label: 'Basket', blurb: 'Room for 4 more goods on every trip' },
  { id: 'cart', label: 'Hand Cart', blurb: 'Room for 10 more goods on every trip' },
];

/** the Armory item each tier spends — 1:1 with the tier's own name by design
 *  (see ItemId's Wave 9 note), kept as a real table so the two vocabularies
 *  are joined in exactly one place. */
export const CARRIER_ITEM: Record<CarrierTier, ItemId> = { basket: 'basket', cart: 'cart' };

export const JOB_BY_ID = Object.fromEntries(JOBS.map((j) => [j.id, j])) as Record<VillagerJob, JobDef>;

/** Which kind of tree, rock, herb or fishing spot a trade works at, for all who ask: the AI's gather action
 *  (ai/actions/gather.ts), the walk of a villager's own routine (villagerRoutine.ts) and the wages (villagerSlice.ts's
 *  villagerAtWork). A trade that is not here works at no such spot: a farmer has a farm bed, a merchant a stall, a
 *  builder a building site. */
export const JOB_NODE_KIND: Partial<Record<VillagerJob, ResourceNodeState['kind']>> = {
  lumberjack: 'tree',
  miner: 'rock',
  herbalist: 'herb',
  fisherman: 'fishing',
};

/** requirements to attract the Nth villager (1-indexed) */
export function villagerRequirement(n: number): { beds: number; buildings: number } {
  return { beds: n, buildings: 3 + n * 2 };
}

export const MAX_VILLAGERS = 12;

/** F-18 · the homestead's own folk. A settlement's residents share the roster (their `world` is its destination) but
 *  live there: MAX_VILLAGERS and villagerRequirement count these alone, or founding the three settlements (nine
 *  residents) filled the homestead and nobody arrived or was recruited there again. */
export function homeVillagers(villagers: readonly Villager[]): Villager[] {
  return villagers.filter((v) => (v.world ?? null) === null);
}
