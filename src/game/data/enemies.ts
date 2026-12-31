// CLN-11 · split out of game/combat.ts unchanged: what an enemy kind IS — its health, label, the XP it is worth,
// how hard and how often it hits, and what it may be carrying. Pure data; combat.ts re-exports the public names.
// CLN-13 · and how hard it batters a wall, what it looks like, and its voice when it falls (were Enemies.tsx's).
import type { Way } from '../combat/ways';
import type { FigureLook, ItemId } from '../types';
import type { BarkLine } from '@/lib/audioCatalog';
import { aName } from '@/lib/words';
import { originalLook } from './minifigs';

// 'royal' = the crown's knights, raiding only players who pledged to Cedric
// (Phase 19's alliance branch) — sturdier than a bandit, softer than Gilbert.
// 'mountedRaider' (Wave 36, A3) = Cedric's own war party riding his two
// tethered chargers (l7339231/l7339232, CedricCamp.tsx) — see EnemyFigure.tsx
// for the mount.
// Wave 37 (A3 remainder) · the last three of the roster's A3 item: 'caster'
// (a ranged spellcaster — see fireSpellBolt, combat/projectiles.ts), 'shieldedElite' (blocks
// most frontal damage — see isFrontalHit, combat/shield.ts), 'siegeCrew' (mans a real
// Wave-35 turret asset during Cedric's War Party — see EnemyData.engine).
// 'captain' = who leads an outlaw band's raid (data/captains.ts): somebody of their own, so what they are called, how they
// look and what they fight with is EnemyData.who's. Here is what all of them have in common: Gilbert's numbers and purse,
// to which their rank adds (game/captains.ts).
export type EnemyKind = 'skeleton' | 'bandit' | 'gilbert' | 'cedric' | 'storm' | 'royal' | 'mountedRaider'
  | 'caster' | 'shieldedElite' | 'siegeCrew' | 'captain';

/** max hp per enemy kind (storm is a duel — the very first landed hit ends it) */
export const KIND_HP: Record<EnemyKind, number> = {
  skeleton: 5, bandit: 8, gilbert: 14, cedric: 45, storm: 1, royal: 12, mountedRaider: 16,
  // Wave 37 · a glass cannon (dies in ~2 melee hits — closing the gap is the
  // real counter), a real tank, and a durable-enough gunner
  caster: 6, shieldedElite: 18, siegeCrew: 10, captain: 14,
};

/** a kind's full health, for the aim readout's health bar */
export function maxHpOf(kind: EnemyKind): number {
  return KIND_HP[kind] ?? 1;
}

export const KIND_LABEL: Record<EnemyKind, string> = {
  skeleton: 'Skeleton', bandit: 'Bandit', gilbert: 'Gilbert the Bad', cedric: 'Cedric the Bull', storm: 'Princess Storm', royal: 'Royal Knight',
  mountedRaider: 'Mounted Raider',
  caster: 'Hedge Witch', shieldedElite: 'Shieldbearer', siegeCrew: 'Siege Engineer', captain: 'Outlaw Captain',
};

/** the foes who go by a name of their own */
const NAMED: ReadonlySet<EnemyKind> = new Set(['gilbert', 'cedric', 'storm']);

export const goesByName = (kind: EnemyKind): boolean => NAMED.has(kind);

/** a foe as a sentence tells of it: "a Bandit", but "Gilbert the Bad" */
export const foeNamed = (kind: EnemyKind): string => (NAMED.has(kind) ? KIND_LABEL[kind] : aName(KIND_LABEL[kind]));

export const KIND_XP: Record<EnemyKind, number> = {
  skeleton: 20, bandit: 30, gilbert: 45, cedric: 150, storm: 0, royal: 40, mountedRaider: 55,
  caster: 35, shieldedElite: 42, siegeCrew: 35, captain: 45,
};

/** ranged kills have always paid a small bonus over melee (see stepBolt) */
export const KIND_XP_RANGED: Record<EnemyKind, number> = {
  skeleton: 24, bandit: 34, gilbert: 50, cedric: 165, storm: 0, royal: 45, mountedRaider: 60,
  caster: 40, shieldedElite: 47, siegeCrew: 40, captain: 50,
};

/** melee damage per hit and attack cooldown, by kind — moved here (were
 *  local to Enemies.tsx's own AI loop) so the Bestiary can surface the same
 *  real numbers the fight itself uses, instead of authoring a second,
 *  driftable copy just for display. */
export const ATTACK_DMG: Record<EnemyKind, number> = {
  skeleton: 1, bandit: 1.5, gilbert: 2, cedric: 3, storm: 0, royal: 2, mountedRaider: 2.2,
  // Wave 37 · a caster's melee fallback is deliberately weak (its real
  // threat is fireSpellBolt, combat/projectiles.ts); a shielded elite hits like a veteran;
  // a siege crew's melee-defense is a middling last resort, not its job
  caster: 0.8, shieldedElite: 1.8, siegeCrew: 1.5, captain: 2,
};

export const ATTACK_CD: Record<EnemyKind, number> = {
  skeleton: 1.6, bandit: 1.6, gilbert: 1.5, cedric: 1.3, storm: 1.1, royal: 1.4, mountedRaider: 1.3,
  caster: 1.6, shieldedElite: 1.5, siegeCrew: 1.6, captain: 1.5,
};

/** Cedric's Siege: he breaks and flees at ~20% of his unscaled 45 HP in
 *  every appearance except his own sanctioned final stand — a real fight
 *  first, then he bails, same shape as the bandit morale-break (breaksAndRuns) */
const CEDRIC_FLEE_HP = 9;

/** a captain loses heart at this share of their own full health, however high they have risen; a coward, sooner */
const CAPTAIN_FLEES_AT = 0.25, COWARD_FLEES_AT = 0.5;

/** broken morale (enemyAi/movement.ts's breaksAndRuns): the health at or below which an enemy loses heart and runs — a
 *  bandit at 2, Cedric at CEDRIC_FLEE_HP and a band's captain at a quarter of what they had, or at half of it, but not in a final stand;
 *  -Infinity for every kind that fights to the end. Moved here (G-07) so that the lost-raid resolver counts a broken
 *  raider out of the fight as the world does. `sooner`: a bandit at so much more, for the bull on the player's wall
 *  (mosaic/gifts.ts's heartPlus). */
export function breakPoint({ kind, maxHp, finalStand, way }: { kind: EnemyKind; maxHp: number; finalStand?: boolean; way?: Way }, sooner = 0): number {
  if (kind === 'bandit') return 2 + sooner;
  if (finalStand) return -Infinity;
  return kind === 'cedric' ? CEDRIC_FLEE_HP : kind === 'captain' ? maxHp * (way === 'coward' ? COWARD_FLEES_AT : CAPTAIN_FLEES_AT) : -Infinity;
}

/** J51 follow-up: structural damage per hit against a keep piece — a
 *  different scale from ATTACK_DMG (tuned against the PLAYER's small HP
 *  pool), closer to what the player's own ram/cannon already deal it (a kind
 *  with no entry deals 8 — enemyAi/blows.ts's batterKeep) */
export const RAID_SIEGE_DMG: Partial<Record<EnemyKind, number>> = {
  bandit: 9, gilbert: 12, cedric: 18, royal: 12, mountedRaider: 11,
  caster: 6, shieldedElite: 14, siegeCrew: 12, captain: 12,
};

/** One possible item in an enemy's purse. `chance` is rolled independently per
 *  entry, then a quantity is picked in [min, max] — so a kill can turn up
 *  nothing, a scrap, or a genuinely good haul. */
interface LootEntry { item: ItemId; min: number; max: number; chance: number }

/** what whoever leads a raid of outlaws has on them: better kit, and sometimes a piece of real armor */
const LEADERS_PURSE: LootEntry[] = [
  { item: 'iron_bar', min: 1, max: 2, chance: 0.9 },
  { item: 'plank', min: 2, max: 4, chance: 0.7 },
  { item: 'gold', min: 5, max: 14, chance: 0.8 },
  { item: 'helmet', min: 1, max: 1, chance: 0.15 },
];

/** Per-kind loot tables (2026-07-20). Enemies used to drop a fixed payout —
 *  every skeleton exactly 1 stone, forever — so killing things stopped being
 *  interesting the moment you'd seen each kind once. Each enemy now rolls a
 *  REAL INVENTORY when it spawns (see `rollLoot`, stored on EnemyData), and
 *  that inventory is what drops when it falls. Rolling at spawn rather than at
 *  death means the thing you're fighting genuinely carries what you'll get. */
export const LOOT_TABLES: Record<EnemyKind, LootEntry[]> = {
  // grave-dirt and old bones: mostly stone, the odd forgotten coin
  skeleton: [
    { item: 'stone', min: 1, max: 3, chance: 0.85 },
    { item: 'iron_ore', min: 1, max: 1, chance: 0.15 },
    { item: 'gold', min: 1, max: 2, chance: 0.2 },
    { item: 'herb', min: 1, max: 1, chance: 0.1 },
  ],
  // a road robber carries what they've stolen
  bandit: [
    { item: 'plank', min: 1, max: 3, chance: 0.8 },
    { item: 'iron_ore', min: 1, max: 2, chance: 0.4 },
    { item: 'gold', min: 2, max: 6, chance: 0.5 },
    { item: 'bread', min: 1, max: 1, chance: 0.25 },
    { item: 'bolt', min: 2, max: 5, chance: 0.2 },
    { item: 'leather', min: 1, max: 1, chance: 0.2 },
  ],
  gilbert: LEADERS_PURSE,
  captain: LEADERS_PURSE,
  // Cedric's real reward is the capstone (or, after Wave 38's jailbreak
  // loop, rematch) payout in markCedricDefeated, not this table
  cedric: [],
  storm: [],
  // a fallen knight's purse and kit — a traitor takes what a traitor can
  royal: [
    { item: 'gold', min: 3, max: 9, chance: 0.9 },
    { item: 'iron_ore', min: 1, max: 2, chance: 0.6 },
    { item: 'iron_bar', min: 1, max: 1, chance: 0.3 },
    { item: 'chestplate', min: 1, max: 1, chance: 0.1 },
    { item: 'silver_bar', min: 1, max: 1, chance: 0.25 },
  ],
  // Wave 36 (A3): one of Cedric's own war party, riding his own tethered
  // chargers — a better kit than the men who walk, mirroring gilbert's table
  mountedRaider: [
    { item: 'iron_bar', min: 1, max: 2, chance: 0.9 },
    { item: 'plank', min: 2, max: 4, chance: 0.7 },
    { item: 'gold', min: 5, max: 14, chance: 0.8 },
    { item: 'helmet', min: 1, max: 1, chance: 0.15 },
    { item: 'black_bar', min: 1, max: 1, chance: 0.35 }, // (as his smiths forge it)
  ],
  // Wave 37 · a hedge witch travels light — herbs and a little coin, the
  // occasional stray bolt off a raider she rode with
  caster: [
    { item: 'herb', min: 1, max: 3, chance: 0.7 },
    { item: 'gold', min: 3, max: 8, chance: 0.6 },
    { item: 'bolt', min: 1, max: 2, chance: 0.15 },
  ],
  // a veteran's kit — real armory pieces, not just scrap
  shieldedElite: [
    { item: 'iron_bar', min: 1, max: 2, chance: 0.85 },
    { item: 'gold', min: 4, max: 10, chance: 0.75 },
    { item: 'shield', min: 1, max: 1, chance: 0.12 },
    { item: 'chestplate', min: 1, max: 1, chance: 0.08 },
    { item: 'black_bar', min: 1, max: 1, chance: 0.35 },
  ],
  // an engineer's tools and pay, mirroring gilbert/mountedRaider's own shape
  siegeCrew: [
    { item: 'iron_bar', min: 1, max: 2, chance: 0.8 },
    { item: 'plank', min: 2, max: 4, chance: 0.7 },
    { item: 'gold', min: 3, max: 8, chance: 0.6 },
    { item: 'black_bar', min: 1, max: 2, chance: 0.35 },
  ],
};

/** what each kind looks like (a RiggedFigure config): the original's own people as they are there, and the others in one of
 *  their figures and colours of the game's own — drawn by EnemyFigure.tsx, warmed by preload.ts */
export const KIND_FIGURE: Record<EnemyKind, FigureLook> = {
  skeleton: originalLook('Skeleton', 'minifigskeleton00'),
  bandit: originalLook('Bandit', 'minifigweezil00'),
  // Gilbert the Bad, who leads the raids of no band and keeps Cedric's camp: with his own axe and bull shield
  gilbert: originalLook('Gilbert the Bad', 'minifiggilbertbad01'),
  cedric: originalLook('Cedric the Bull', 'minifigcedricbull00'),
  storm: originalLook('Princess Storm', 'minifigprincessstorm00'),
  // the crown's knights without a name, who come for one sworn to Cedric: another of Richard's donors than the Richard of
  // the court, in King Leo's own blue, white and yellow, so that nobody takes them for bandits
  royal: {
    name: 'Royal Knight', headDonor: 'minifigrichardstrong02', bodyDonor: 'minifigrichardstrong02',
    armColor: 26, handColor: 18, legColor: 150, hipColor: 26,
  },
  // one of Cedric's own war party, on one of his tethered chargers (EnemyFigure.tsx's mount), with a spear to couch
  mountedRaider: originalLook('Mounted Raider', 'minifiggilbertbad02'),
  // in violets (80-83 of the original's palette), which nobody else wears: no common fighter. A donor that neither the
  // player nor a villager can choose.
  caster: {
    name: 'Hedge Witch', headDonor: 'minifigweezil01', bodyDonor: 'minifigweezil01',
    armColor: 82, handColor: 18, legColor: 83, hipColor: 38,
  },
  // Cedric's veteran, with the axe and the bull shield his figure carries in the original, in dark red and near black
  shieldedElite: {
    name: 'Shieldbearer', headDonor: 'minifigcedricbull04', bodyDonor: 'minifigcedricbull04',
    armColor: 23, handColor: 18, legColor: 38, hipColor: 23,
  },
  // one of Gilbert's own veterans, put to the engines of Cedric's war party (CedricSiege.tsx): in leather and soot
  siegeCrew: {
    name: 'Siege Engineer', headDonor: 'minifiggilbertbad03', bodyDonor: 'minifiggilbertbad03',
    armColor: 74, handColor: 18, legColor: 75, hipColor: 46,
  },
  // (each has a look of their own: data/captains.ts)
  captain: originalLook('Outlaw Captain', 'minifiggilbertbad00'),
};

/** a distinct voice bark on defeat, where the original bank has one. G-09 · Gilbert and Cedric fall with their own;
 *  the raiders of the rank and file with the bank's raider voice (snd072, GenB), where a bandit borrowed Weezil's —
 *  heard through barks.ts's gate (game/enemyAi/step.ts). The crown's knights, skeletons and Storm have none. */
export const DEATH_BARK: Partial<Record<EnemyKind, BarkLine>> = {
  bandit: 'random_raider', mountedRaider: 'random_raider', caster: 'random_raider', shieldedElite: 'random_raider',
  siegeCrew: 'random_raider', captain: 'random_raider', gilbert: 'random_gilbert', cedric: 'random_cedric',
};
