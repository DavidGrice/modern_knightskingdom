import type { MarkName } from '@/lib/marks';
import type { ItemId, LifetimeStats } from '../types';
import { CHALLENGES, challengeProgress } from './challenges';
import type { Place } from './places';
import { placeAt } from './worlds';

// Guilds (Phase 21): five orders of the realm, each with its hall in another
// of the worlds (game/scenery.ts). Membership is earned —
// the door only opens once the matching Challenge track (the lifetime-stats
// milestones shipped in Phase 19) has reached tier I — and a player carries
// ONE primary guild at a time: joining is free, but changing banners later
// costs a transfer tithe, making the pick a real identity choice in the
// same spirit as the alliance branch.
/** Wave 22: one guild-exclusive stock row, gated on real membership (checked
 *  by `buyGuildOffer` in gameStore.ts) and, once past the join tier, on rank.
 *  `price` is the TOTAL for `qty` (same convention as data/trade.ts's
 *  BuyOffer) — buyGuildOffer delegates straight to the existing buyOffer
 *  action, so Silver Tongue's discount applies here exactly like it does at
 *  the Merchant's own cart. */
interface GuildVendorOffer {
  item: ItemId;
  qty: number;
  price: number;
  /** rank index into this guild's own rankTitles (0-based); absent = free at join */
  minRank?: number;
}

interface GuildDef {
  id: string;
  name: string;
  icon: string;
  mark: MarkName;
  colour: string;         // of its pennants
  world: string;          // the destination its hall is in
  hall: Place;            // where in it, and the way its open side faces
  challengeId: string;    // data/challenges.ts track that gates membership
  blurb: string;          // the guild's own voice, shown in the hall panel
  passiveLabel: string;
  passiveDesc: string;
  /** Wave 22: rank ladder within the guild — same shape/convention as
   *  NpcDef.repTitles (data/npcs.ts), read against gameStore's
   *  `guildRanks[id]` (a standing parallel to, but never merged with, the
   *  existing per-NPC `reputation` record or the continuous allegiance axis
   *  — see gameStore's addGuildRep). Index 0 is always `min: 0`, the title
   *  you carry the moment you join. */
  rankTitles: { min: number; title: string }[];
  /** Wave 22: guild-exclusive stock, gated on real membership + rank. */
  vendor: GuildVendorOffer[];
}

export const SWITCH_TITHE = 25; // gold to change banners after first joining

export const GUILDS: GuildDef[] = [
  {
    id: 'woodsmen', name: "Woodsmen's Lodge", icon: '🪓', mark: 'axe', colour: '#3f8f4a',
    world: 'template-07', hall: placeAt('template-07', 'hall'),
    challengeId: 'woodcutter',
    blurb: 'We work in the woods high in the mountains. Show us that you know the forest.',
    passiveLabel: 'Deep Grain',
    passiveDesc: 'Every log you chop has a 20% chance to give you one more.',
    rankTitles: [
      { min: 0, title: 'Lodge Hand' },
      { min: 30, title: 'Journeyman Woodsman' },
      { min: 80, title: 'Lodge Ranger' },
      { min: 160, title: 'Warden of the Timberline' },
    ],
    vendor: [
      // the axe has no other acquisition path anywhere in the game (no
      // recipe, no starting kit — see classes.ts's own comment) — the Lodge
      // selling it is that long-orphaned item's first real purpose
      { item: 'axe', qty: 1, price: 18 },
      { item: 'plank', qty: 6, price: 14, minRank: 1 },
      { item: 'basket', qty: 1, price: 22, minRank: 2 },
      // Wave 52 (D4): the first max-rank-only reward — timber craft turned
      // to arms, mirroring axe's own "first real purpose via this vendor".
      { item: 'spear', qty: 1, price: 40, minRank: 3 },
    ],
  },
  {
    id: 'miners', name: "Miners' Brotherhood", icon: '⛏️', mark: 'pick', colour: '#8d939c',
    world: 'template-08', hall: placeAt('template-08', 'hall'),
    challengeId: 'quarrier',
    blurb: 'We dig in the Old Ruins, and we treat the stone with respect.',
    passiveLabel: 'Ore Sense',
    passiveDesc: 'You find iron ore in ordinary boulders far more often.',
    rankTitles: [
      { min: 0, title: 'Brotherhood Hand' },
      { min: 30, title: 'Journeyman Miner' },
      { min: 80, title: 'Deep Delver' },
      { min: 160, title: 'Warden of the Old Ruins' },
    ],
    vendor: [
      { item: 'pickaxe', qty: 1, price: 18 },
      { item: 'iron_bar', qty: 3, price: 30, minRank: 1 },
      { item: 'cart', qty: 1, price: 52, minRank: 2 },
      // Wave 52 (D4): max-rank-only — the ore they mine, forged into plate.
      { item: 'chestplate_forged', qty: 1, price: 75, minRank: 3 },
    ],
  },
  {
    id: 'anglers', name: "Anglers' Circle", icon: '🎣', mark: 'rod', colour: '#2e8fb0',
    world: 'template-03', hall: placeAt('template-03', 'hall'),
    challengeId: 'angler',
    blurb: 'We sit quietly on the river bank and wait for the right moment.',
    passiveLabel: 'Read the Water',
    passiveDesc: 'Fish bite sooner on your line.',
    rankTitles: [
      { min: 0, title: 'Circle Hand' },
      { min: 30, title: 'Journeyman Angler' },
      { min: 80, title: 'Riverkeeper' },
      { min: 160, title: 'Master of the Circle' },
    ],
    vendor: [
      { item: 'fishing_rod', qty: 1, price: 15 },
      { item: 'cooked_fish', qty: 4, price: 16, minRank: 1 },
      { item: 'fish_stew', qty: 2, price: 20, minRank: 2 },
      // Wave 52 (D4): max-rank-only — outlast the longest bite.
      { item: 'potion_stamina', qty: 1, price: 24, minRank: 3 },
    ],
  },
  {
    id: 'builders', name: "Builders' Guild", icon: '🔨', mark: 'hammer', colour: '#c98a2e',
    world: 'template-04', hall: placeAt('template-04', 'hall'),
    challengeId: 'architect',
    blurb: 'We build siege engines and strong walls, all over the realm.',
    passiveLabel: 'Master Joinery',
    passiveDesc: 'Every swing of your hammer on a building site counts 30% extra.',
    rankTitles: [
      { min: 0, title: 'Guild Hand' },
      { min: 30, title: 'Journeyman Builder' },
      { min: 80, title: 'Master Joiner' },
      { min: 160, title: 'Warden of the Siege Works' },
    ],
    vendor: [
      { item: 'hammer', qty: 1, price: 18 },
      { item: 'stone', qty: 8, price: 14, minRank: 1 },
      { item: 'cart', qty: 1, price: 50, minRank: 2 },
      // Wave 52 (D4): max-rank-only — siege-works engineers arm the wall.
      { item: 'halberd_forged', qty: 1, price: 96, minRank: 3 },
    ],
  },
  {
    id: 'knights', name: "Knights' Order", icon: '⚔️', mark: 'shield', colour: '#b03a2e',
    world: 'template-02', hall: placeAt('template-02', 'hall'),
    challengeId: 'monster_hunter',
    blurb: 'We are the knights of the tourney field, and we fight for each other.',
    passiveLabel: 'Weight of the Order',
    passiveDesc: 'Your melee hits do 1 more damage.',
    rankTitles: [
      { min: 0, title: 'Order Squire' },
      { min: 30, title: 'Order Knight' },
      { min: 80, title: 'Blooded Knight' },
      { min: 160, title: 'Champion of the Order' },
    ],
    vendor: [
      { item: 'shield', qty: 1, price: 25 },
      { item: 'halberd', qty: 1, price: 45, minRank: 1 },
      { item: 'chestplate_crested', qty: 1, price: 120, minRank: 2 }, // (the gold of its edges alone fetches 105)
      // Wave 52 (D4): max-rank-only — completes the matched crested set.
      { item: 'sword_crested', qty: 1, price: 110, minRank: 3 },
    ],
  },
];

export const GUILD_BY_ID = Object.fromEntries(GUILDS.map((g) => [g.id, g])) as Record<string, GuildDef>;
export const GUILD_BY_WORLD = Object.fromEntries(GUILDS.map((g) => [g.world, g])) as Record<string, GuildDef>;

/** membership gate: the matching Challenge track must have reached tier I */
export function guildEligible(guild: GuildDef, stats: LifetimeStats): boolean {
  const track = CHALLENGES.find((c) => c.id === guild.challengeId);
  if (!track) return false;
  return challengeProgress(track, stats).tierIndex >= 0;
}

// Wave 22: guild rank ladder. `rep` is gameStore's `guildRanks[guild.id] ??
// 0` — never the per-NPC `reputation` record and never the allegiance axis,
// see GuildDef.rankTitles' own doc comment for why those three stay separate.
export function guildRankIndex(guild: GuildDef, rep: number): number {
  let idx = 0;
  for (let i = 0; i < guild.rankTitles.length; i++) if (rep >= guild.rankTitles[i].min) idx = i;
  return idx;
}
export function guildMaxRank(guild: GuildDef): number {
  return guild.rankTitles.length - 1;
}
