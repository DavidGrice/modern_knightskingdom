'use client';
// Live per-defender combat state, mirroring the raiderRam/carts leaf-module
// pattern (mutable, not zustand — this changes every frame during a raid and
// never needs to be persisted; only a defender's level/xp/loadout/station on
// the Villager record itself survives a save).
import { attrsOf } from './data/attributes';
import { hasTrait } from './data/companionTraits';
import { chestplateHp } from './data/armor';
import { meleeTierBonus } from './data/melee';
import { LOADOUT_WEAPON } from './data/villagers';
import type { Villager } from './types';
import type { WayUp } from './wayUp';
import { exposeDebug } from '@/lib/debugHooks';

/** what a guard needs from one blow to the next, and from one shot (seconds) */
export const DEFENDER_CD = 1.1, DEFENDER_BOW_CD = 1.6;

export interface DefenderState {
  x: number; z: number;
  /** the height of his feet, wherever he is */
  y: number;
  /** how far over the bare ground he stands, on foot (game/walking.ts) */
  lift?: number;
  postX: number; postY: number; postZ: number;
  /** up on a wall or a tower, or on his way there or back: how far along the way up to it he is (game/guardPost.ts). Null on
   *  the ground, and undefined until his figure is drawn, which has him start out at his post */
  climb?: { way: WayUp; gone: number } | null;
  /** too far up for raiders on the ground to reach him */
  elevated: boolean;
  /** both Infinity until his figure is drawn, which holds them to his real full health (healthOf): whoever reads
   *  them before that takes the least of the two */
  hp: number; maxHp: number;
  /** how much of it the great hall's pictures give him (`healthOf`) */
  given?: number;
  state: 'ok' | 'downed';
  downedUntil: number; // ms by the game's clock (game/clock.ts)
  attackCd: number;
  hurtCd: number; // separate cooldown for taking retaliation damage
  /** he has somebody to fight, or is on his way to where the player calls the guard: no time to talk (game/villageTalk.ts) */
  busy?: boolean;
}

export const defenderState: Record<string, DefenderState> = {};

/** a guard's feet: up on his post or on the way there, or on the homestead's ground */
export const guardAt = ({ x, y, z }: DefenderState): { x: number; y: number; z: number } => ({ x, y, z });

/** How long a fighter knocked out stays down, ms of play: a defender, a villager (game/villagerCombat.ts) or Tam
 *  (game/companion.ts), downed by game/enemyAi/blows.ts. */
export const DOWNED_RECOVER_MS = 45000;

// Phase 24C — the captain's standing order, applied to ALL defenders at once.
// Wave 23 — per-defender overrides on top (`overrides`): the fleet order
// stays the default every defender answers to, but any one of them can be
// dedicated to their own standing order via the roster (the roster),
// which wins for that defender until cleared. Session-tactical state, not
// persisted: a reload rallies everyone back to their normal patrol.
// G-08 · 'rally': hold the point the player planted (`rally`, game/rally.ts) and fight what comes within reach of it.
export type DefenderOrder = 'patrol' | 'follow' | 'attack' | 'scout' | 'rally';
export const defenderOrders: {
  order: DefenderOrder; overrides: Record<string, DefenderOrder>;
  /** the rally point, planted at the player's look point with the order (data/defenderOrders.ts); null until then */
  rally: { x: number; z: number } | null;
} = {
  order: 'patrol',
  overrides: {},
  rally: null,
};

/** The order this specific defender actually obeys: their own roster
 *  override if one is set, else the fleet's standing (radial) order. The
 *  one place both Defenders.tsx and the HUD chip should read from — reading
 *  `defenderOrders.order` directly would skip a defender's override. */
export function orderFor(villagerId: string): DefenderOrder {
  return defenderOrders.overrides[villagerId] ?? defenderOrders.order;
}
// scout reports: enemy ids already called out, so each hostile is announced once
export const scoutReported = new Set<number>();

/** G-08 · the courage of the garrison, scaling every defender's blow: neutral (1.0) without what the great hall gives them and what they are content with (contentment.ts's courageOf) */
export const COURAGE_NEUTRAL = 1;

/** What one swing from this defender takes off a raider.
 *
 *  Extracted here (Wave 11, phase 7) from the inline expression that lived in
 *  `Defenders.tsx`'s own attack branch, unchanged term for term — the AI
 *  reasoner's `engage_threat` action (`src/ai/actions/engageThreat.ts`) needs
 *  the SAME number, and NPC_AI_SPEC §0.2's "one arbiter" argument applies to a
 *  damage formula as much as to a decision: two copies of this would drift the
 *  first time Courage or a trait was retuned, and the divergence would show up
 *  as "defenders hit differently depending on which system happens to be
 *  driving them", which is close to unfindable.
 *
 *  A bare-handed defender (`loadout` undefined — the Armory rework's default)
 *  hits at the weaker fists tier on purpose; Courage (data/attributes.ts) and
 *  the Riposte companion trait each add their own steel. Lives in this leaf
 *  module rather than in `Defenders.tsx` so both callers can reach it without
 *  either importing a React component.
 *
 *  G-08 · a forged, crested or legendary weapon adds what that tier adds to a blow with an iron one (data/melee.ts's
 *  meleeTierBonus: a Forged Sword +0.5, a Legendary Halberd +2.25), and the garrison's `courage` scales the whole blow:
 *  that, and `plus`, are what King Leo's Lion in the great hall gives them (mosaic/gifts.ts's guardTimes and
 *  guardMeleePlus). How every term stacks is said once, at garrisonBalance.ts's head. */
export function defenderStrike(v: Villager, courage = COURAGE_NEUTRAL, plus = 0): number {
  const level = v.level ?? 1;
  const meleeBase = v.loadout ? 3 : 1;
  const weapon = v.loadout ? LOADOUT_WEAPON[v.loadout] : undefined;
  return ((v.loadout === 'bow' ? 2 : meleeBase) + level
    + Math.floor((attrsOf(v.id).courage - 5) / 3)
    + (hasTrait(v, 'def_riposte') ? 1 : 0)
    + (weapon ? meleeTierBonus(weapon, v.loadoutTier ?? 'base') : 0) + plus) * courage;
}

/** G-08 · a defender's full health (moved from Defenders.tsx unchanged, for garrisonBalance.ts to read the same
 *  number): 18, 6 a level, and flat on top of it the Shieldwall trait's 8, the plate's tier (data/armor.ts: iron 6,
 *  forged 10, castle-crested 16; a legacy `true` is iron) and a helmet's 3; and `plus`, from the Lion in the great hall
 *  (mosaic/gifts.ts's guardHealthPlus). */
export function defenderMaxHp(v: Villager, plus = 0): number {
  return 18 + (v.level ?? 1) * 6 + (hasTrait(v, 'def_shieldwall') ? 8 : 0)
    + chestplateHp(v.gear) + (v.gear?.helmet ? 3 : 0) + plus;
}

/** The health he has now, once his full health is what it is to be. What the pictures give he has at once, and it goes
 *  with them, though never the last of it: nobody heals a guard who stands, so a higher full health alone would be worth
 *  nothing to him. (Whatever else raises it, a plate put on or a level, is not filled: a plate off and on would heal him.) */
export function healthOf(ds: DefenderState, v: Villager, plus: number): number {
  const more = plus - (ds.given ?? plus);
  ds.given = plus;
  if (ds.state === 'ok') ds.hp = Math.max(Math.min(ds.hp, 1), ds.hp + more);
  ds.maxHp = defenderMaxHp(v, plus);
  ds.hp = Math.min(ds.hp, ds.maxHp); // (while he is not drawn, Infinity: in full health)
  return ds.hp;
}

export function registerDefender(id: string, postX: number, postY: number, postZ: number): DefenderState {
  if (!defenderState[id]) {
    defenderState[id] = {
      x: postX, y: postY, z: postZ, postX, postY, postZ, elevated: false,
      hp: Infinity, maxHp: Infinity, state: 'ok', downedUntil: 0, attackCd: 0, hurtCd: 0,
    };
  }
  return defenderState[id];
}

/** CLN-04 · session start (newGame / new-game-plus / loadFromSave). `defenderState`
 *  is never garbage-collected and the enemies' AI (game/enemyAi/targeting.ts) targets EVERY entry in it, so a
 *  defender left over from the last game kept absorbing raiders as an invisible
 *  ghost, and a reused id came back wounded/downed at its old position.
 *
 *  Lifecycle: DefenderFigure registers its entry in a useMemo keyed on the
 *  villager id and keeps mutating that same object for as long as it stays
 *  mounted — so an entry whose id is still a defender in the NEW roster
 *  (`keepIds`) is reset IN PLACE and kept in the registry (deleting it would
 *  orphan the mounted figure's object and enemies would stop seeing that
 *  defender). Every other entry has no figure that will ever be mounted for it,
 *  so it is deleted. The fleet order, per-defender overrides and scout callouts
 *  are session-tactical ("a reload rallies everyone back to their normal patrol",
 *  per the note on defenderOrders above) and reset with it. */
export function resetDefenders(keepIds: ReadonlySet<string>): void {
  for (const id of Object.keys(defenderState)) {
    if (!keepIds.has(id)) { delete defenderState[id]; continue; }
    const d = defenderState[id];
    d.x = d.postX; d.y = d.postY; d.z = d.postZ;
    d.climb = undefined; d.elevated = false; d.lift = 0;
    // At full health again, whatever that is now: as registerDefender starts him, NOT `d.maxHp`, which is the LAST
    // session's — the save being loaded can give the same id another level or plate. The figure holds it to his real
    // one at its next render, and it does render: a loaded save deserialises to fresh villager objects.
    d.hp = Infinity; d.maxHp = Infinity; d.state = 'ok'; d.downedUntil = 0;
    d.attackCd = 0; d.hurtCd = 0;
  }
  defenderOrders.order = 'patrol';
  defenderOrders.rally = null;
  for (const id of Object.keys(defenderOrders.overrides)) delete defenderOrders.overrides[id];
  scoutReported.clear();
}

exposeDebug('__kkdefenders', defenderState);
exposeDebug('__kkorders', defenderOrders);
