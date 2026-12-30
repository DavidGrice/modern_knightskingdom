// CLN-23 · the stats more than one place worked out for itself from the player's perks, talents and calling — now worked
// out once, from data/effects.ts's numbers. Each multiplies its terms in the order the store did, so that every result
// comes out to the last bit as it did (derivedStats.test.ts).
import { CALLING_FX, PERK_FX, TALENT_FX } from './effects';
import { callingSignature } from './classes';
import { atGuildMaxRank } from '../store/storeHelpers';
import type { Gifts } from '../mosaic/gifts';

type Player = { perks: readonly string[]; skillTree: readonly string[]; character: { classId?: string } | null };
/** with some of what the mosaics of the great hall give them (mosaic/gifts.ts) */
type With<Gift extends keyof Gifts> = { gifts: Pick<Gifts, Gift> };

/** How long wheat takes to grow from `base` seconds (gameStore's GROW_TIME): Green Thumb, Rich Soil and the Farmhand's
 *  Green-Fingered each shorten it, and the sun of the Great Salmon — the player's own plot and a farmer villager's alike
 *  (the farm's soil is the farm's soil, whoever sows it). */
export function cropGrowTime(base: number, p: Player & With<'growTimes'>): number {
  let t = p.perks.includes('green_thumb') ? base * PERK_FX.green_thumb.growTimeTimes : base;
  if (p.skillTree.includes('farming2')) t *= TALENT_FX.farming2.growTimeTimes;
  if (callingSignature(p.character?.classId, 'farming')) t *= CALLING_FX.farming.growTimeTimes;
  return t * p.gifts.growTimes;
}

/** The wheat a harvest yields beyond its own: Heavy Sheaves' one, or Bountiful Harvest's two in its place, and one more for
 *  the hill of the Keep's picture — the player's harvest and a farmer villager's alike. */
export function harvestSheaves(p: Pick<Player, 'skillTree'> & With<'sheavesPlus'>): number {
  return (p.skillTree.includes('farming4') ? TALENT_FX.farming4.sheaves
    : p.skillTree.includes('farming3') ? TALENT_FX.farming3.sheaves : 0) + p.gifts.sheavesPlus;
}

/** How much durability a tool or weapon loses to one use: 2, with Steady Hands', Iron Discipline's, Tempered Edges', the
 *  Smith's Prentice's and the Dragon's terms multiplied in (Wave 52 made it a chain, so that a trade-off that speeds wear
 *  stacks against one that slows it). */
export function wearPerUse(p: Player & With<'wearTimes'>): number {
  let wear = 2;
  if (p.perks.includes('steady_hands')) wear *= PERK_FX.steady_hands.wearTimes;
  if (p.perks.includes('iron_discipline')) wear *= PERK_FX.iron_discipline.wearTimes;
  if (p.skillTree.includes('smithing2')) wear *= TALENT_FX.smithing2.wearTimes;
  if (callingSignature(p.character?.classId, 'smithing')) wear *= CALLING_FX.smithing.wearTimes;
  return wear * p.gifts.wearTimes;
}

/** How much more each swing at a building site counts, at a building and at a castle's piece, the player's and the builders'
 *  alike: the Builders' Guild (more for its Warden), Sure Hammer, Raised Right and Grand Architect, the Artisan's
 *  Builder's Eye, and the Builder's shield (mosaic/gifts.ts), all added up. */
export function swingTimes(p: Player & With<'swingPlus'> & { guild: string | null; guildRanks: Record<string, number> }): number {
  return 1 + ((p.guild === 'builders' ? (atGuildMaxRank(p.guild, p.guildRanks, 'builders') ? 0.45 : 0.3) : 0)
    + (p.skillTree.includes('building2') ? TALENT_FX.building2.swingPlus : 0)
    + (p.skillTree.includes('building3') ? TALENT_FX.building3.swingPlus : 0)
    + (p.skillTree.includes('building4') ? TALENT_FX.building4.swingPlus : 0)
    + (callingSignature(p.character?.classId, 'building') ? CALLING_FX.building.swingPlus : 0)
    + p.gifts.swingPlus);
}
