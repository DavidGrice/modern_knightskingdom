// CLN-21 · the errand pools that belong to no NpcDef (Cedric's war council, the guild halls), moved verbatim
// out of data/npcs.ts.
import type { SideQuestDef } from '../cast/types';

// Cedric's war council (Phase 20 4b): rebellion errands offered only to his
// sworn bannermen at the camp beneath The Rival Castle (see ParleyPanel's
// war-council branch). He isn't an NpcDef — his camp/boss-fight life cycle
// is its own system — so his errands live here and every side-quest lookup
// goes through sideQuestsOf() instead of NPC_BY_ID directly.
export const CEDRIC_WAR_QUESTS: SideQuestDef[] = [
  {
    // Wave 34 (G6.8) · same bug as k_iron_levy (cast/court.ts) — iron_bar is a
    // craft-only recipe output, never raw-harvested, so a `gather`-kind
    // objective against it could never complete.
    id: 'ced_iron', kind: 'craft', target: 'iron_bar', need: 2,
    label: 'Smelt 2 iron bars for the forges of the rebellion',
    xpSkill: 'smithing', xp: 45, rewardItems: { gold: 24 },
  },
  {
    id: 'ced_royals', kind: 'kill', target: 'royal', need: 3,
    label: 'Defeat 3 royal knights when they raid your homestead',
    xpSkill: 'combat', xp: 130, rewardItems: { gold: 30 },
  },
  {
    id: 'ced_stone', kind: 'gather', target: 'stone', need: 8,
    label: 'Mine 8 stone for the siege engines',
    xpSkill: 'mining', xp: 40, rewardItems: { iron_ore: 3, gold: 20 },
  },
];

// Wave 22: each guild's own repeatable errand pool, offered only to members
// (the membership check lives in gameStore's acceptSideQuest — see its own
// comment). A guild id is not an NpcDef, so this mirrors CEDRIC_WAR_QUESTS'
// shape (a separate pool keyed to a non-NpcDef id) rather than
// EXTRA_SIDE_QUESTS' shape (merged into an existing NPC's own pool) — there
// is no NpcDef to merge into. Chains use `requires` exactly like every other
// pool; every errand targeting a crafted good (plank/iron_bar/cooked_fish)
// deliberately uses `kind: 'craft'` with `target` = the recipe id, NEVER
// `kind: 'gather'` — bumpSideQuest's matchesKind (store/slices/shared.ts) never
// cross-matches craft<->gather, so a gather-kind errand aimed at a craft-only
// item can never have its counter incremented. Wave 34 (G6.8) fixed the five
// real instances this had already shipped with: bd_timber/q_relief
// (allegianceQuests.ts, target plank/bread), k_iron_levy/k_feast (the
// king's own sideQuests, cast/court.ts), and ced_iron (CEDRIC_WAR_QUESTS,
// just above this comment, target iron_bar). This comment used to say
// "q_feast", which was never a real id — the actual one is k_feast.
export const GUILD_QUESTS: Record<string, SideQuestDef[]> = {
  woodsmen: [
    {
      id: 'wm_haul', kind: 'gather', target: 'wood', need: 10,
      label: 'Chop 10 logs for the Lodge',
      xpSkill: 'woodcutting', xp: 35, rewardItems: { plank: 3, gold: 14 },
    },
    {
      id: 'wm_planks', kind: 'craft', target: 'plank', need: 6,
      label: 'Make 6 planks for the Lodge',
      xpSkill: 'woodcutting', xp: 45, rewardItems: { flowers: 2, gold: 20 },
      requires: ['wm_haul'],
    },
    {
      id: 'wm_thin', kind: 'kill', target: 'any', need: 3,
      label: 'Defeat 3 foes to make the woods safe',
      xpSkill: 'combat', xp: 55, rewardItems: { gold: 30 },
      requires: ['wm_planks'],
    },
    // Wave 55 (F2) · "The Long Cut" — a 5-quest narrative arc past the
    // Lodge's original 3, chained off wm_thin exactly like those 3 chain off
    // each other. See GUILD_ARC_REP below for why these (and no other guild
    // quest) grant more than the flat +15 rep every other guild errand does.
    {
      id: 'wm_scout', kind: 'gather', target: 'wood', need: 18,
      label: 'Chop 18 logs to stop the sickness of the trees',
      xpSkill: 'woodcutting', xp: 70, rewardItems: { gold: 28 },
      requires: ['wm_thin'],
    },
    {
      id: 'wm_firebreak', kind: 'build', target: 'fence', need: 6,
      label: 'Build 6 wooden fences to keep the sickness in',
      xpSkill: 'building', xp: 80, rewardItems: { plank: 4, gold: 34 },
      requires: ['wm_scout'],
    },
    {
      id: 'wm_cull', kind: 'kill', target: 'any', need: 5,
      label: 'Defeat 5 foes to make the sick woods safe again',
      xpSkill: 'combat', xp: 95, rewardItems: { gold: 42 },
      requires: ['wm_firebreak'],
    },
    {
      id: 'wm_rebuild', kind: 'craft', target: 'plank', need: 14,
      label: 'Make 14 planks to repair what the sickness spoiled',
      xpSkill: 'woodcutting', xp: 110, rewardItems: { gold: 50 },
      requires: ['wm_cull'],
    },
    {
      id: 'wm_warden', kind: 'build', target: 'tower', need: 1,
      label: 'Build a watch tower to become Warden of the Timberline',
      xpSkill: 'building', xp: 150, rewardItems: { gold: 80, spear: 1 },
      requires: ['wm_rebuild'],
    },
  ],
  miners: [
    {
      id: 'mn_haul', kind: 'gather', target: 'stone', need: 10,
      label: 'Mine 10 stone for the Brotherhood',
      xpSkill: 'mining', xp: 35, rewardItems: { iron_ore: 2, gold: 14 },
    },
    {
      id: 'mn_ore', kind: 'gather', target: 'iron_ore', need: 6,
      label: 'Mine 6 iron ore for the Brotherhood',
      xpSkill: 'mining', xp: 50, rewardItems: { stone: 3, gold: 22 },
      requires: ['mn_haul'],
    },
    {
      id: 'mn_bars', kind: 'craft', target: 'iron_bar', need: 3,
      label: 'Smelt 3 iron bars for the Brotherhood',
      xpSkill: 'smithing', xp: 60, rewardItems: { gold: 34 },
      requires: ['mn_ore'],
    },
    // Wave 55 (F2) · "Down the Old Shaft" — see wm_scout's comment above.
    {
      id: 'mn_seal', kind: 'gather', target: 'stone', need: 18,
      label: 'Mine 18 stone to make the old shaft safe',
      xpSkill: 'mining', xp: 70, rewardItems: { gold: 28 },
      requires: ['mn_bars'],
    },
    {
      id: 'mn_break', kind: 'craft', target: 'iron_bar', need: 5,
      label: 'Smelt 5 iron bars for the tools that open the old shaft',
      xpSkill: 'smithing', xp: 85, rewardItems: { iron_ore: 3, gold: 35 },
      requires: ['mn_seal'],
    },
    {
      id: 'mn_delve', kind: 'kill', target: 'any', need: 5,
      label: 'Defeat 5 foes to keep the miners safe',
      xpSkill: 'combat', xp: 95, rewardItems: { gold: 42 },
      requires: ['mn_break'],
    },
    {
      id: 'mn_vein', kind: 'gather', target: 'iron_ore', need: 16,
      label: 'Mine 16 more iron ore for the Brotherhood',
      xpSkill: 'mining', xp: 115, rewardItems: { gold: 55 },
      requires: ['mn_delve'],
    },
    {
      id: 'mn_warden', kind: 'craft', target: 'iron_bar', need: 8,
      label: 'Smelt 8 iron bars to become Warden of the Old Ruins',
      xpSkill: 'smithing', xp: 150, rewardItems: { gold: 80, chestplate_forged: 1 },
      requires: ['mn_vein'],
    },
  ],
  anglers: [
    {
      id: 'an_catch', kind: 'gather', target: 'fish', need: 6,
      label: 'Catch 6 fish for the Circle',
      xpSkill: 'fishing', xp: 35, rewardItems: { gold: 14 },
    },
    {
      id: 'an_smoke', kind: 'craft', target: 'cooked_fish', need: 4,
      label: 'Cook 4 fish for the Circle',
      xpSkill: 'fishing', xp: 45, rewardItems: { gold: 22 },
      requires: ['an_catch'],
    },
    {
      id: 'an_stew', kind: 'craft', target: 'fish_stew', need: 2,
      label: "Cook 2 pots of Fisherman's Stew for the Circle",
      xpSkill: 'fishing', xp: 55, rewardItems: { gold: 32 },
      requires: ['an_smoke'],
    },
    // Wave 55 (F2) · "The Long Wait" — see wm_scout's comment above.
    {
      id: 'an_mentor', kind: 'gather', target: 'fish', need: 14,
      label: 'Catch 14 fish to show the new members how it is done',
      xpSkill: 'fishing', xp: 70, rewardItems: { gold: 28 },
      requires: ['an_stew'],
    },
    {
      id: 'an_teach', kind: 'craft', target: 'cooked_fish', need: 8,
      label: 'Cook 8 fish for the new members',
      xpSkill: 'fishing', xp: 85, rewardItems: { gold: 35 },
      requires: ['an_mentor'],
    },
    {
      id: 'an_storm', kind: 'kill', target: 'any', need: 4,
      label: 'Defeat 4 foes before they scare all the fish away',
      xpSkill: 'combat', xp: 90, rewardItems: { gold: 40 },
      requires: ['an_teach'],
    },
    {
      id: 'an_bigcatch', kind: 'gather', target: 'fish', need: 20,
      label: 'Catch 20 more fish for the Circle',
      xpSkill: 'fishing', xp: 110, rewardItems: { gold: 50 },
      requires: ['an_storm'],
    },
    {
      id: 'an_legend', kind: 'craft', target: 'fish_stew', need: 5,
      label: "Cook 5 pots of Fisherman's Stew to become Master of the Circle",
      xpSkill: 'fishing', xp: 150, rewardItems: { gold: 80, potion_stamina: 1 },
      requires: ['an_bigcatch'],
    },
  ],
  builders: [
    {
      id: 'bg_haul', kind: 'gather', target: 'stone', need: 10,
      label: 'Mine 10 stone for the Siege Camp',
      xpSkill: 'mining', xp: 35, rewardItems: { plank: 3, gold: 14 },
    },
    {
      id: 'bg_fences', kind: 'build', target: 'fence', need: 4,
      label: 'Build 4 wooden fences for the Siege Camp',
      xpSkill: 'building', xp: 45, rewardItems: { stone: 3, gold: 22 },
      requires: ['bg_haul'],
    },
    {
      id: 'bg_tower', kind: 'build', target: 'tower', need: 1,
      label: 'Build a watch tower for the Guild',
      xpSkill: 'building', xp: 90, rewardItems: { iron_bar: 2, gold: 50 },
      requires: ['bg_fences'],
    },
    // Wave 55 (F2) · "Raise the Works" — see wm_scout's comment above.
    {
      id: 'bg_survey', kind: 'gather', target: 'stone', need: 18,
      label: 'Mine 18 stone for the next towers of the Guild',
      xpSkill: 'mining', xp: 70, rewardItems: { gold: 28 },
      requires: ['bg_tower'],
    },
    {
      id: 'bg_walls', kind: 'build', target: 'fence', need: 8,
      label: 'Build 8 wooden fences for the new building site',
      xpSkill: 'building', xp: 85, rewardItems: { stone: 4, gold: 35 },
      requires: ['bg_survey'],
    },
    {
      id: 'bg_clear', kind: 'kill', target: 'any', need: 5,
      label: 'Defeat 5 foes to keep the builders safe',
      xpSkill: 'combat', xp: 90, rewardItems: { gold: 40 },
      requires: ['bg_walls'],
    },
    {
      id: 'bg_second_tower', kind: 'build', target: 'tower', need: 1,
      label: 'Build a second watch tower for the Guild',
      xpSkill: 'building', xp: 120, rewardItems: { iron_bar: 2, gold: 55 },
      requires: ['bg_clear'],
    },
    {
      id: 'bg_joiner', kind: 'gather', target: 'stone', need: 30,
      label: 'Mine 30 stone to become Warden of the Siege Works',
      xpSkill: 'building', xp: 150, rewardItems: { gold: 80, halberd_forged: 1 },
      requires: ['bg_second_tower'],
    },
  ],
  knights: [
    {
      id: 'kn_patrol', kind: 'kill', target: 'any', need: 3,
      label: 'Defeat 3 foes for the Order',
      xpSkill: 'combat', xp: 50, rewardItems: { gold: 20 },
    },
    {
      id: 'kn_bandits', kind: 'kill', target: 'bandit', need: 4,
      label: 'Defeat 4 bandits to make the tourney road safe',
      xpSkill: 'combat', xp: 80, rewardItems: { iron_bar: 1, gold: 32 },
      requires: ['kn_patrol'],
    },
    {
      id: 'kn_hard', kind: 'kill', target: 'skeleton', need: 5,
      label: 'Defeat 5 skeletons for the Order',
      xpSkill: 'combat', xp: 110, rewardItems: { gold: 50 },
      requires: ['kn_bandits'],
    },
    // Wave 55 (F2) · "The Muster" — see wm_scout's comment above.
    // kn_drill/kn_champion reuse 'joust'/'duel', already proven decoupled
    // from a specific giver (the joust with Richard, tilt/lists.ts, and Storm's
    // resolveDuel() both call bumpErrand against whatever
    // errand is active, same as r_lists/s_firstblood) — no new mechanic.
    {
      id: 'kn_muster', kind: 'kill', target: 'bandit', need: 5,
      label: 'Defeat 5 more bandits for the Order',
      xpSkill: 'combat', xp: 90, rewardItems: { gold: 35 },
      requires: ['kn_hard'],
    },
    {
      id: 'kn_drill', kind: 'joust', target: 'any', need: 3,
      label: 'Land 3 hits with the lance when you joust at the Tourney Grounds',
      xpSkill: 'combat', xp: 95, rewardItems: { gold: 38 },
      requires: ['kn_muster'],
    },
    {
      id: 'kn_hunt', kind: 'kill', target: 'skeleton', need: 6,
      label: 'Defeat 6 more skeletons for the Order',
      xpSkill: 'combat', xp: 105, rewardItems: { gold: 45 },
      requires: ['kn_drill'],
    },
    {
      id: 'kn_command', kind: 'kill', target: 'any', need: 8,
      label: 'Defeat 8 foes to show that you can lead',
      xpSkill: 'combat', xp: 125, rewardItems: { gold: 60 },
      requires: ['kn_hunt'],
    },
    {
      id: 'kn_champion', kind: 'duel', target: 'any', need: 2,
      label: 'Win 2 duels against Princess Storm to become Champion of the Order',
      xpSkill: 'combat', xp: 150, rewardItems: { gold: 80, sword_crested: 1 },
      requires: ['kn_command'],
    },
  ],
};

/** Wave 55 (F2) · the only guild quests that grant more than the flat +15
 *  rep every one of the original 15 guild errands earns (turnInSideQuest,
 *  store/slices/questSlice.ts). Sized so each guild's 5-quest arc — 20+24+26+32+38 = 140,
 *  plus the pre-existing 3×15 = 45 — totals 185, clearing rank 3's 160
 *  threshold with real margin: before this arc shipped, 45 was the maximum
 *  achievable guild rep in the whole game (turnInSideQuest is the ONLY
 *  rep-granting call site, each of the original 3 quests turns in once),
 *  meaning ranks 2 and 3 — and Wave 52/D4's max-rank vendor rows — were
 *  mathematically unreachable. Every original quest id is deliberately
 *  absent here so it keeps its exact live +15 via the `?? 15` fallback. */
export const GUILD_ARC_REP: Record<string, number> = {
  wm_scout: 20, wm_firebreak: 24, wm_cull: 26, wm_rebuild: 32, wm_warden: 38,
  mn_seal: 20, mn_break: 24, mn_delve: 26, mn_vein: 32, mn_warden: 38,
  an_mentor: 20, an_teach: 24, an_storm: 26, an_bigcatch: 32, an_legend: 38,
  bg_survey: 20, bg_walls: 24, bg_clear: 26, bg_second_tower: 32, bg_joiner: 38,
  kn_muster: 20, kn_drill: 24, kn_hunt: 26, kn_command: 32, kn_champion: 38,
};
