import type { ItemId, Recipe } from '../types';
import { BASE_FX, TALENT_FX } from './effects';

export const RECIPES: Recipe[] = [
  // ---- by hand ----
  {
    id: 'plank', name: 'Plank', icon: '🟫', output: 'plank', outputCount: 2,
    cost: { wood: 1 }, station: 'hand', skill: 'woodcutting', skillXp: 4,
  },
  // ---- workbench ----
  {
    id: 'pickaxe', name: 'Pickaxe', icon: '⚒️', output: 'pickaxe', outputCount: 1,
    cost: { plank: 3, wood: 2 }, station: 'workbench', skill: 'building', skillXp: 15,
  },
  {
    id: 'fishing_rod', name: 'Fishing Rod', icon: '🎣', output: 'fishing_rod', outputCount: 1,
    cost: { plank: 2, wood: 1 }, station: 'workbench', skill: 'building', skillXp: 12,
    requiresUnlock: 'fishing',
  },
  {
    id: 'hammer', name: 'Builder Hammer', icon: '🔨', output: 'hammer', outputCount: 1,
    cost: { plank: 2, stone: 1 }, station: 'workbench', skill: 'building', skillXp: 12,
    requiresUnlock: 'mining',
  },
  {
    id: 'crossbow', name: 'Crossbow', icon: '🏹', output: 'crossbow', outputCount: 1,
    cost: { plank: 3, iron_bar: 1 }, station: 'workbench', skill: 'building', skillXp: 30,
    requiresUnlock: 'smithing',
  },
  {
    id: 'bolt', name: 'Bolts', icon: '➶', output: 'bolt', outputCount: 4,
    cost: { wood: 1, stone: 1 }, station: 'workbench', skill: 'building', skillXp: 6,
    requiresUnlock: 'smithing',
  },
  // Wave 9 · the two carriers. Both are woodwork, so both sit at the
  // Workbench rather than the Forge — the Cart is here too even though it
  // needs iron bands, exactly like the Crossbow/Longbow above (workbench
  // station, 'building' skill, gated on the `smithing` flag because you must
  // be able to make the ironwork before you can hang it on a frame). Priced
  // against the capacity they buy (attributes.ts's CARRIER_BONUS, +4 vs +10):
  // a basket is an afternoon's weaving, a cart is a real commitment of plank
  // and bar and reads as the tier above.
  {
    id: 'basket', name: 'Woven Basket', icon: '🧺', output: 'basket', outputCount: 1,
    cost: { plank: 3, wood: 2 }, station: 'workbench', skill: 'building', skillXp: 16,
  },
  {
    id: 'cart', name: 'Hand Cart', icon: '🛒', output: 'cart', outputCount: 1,
    cost: { plank: 6, wood: 4, iron_bar: 2 }, station: 'workbench', skill: 'building', skillXp: 42,
    requiresUnlock: 'smithing',
  },
  {
    id: 'longbow', name: 'Longbow', icon: '🏹', output: 'longbow', outputCount: 1,
    cost: { plank: 4, wood: 2 }, station: 'workbench', skill: 'building', skillXp: 32,
    requiresUnlock: 'smithing',
  },
  {
    id: 'arrow', name: 'Arrows', icon: '➶', output: 'arrow', outputCount: 4,
    cost: { wood: 2 }, station: 'workbench', skill: 'building', skillXp: 6,
    requiresUnlock: 'smithing',
  },
  // ---- forge ----
  {
    // NOTE: unlocked by Mining, not Smithing — the Forge Ahead quest asks you
    // to smelt bars BEFORE it rewards the 'smithing' flag (weapon recipes).
    id: 'iron_bar', name: 'Smelt Iron Bar', icon: '🔩', output: 'iron_bar', outputCount: 1,
    cost: { iron_ore: 2, wood: 1 }, station: 'forge', skill: 'smithing', skillXp: 18,
    requiresUnlock: 'mining',
  },
  {
    id: 'sword', name: 'Knight Sword', icon: '⚔️', output: 'sword', outputCount: 1,
    cost: { iron_bar: 3, plank: 1 }, station: 'forge', skill: 'smithing', skillXp: 40,
    requiresUnlock: 'smithing',
  },
  // Wave 7 · the two polearms, priced against the sword above (3 bar / 1
  // plank): a halberd is more head and more haft, a spear is mostly haft with
  // a point on it — so one costs more iron than the sword and the other less,
  // and both cost more timber. Same forge station and same 'smithing' gate as
  // every other weapon, so neither jumps the quest line.
  {
    id: 'halberd', name: 'Halberd', icon: '🔱', output: 'halberd', outputCount: 1,
    cost: { iron_bar: 4, plank: 3 }, station: 'forge', skill: 'smithing', skillXp: 55,
    requiresUnlock: 'smithing',
  },
  {
    id: 'spear', name: 'Spear', icon: '🗡️', output: 'spear', outputCount: 1,
    cost: { iron_bar: 2, plank: 3 }, station: 'forge', skill: 'smithing', skillXp: 35,
    requiresUnlock: 'smithing',
  },
  {
    id: 'shield', name: 'Kingdom Shield', icon: '🛡️', output: 'shield', outputCount: 1,
    cost: { iron_bar: 2, plank: 2 }, station: 'forge', skill: 'smithing', skillXp: 35,
    requiresUnlock: 'smithing',
  },
  {
    id: 'helmet', name: 'Iron Helm', icon: '🪖', output: 'helmet', outputCount: 1,
    cost: { iron_bar: 2, plank: 1 }, station: 'forge', skill: 'smithing', skillXp: 30,
    requiresUnlock: 'smithing',
  },
  {
    id: 'chestplate', name: 'Iron Chestplate', icon: '🦺', output: 'chestplate', outputCount: 1,
    cost: { iron_bar: 4, plank: 1 }, station: 'forge', skill: 'smithing', skillXp: 45,
    requiresUnlock: 'smithing',
  },
  // Wave 9 · the two plate tiers above it. Each RE-FORGES the tier below
  // rather than starting from bare bar: the ladder then reads as one plate you
  // keep improving (and the Armory can never end up holding a Castle-Crested
  // plate by someone who never made an iron one), which is also why the costs
  // look small next to what they're worth — 8 bar and 2 plank all-in for the
  // Forged, 14 and 4 for the Crested. Same forge station and `smithing` gate
  // as every other armor piece, so neither jumps the quest line.
  {
    id: 'chestplate_forged', name: 'Forged Plate', icon: '🔗', output: 'chestplate_forged', outputCount: 1,
    cost: { chestplate: 1, iron_bar: 4, plank: 1 }, station: 'forge', skill: 'smithing', skillXp: 70,
    requiresUnlock: 'smithing',
  },
  {
    id: 'chestplate_crested', name: 'Castle-Crested Plate', icon: '🏰', output: 'chestplate_crested', outputCount: 1,
    cost: { chestplate_forged: 1, iron_bar: 6, plank: 2 }, station: 'forge', skill: 'smithing', skillXp: 100,
    requiresUnlock: 'smithing',
  },
  // Wave 49 (C1) · the sword and halberd get the exact same "re-forge the
  // tier below" chain the chestplate above pioneered: each tier consumes ONE
  // of the tier under it plus more bar and plank, so the ladder reads as one
  // weapon you keep improving, never three independent recipes off bare bars
  // (see combat.ts's MELEE_TIERS header for why the stats stay a fair
  // tradeoff at every rung). Costs track the chestplate chain's own ratio —
  // roughly 2x/3.75x raw all-in, 1.5x/2.5x skillXp — rounded to clean
  // numbers the same way 70/100 aren't exact multiples of chestplate's own
  // base cost either. Same forge station and `smithing` gate as every other
  // weapon recipe, so neither jumps the quest line. Spear stays untiered —
  // a clean future item rather than an invented curve under time pressure.
  {
    id: 'sword_forged', name: 'Forge the Sword', icon: '🔗', output: 'sword_forged', outputCount: 1,
    cost: { sword: 1, iron_bar: 3, plank: 1 }, station: 'forge', skill: 'smithing', skillXp: 60,
    requiresUnlock: 'smithing',
  },
  {
    id: 'sword_crested', name: 'Crest the Sword', icon: '👑', output: 'sword_crested', outputCount: 1,
    cost: { sword_forged: 1, iron_bar: 5, plank: 2 }, station: 'forge', skill: 'smithing', skillXp: 100,
    requiresUnlock: 'smithing',
  },
  {
    id: 'halberd_forged', name: 'Forge the Halberd', icon: '🔗', output: 'halberd_forged', outputCount: 1,
    cost: { halberd: 1, iron_bar: 4, plank: 3 }, station: 'forge', skill: 'smithing', skillXp: 85,
    requiresUnlock: 'smithing',
  },
  {
    id: 'halberd_crested', name: 'Crest the Halberd', icon: '👑', output: 'halberd_crested', outputCount: 1,
    cost: { halberd_forged: 1, iron_bar: 6, plank: 5 }, station: 'forge', skill: 'smithing', skillXp: 140,
    requiresUnlock: 'smithing',
  },
  // Wave 50 (C4) · enchanting. NOT another rung on the tier chain above (no
  // `sword`/`halberd` in its own cost, consumes nothing) — a permanent,
  // orthogonal +10% multiply combat.ts's meleeStatsFor applies on top of
  // whichever tier is currently worn (base..legendary), so it composes with
  // C2's new tiers for free. Priced by dyes.ts's own "how hard to get hold
  // of, not how it looks" logic, using the SAME two ordinary gatherables
  // Tyrian purple (the dearest dye in the realm) spends — herb and flowers —
  // at higher quantities (8/8 vs. Tyrian's 5/3), plus an iron_bar cost that
  // deliberately exceeds even the Crested tier's own re-forge cost (6->8
  // sword, 6->9 halberd) and the highest skillXp of any recipe in the game.
  // No gold cost: a full read of every recipe above confirms gold is never
  // spent anywhere in this economy, only earned — inventing that mechanic
  // here would be new, unproven plumbing this feature doesn't need.
  {
    id: 'sword_rune', name: 'Enchant the Sword', icon: '🔮', output: 'sword_rune', outputCount: 1,
    cost: { iron_bar: 8, herb: 8, flowers: 8 }, station: 'forge', skill: 'smithing', skillXp: 150,
    requiresUnlock: 'smithing',
  },
  {
    id: 'halberd_rune', name: 'Enchant the Halberd', icon: '🔮', output: 'halberd_rune', outputCount: 1,
    cost: { iron_bar: 9, herb: 8, flowers: 8 }, station: 'forge', skill: 'smithing', skillXp: 160,
    requiresUnlock: 'smithing',
  },
  // ---- campfire ----
  {
    id: 'cooked_fish', name: 'Cook Fish', icon: '🍖', output: 'cooked_fish', outputCount: 1,
    cost: { fish: 1 }, station: 'campfire', skill: 'fishing', skillXp: 8,
    requiresUnlock: 'fishing',
  },
  {
    id: 'bread', name: 'Bake Bread', icon: '🍞', output: 'bread', outputCount: 1,
    cost: { wheat: 2 }, station: 'campfire', skill: 'farming', skillXp: 10,
  },
  // Wave 9 · cooking depth. Three dishes above bread and cooked fish, built
  // ENTIRELY from ingredients the world already yields: wheat off a farm plot,
  // fish off the pond, herb and flowers off a node or a craft side-good
  // (attributes.ts's SIDE_GOODS). Deliberately no new gatherable — a new
  // resource-node kind would touch ResourceNodeState's own type union and the
  // gather/render path, which is a mechanic, not the content this asked for.
  //
  // Flowers in particular had never had a food use at all (only the two
  // draughts), and the tart is the answer: petals in a tart is exactly what a
  // medieval kitchen did with them. The stew takes RAW fish rather than
  // cooked, so it competes with Cook Fish for the same catch instead of
  // stacking on top of it. Ladder of restore values lives in items.ts EDIBLES.
  {
    id: 'pottage', name: 'Simmer Herb Pottage', icon: '🥣', output: 'pottage', outputCount: 1,
    cost: { herb: 2, wheat: 1 }, station: 'campfire', skill: 'farming', skillXp: 12,
  },
  {
    id: 'fish_stew', name: "Fisherman's Stew", icon: '🍲', output: 'fish_stew', outputCount: 1,
    cost: { fish: 2, herb: 1, wheat: 1 }, station: 'campfire', skill: 'fishing', skillXp: 22,
    requiresUnlock: 'fishing',
  },
  {
    id: 'blossom_tart', name: 'Bake Blossom Tart', icon: '🥧', output: 'blossom_tart', outputCount: 1,
    cost: { wheat: 3, flowers: 2, herb: 1 }, station: 'campfire', skill: 'farming', skillXp: 30,
  },
  // ---- alchemy (campfire) ----
  {
    id: 'potion_heal', name: 'Brew Healing Draught', icon: '🧪', output: 'potion_heal', outputCount: 1,
    cost: { herb: 2, flowers: 1 }, station: 'campfire', skill: 'farming', skillXp: 14,
  },
  {
    id: 'potion_stamina', name: 'Brew Stamina Draught', icon: '⚡', output: 'potion_stamina', outputCount: 1,
    cost: { herb: 2 }, station: 'campfire', skill: 'farming', skillXp: 14,
  },
  {
    id: 'potion_nightvision', name: 'Brew Night-Vision', icon: '🌙', output: 'potion_nightvision', outputCount: 1,
    cost: { herb: 3, flowers: 1 }, station: 'campfire', skill: 'farming', skillXp: 18,
  },
  // ---- dyes (campfire) ----
  // Wave 9. Same station and same `farming` skill as the draughts directly
  // above, for the same reason: a dye vat is a pot of plants over a fire, and
  // this game has no other "boil something" station. Each is spent ONCE to
  // open a palette row for the rest of the save (data/dyes.ts explains why
  // once rather than per-recolour). Priced by how hard the colour is to get
  // hold of, not by how it looks: woad is a common flower, madder wants ore
  // for its rust, bark wants timber and a long boil, and Tyrian purple is the
  // dearest dye in the realm and costs like it. No `requiresUnlock` — the
  // ingredients gate them honestly (madder can't be brewed before you're
  // mining ore) and no quest line has ever mentioned dye.
  {
    id: 'dye_woad', name: 'Steep Woad Dye', icon: '🔵', output: 'dye_woad', outputCount: 1,
    cost: { flowers: 3, herb: 1 }, station: 'campfire', skill: 'farming', skillXp: 16,
  },
  {
    id: 'dye_madder', name: 'Steep Madder Dye', icon: '🟠', output: 'dye_madder', outputCount: 1,
    cost: { flowers: 2, iron_ore: 2 }, station: 'campfire', skill: 'farming', skillXp: 20,
  },
  {
    id: 'dye_bark', name: 'Boil Bark Dye', icon: '🟤', output: 'dye_bark', outputCount: 1,
    cost: { wood: 4, herb: 1 }, station: 'campfire', skill: 'farming', skillXp: 16,
  },
  {
    id: 'dye_tyrian', name: 'Steep Tyrian Dye', icon: '🟣', output: 'dye_tyrian', outputCount: 1,
    cost: { flowers: 5, herb: 3 }, station: 'campfire', skill: 'farming', skillXp: 28,
  },
];

// Shared by gameStore's repairTool action AND both repair-preview UIs
// (Panels.tsx's Crafting-book Repair section, StationMenuPanel.tsx's
// quick-menu) so the displayed/afford-checked cost can never drift from the
// cost actually charged — before Wave 52 (D3) the two UI copies hardcoded
// the base 0.3 fraction and never looked at the smithing3/smithing4 talents
// at all, so a player with either repair-discount talent could see (and be
// gated on) a HIGHER preview cost than what repairTool would really charge.
//
// The `Math.max(1, ...)` per-ingredient floor also used to make Guild Rates
// (0.15) and Master Forge (0.05) charge identically for every real recipe:
// every ingredient quantity in this file tops out at 9, so a twentieth of it
// rounds to 0 and gets floored back up to 1 exactly like a much bigger
// fraction would. Flooring only the OVERALL total (never per-ingredient)
// fixes that: multi-ingredient recipes (the enchant runes, the crested
// armor/weapon tiers) now genuinely cost less material at Master Forge than
// at Guild Rates, and a repair can still never be entirely free — if every
// ingredient rounds to 0, exactly 1 unit of the single priciest ingredient
// is charged instead of 1 of every ingredient.
export function repairCostFor(id: ItemId, skillTree: string[]): Partial<Record<ItemId, number>> {
  const recipe = RECIPES.find((r) => r.output === id);
  // the axe is a starting tool with no recipe of its own (never crafted),
  // so it has no cost to take a fraction of — give it a flat, thematic fallback
  const baseCost: Partial<Record<ItemId, number>> = recipe?.cost ?? (id === 'axe' ? { wood: 3 } : {});
  const entries = Object.entries(baseCost) as [ItemId, number][];
  if (entries.length === 0) return {};
  // Guild Rates talent (smithing3): repairs at half the usual fraction.
  // Master Forge mastery talent (smithing4): a twentieth of materials.
  const frac = skillTree.includes('smithing4') ? TALENT_FX.smithing4.repairShare
    : skillTree.includes('smithing3') ? TALENT_FX.smithing3.repairShare : BASE_FX.repairShare;
  const cost: Partial<Record<ItemId, number>> = {};
  for (const [k, n] of entries) {
    const scaled = Math.round(n * frac);
    if (scaled > 0) cost[k] = scaled;
  }
  if (Object.keys(cost).length === 0) {
    const [priciest] = [...entries].sort((a, b) => b[1] - a[1])[0];
    cost[priciest] = 1;
  }
  return cost;
}

export const STATION_LABELS: Record<Recipe['station'], string> = {
  hand: 'By hand',
  workbench: 'Workbench',
  forge: 'Forge',
  campfire: 'Campfire',
};

export const STATION_TABS: { id: Recipe['station']; label: string; icon: string }[] = [
  { id: 'hand', label: 'By Hand', icon: '✋' },
  { id: 'workbench', label: 'Workbench', icon: '🔨' },
  { id: 'forge', label: 'Forge', icon: '🏭' },
  { id: 'campfire', label: 'Campfire', icon: '🔥' },
];

// shown next to a locked recipe — which quest-line unlock it's actually
// waiting on, shared between the full Crafting book and the focused
// per-station quick-menu (StationMenuPanel.tsx)
export const UNLOCK_HINTS: Record<string, string> = {
  mining: 'finish the quest "Stone Age"',
  smithing: 'finish the quest "Forge Ahead"',
  fishing: 'finish the quest "Cozy Beginnings"',
  building2: 'finish the quest "Cozy Beginnings"',
};
