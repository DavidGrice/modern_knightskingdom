import { jewelItem, JEWELS, type Cut } from '../crafting/jewels';
import type { ItemId } from '../types';
import type { MarketEntry } from '../types/world';
import { activeWindow } from './schedule';

// The traveling merchant's ledger. He buys your surplus at these prices and
// sells a small stock at a healthy markup — a proper medieval margin.

// just outside BUILD_REGION's east edge (±30), on the walking route between
// the homestead and the pond — the old spot (14, 20) parked the cart square
// in the middle of the player's own build plot (Phase 10 #9, folded into
// Phase 20's homestead re-site as planned)
// L68 · the merchant stood at (36, 16) — four metres off the east edge of a
// fully-bought holding, right where the last deed's build squares land, so
// finishing the homestead meant building around a shopkeeper. Then moved to
// (8, 44) — outside every land tier's footprint, but still not the "two
// south guard posts" the roadmap actually asked for, since the props those
// referred to hadn't been identified yet.
//
// L68 (resolved, superseded) · the two guard posts WERE Alric's and Beda's
// huts in StarterVillage.tsx, two wall corners in those days. The merchant used to stand between
// them, sharing their corner rather than having a camp of his own — the
// "shares a corner" gap this wave's own item closed.
//
// Wave 46 (B4) · a real walled camp of his own, down a short spur off
// road.ts's westward trunk (leg 6) rather than borrowing Alric's/Beda's
// corner. See MerchantCamp.tsx for the mc001/mc005 enclosure and
// Defenders.tsx for the guard posted here via MERCHANT_CAMP_STATION (the
// same fixed-point stationId sentinel `keep:<socketId>` already pioneered —
// a second sentinel, not new machinery). Clear of Alric/Beda (~35m), clear
// of Northwood Stand's fenced rectangle (~35m), and well outside
// BUILD_REGION on the x-axis alone (checked against grounds.generated.json
// and buildables.ts's own BUILD_REGION). Facing the yard's north-facing
// gate, back toward the spur.
export const MERCHANT_SPOT = { x: -76.8, z: 16, yaw: Math.PI };

/** The sentinel stationId a defender is given to stand guard at the
 *  merchant's camp — the same shape as J51's own `keep:<socketId>` sentinel
 *  (Defenders.tsx/the roster), a second fixed point rather than a
 *  real PlacedBuilding id. `stationDefender()` (gameStore.ts) does zero
 *  validation of the id it is given, so this needs no store changes. */
export const MERCHANT_CAMP_STATION = 'merchant_camp';

/** How far from MERCHANT_SPOT the camp's guard walks his rounds. It was 6 m, the loop of every guard stationed at a
 *  building — which ran through the camp's back wall, both back corners and the east wing, where the walls stopped
 *  nobody. The walls stop a walker now (game/solids.ts), so the loop stays inside the yard: the nearest stone,
 *  measured on the drawn walls at walker height, is 4.4 m behind the spot (the back wall), 4.95 m to the east (the
 *  east wing's pilasters) and 6.4 m to the west (the west wing), and 3.5 m keeps his centre 0.9 m from the nearest of
 *  it. The rounds only: his other walks (to a bed and back, a charge, the Follow and Scout orders, his walk in when
 *  stationed here from elsewhere) are straight lines that take no notice of walls. */
export const CAMP_GUARD_RADIUS = 3.5;

/** One piece of the merchant camp's wall: which mc-family piece it is (the buildable's id, which is also its model's
 *  file name), where it stands in home-world metres, and which way it faces. */
export interface CampWallPiece {
  /** 'mc005' is "Castle Wall (Low)", the straight; 'mc001' is "Wall Corner (Small)" */
  model: 'mc001' | 'mc005';
  x: number;
  z: number;
  yaw: number;
}

/** CLN-22 · the walls of the merchant's camp, drawn by components/world/MerchantCamp.tsx — which used to hold these
 *  five placements as literals of its own, the one place the camp's layout was written that no data module could
 *  see. Three sides only (back + two wings), open on the +z side, toward the gate the road spur (road.ts leg 6)
 *  walks in through; MERCHANT_SPOT above sits in the yard, facing that gate. (The comment on MERCHANT_SPOT
 *  above, MerchantCamp.tsx's header and road.ts call that side north; the HUD's compass calls +z south. The axis is
 *  what is meant.)
 *
 *  They are absolute home-world points laid out round MERCHANT_SPOT by eye, not derived from it, and the corner yaws
 *  and seams are still the placeholder MerchantCamp.tsx's own header describes — moved here as they stood, in the
 *  order they are drawn. */
export const MERCHANT_CAMP_WALLS: CampWallPiece[] = [
  // back wall
  { model: 'mc005', x: -76.8, z: 12, yaw: 0 },
  // back-left / back-right corners
  { model: 'mc001', x: -82.8, z: 12, yaw: 0 },
  { model: 'mc001', x: -70.8, z: 12, yaw: Math.PI / 2 },
  // west / east wings, running toward +z from the back corners
  { model: 'mc005', x: -82.8, z: 18, yaw: Math.PI / 2 },
  { model: 'mc005', x: -70.8, z: 18, yaw: Math.PI / 2 },
];

/** what he gives for a jewel, by how it is cut: for two alike a little less than for the finer one they could be cut into */
const FOR_A_JEWEL: Readonly<Record<Cut, number>> = { flawed: 30, clear: 70, perfect: 160 };

export const SELL_PRICES: Partial<Record<ItemId, number>> = {
  wood: 1,
  plank: 2,
  stone: 2,
  flowers: 2,
  fish: 3,
  cooked_fish: 5,
  iron_ore: 4,
  iron_bar: 8,
  steel_bar: 8, // (no more than an iron one: a lucky smith gets two out of two, and iron is to be had in the shops)
  silver_bar: 14,
  black_bar: 16,
  star_bar: 40,
  leather: 3,
  amber: 11, // (five pieces a day at the most, and one has to walk the beach for them)
  wheat: 2,
  bread: 6,
  // Wave 9 · the cooked dishes. Priced a little above what their ingredients
  // would have fetched raw (bread and cooked fish each clear +2 that way), a
  // touch better for the fiddlier ones — so cooking for the merchant is a
  // modest trade and eating them is still the point.
  pottage: 6,
  fish_stew: 11,
  blossom_tart: 14,
  // (each of the four stones comes loose once in three days: deeps/loose.ts)
  ...Object.fromEntries(JEWELS.map((jewel) => [jewelItem(jewel), FOR_A_JEWEL[jewel.cut]])),
};

interface BuyOffer {
  item: ItemId;
  qty: number;
  price: number;
}

export const BUY_OFFERS: BuyOffer[] = [
  { item: 'plank', qty: 2, price: 7 },
  { item: 'stone', qty: 2, price: 7 },
  { item: 'iron_bar', qty: 1, price: 14 },
  { item: 'silver_bar', qty: 1, price: 26 },
  { item: 'leather', qty: 2, price: 12 },
  { item: 'bolt', qty: 4, price: 6 },
  { item: 'flowers', qty: 1, price: 4 },
  { item: 'crossbow', qty: 1, price: 60 },
];

/** the merchant keeps daylight hours.
 *
 *  Wave 53 (E5) · a thin wrapper around the shared activeWindow primitive
 *  (data/schedule.ts) — same 0.3/0.72 bounds, same EXCLUSIVE `>`/`<`
 *  boundary (the third argument), byte-identical to the literal this
 *  replaces. This was a real, independent hand-rolled window before this
 *  wave, sharing no code with isWorkingHours/isWatchHours (data/villagers.ts)
 *  despite asking the same question — see schedule.ts's own header. */
const MERCHANT_PRESENT_START = 0.3;
const MERCHANT_PRESENT_END = 0.72;
export function merchantPresent(time: number): boolean {
  return activeWindow(time, MERCHANT_PRESENT_START, MERCHANT_PRESENT_END, false);
}

// ---------------------------------------------------------------------------
// Wave 49 (C3) · a dynamic market. One signed "pressure" level per item drives
// BOTH directions of its price: selling nudges it toward -1 (you flooded the
// market — it's now cheap in both directions), buying nudges it toward +1
// (scarcity — pricier in both directions). A single coherent lever, not two.
//
// Read lazily, the same "stamp a time, decay-on-read" convention this
// codebase already uses for `lastTaxAt`/`lastCollectedAt` (gameStore.ts) and
// `settlementRaidCooldownMs`'s own pressure-interpolated cooldown
// (settlementRaid.ts) — generalized here from a binary gate/interpolated
// bound to a continuous value that decays linearly back to its 0 baseline.
//
// Numbers justified against real feel: one unit moves the price ~1%
// (MARKET_NUDGE_PER_UNIT × MARKET_SENSITIVITY) — imperceptible, so a single
// sale never "feels broken." A Sell All of ~25 units of one good swings it to
// the floor (-25%) — a real, earned "you crashed that market" moment. 20
// minutes to fully recover sits deliberately above the 5-minute tax gate and
// the 6-15-minute raid-pressure band (settlementRaidCooldownMs's own floor/
// ceiling) because a market swing should span "go do something else and come
// back," not "wait through one loading screen." The ±25% cap keeps the price
// bounded on both ends — never free, never worthless — compounding safely
// with the 1g floor gameStore.ts's buyOffer already clamps to.
// CLN-08: the real definition now lives in game/types/world.ts (see that
// file's own header for why) — re-exported here so every existing importer
// of `MarketEntry` FROM THIS FILE (gameStore.ts) keeps working unchanged.
export type { MarketEntry };

/** price swing per unit bought(+)/sold(-), before MARKET_SENSITIVITY scales
 *  it into an actual percentage — see this section's header for the math. */
export const MARKET_NUDGE_PER_UNIT = 0.04;
/** level === ±1 means the price is ±25% off baseline */
export const MARKET_SENSITIVITY = 0.25;
/** real minutes for a full ±1 swing to linearly decay back to 0 */
const MARKET_RECOVERY_MS = 20 * 60_000;

/** `entry.level`, decayed linearly toward 0 for the real time elapsed since
 *  `lastTradeAt` — a fresh entry (or none at all) is baseline (0). */
function decayedMarketLevel(entry: MarketEntry | undefined, now: number): number {
  if (!entry) return 0;
  const elapsed = now - entry.lastTradeAt;
  const remaining = Math.max(0, 1 - elapsed / MARKET_RECOVERY_MS);
  return entry.level * remaining;
}

/** decay-then-nudge-then-clamp — the one write path every trade goes
 *  through. `delta` is signed: positive for a purchase (scarcity), negative
 *  for a sale (oversupply). */
export function nudgeMarketLevel(entry: MarketEntry | undefined, delta: number, now: number): MarketEntry {
  const level = Math.max(-1, Math.min(1, decayedMarketLevel(entry, now) + delta));
  return { level, lastTradeAt: now };
}

/** the live, signed price-swing fraction this item's current pressure
 *  implies — e.g. +0.25 means 25% pricier (scarce), -0.25 means 25% cheaper
 *  (oversupplied). Applied identically to both the sell price and the buy
 *  price for the same item (see this section's header note — one lever). */
export function marketPriceMultiplier(entry: MarketEntry | undefined, now: number): number {
  return decayedMarketLevel(entry, now) * MARKET_SENSITIVITY;
}
