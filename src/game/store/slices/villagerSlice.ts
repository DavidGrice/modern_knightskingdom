// CLN-07 · the store's villager slice: recruiting and arrival, jobs and beds, gear, looks and traits, defenders, and
// the villagers' work tick and trade experience. (A dye row is opened for the whole save: the goods slice's unlockDye.)
import type {
  CarrierTier, ChestplateTier, DefenderLoadout, ItemId, PlacedBuilding, ResourceNodeState, Villager, VillagerJob,
} from '../../types';
import { isBuilt, isHomeBuilding } from '../../types';
import { roadEntry } from '../../data/road';
import { arriveByRoad, villagerMobs } from '../../villagerMobs';
import { npcMobs } from '../../npcMobs';
import { isPaidMeanwhile, workSignals } from '../../workSignal';
import { onDayRollover } from '../../dayRollover';
import { eatsHere, hasSupped, isFed, isServed, nextMeal, YOURS } from '../../supper';
import { feastFare } from '../../data/feast';
import { tripSeconds, wellKept } from '../../data/trips';
import { attrsOf, broughtMore, tradeLevelOf, tradeXpOf, SIDE_GOODS } from '../../data/attributes';
import { bedFor, bedsAtHome, isHut } from '../../beds';
import { bestStore } from '../../storage';
import {
  COMPANION_TRAIT_BY_ID, HAUL_TRAIT, SIDE_TRAIT, hasTrait, traitSlots, traitsOwnedInJob,
} from '../../data/companionTraits';
import {
  CARRIER_ITEM, CARRIERS, DEFENDER_LOADOUTS, homeVillagers, isWorkingHours, JOB_BY_ID, JOB_NODE_KIND, LOADOUT_KIND, LOADOUT_WEAPON, livesIn,
  loadoutNeeds, MAX_VILLAGERS, settlementAnchor, tradesFor, unarmed, VILLAGER_NAMES, villagerRequirement, withArmsOf,
} from '../../data/villagers';
import { amountOf, ITEMS } from '../../data/items';
import { missingText } from '../../repair';
import { meleeTierItem, type MeleeTier } from '../../data/melee';
import { CHESTPLATE_BY_TIER, CHESTPLATE_ITEM, chestplateTierOf } from '../../data/armor';
import { BUILDABLE_BY_ID } from '../../data/buildables';
import { buildersWork } from '../../builders';
import { levelFromXp } from '../../data/ranks';
import { audio } from '@/lib/audio';
import { aName, listed } from '@/lib/words';
import { worldEnv } from '../../env';
import { horses, stableHorse, stabledHorses } from '../../riding';
import { itemOf } from '../../crafting/designs';
import { ARMORY, SATCHEL, TAM, handed, heldBy } from '../../crafting/pieces';
import { aNameOf } from '../../crafting/words';
import { seq } from '../storeCounters';
import { given, theirs } from './shared';
import type { GameState } from '../gameStore';
import type { SliceCreator } from './types';

/** L66 · how close a worker has to be for the work to count */
const WORK_RANGE = 6;

/** The player is not in the world they live in. A merchant and a builder have nobody then who has them walk (the others' Agents do:
 *  ai/core/Locomotion.ts), so where they were as the player left says nothing of them, and they are taken to be at their work. */
const isUnseen = (v: Villager, st: GameState): boolean => (v.world ?? null) !== (st.destination ?? null);

/**
 * Is this villager actually somewhere their trade can be plied? Their walk
 * (villagerRoutine.ts) already sends them out to a worksite and back to the
 * stores; this asks whether they have arrived at either end. A worker with no
 * worksite at all (every tree felled) counts as working so the economy does
 * not silently stall on a respawn window.
 */
function villagerAtWork(
  v: Villager,
  st: GameState,
  worldBuildings: PlacedBuilding[],
): boolean {
  // §4 (phase 5, 5.8a): a real GatherAtNode/HaulToDeposit activity in its
  // align/perform phase is a FACT ("reserved on node:17, actively working
  // it"), not an inference from proximity — trust it ahead of the heuristic
  // below rather than running both. Wave 10 widened who can set it: the two
  // new node trades (herbalist/fisherman) via gather_resource's job_match, and
  // the farmer via the new tend_farmplot Activity (ai/actions/farm.ts), on top
  // of the original lumberjack/miner. Merchant and builder still fall straight
  // through to the unchanged heuristic below, exactly as before 5.8a — as does
  // anyone whose signal is absent or inactive (outside work hours, no
  // reachable node, threatened, mid-travel, or walking a stranded load home
  // under seek_deposit, which is travel and deliberately publishes nothing).
  if (workSignals[v.id]?.active) return true;
  const m = villagerMobs[v.id];
  if (!m) return true; // not spawned in the world yet — nothing to be far from
  const near = (x: number, z: number) => Math.hypot(m.x - x, m.z - z) <= WORK_RANGE;
  // the stores end of the round trip counts for every trade (Wave 9: a
  // Storehouse is the stores too, and outranks a Stockpile — see bestStore)
  const store = bestStore(worldBuildings);
  if (store && near(store.x, store.z)) return true;
  // Empire arc, Wave 3: was a hardcoded HOME_X/HOME_Z check — now the
  // villager's own settlement anchor (still HOME_X/HOME_Z for every
  // villager today, since none carries a `world` yet; see settlementAnchor's
  // own doc comment).
  const anchor = settlementAnchor(v.world, st.claimedWorlds);
  if (near(anchor.x, anchor.z)) return true;
  // Wave 10 · was an inline lumberjack/miner ternary; now the shared
  // JOB_NODE_KIND table (data/villagers.ts), so the two new node-working
  // trades are held to the SAME standing-at-a-node requirement rather than
  // falling through to the blanket `return true` at the bottom of this
  // function — which would have granted an herbalist or fisherman their whole
  // per-trip yield on the timer alone, from anywhere on the map. That is the
  // exact "felling a hundred metres from the nearest tree" bug L66 fixed for
  // the original two trades, and adding a job without adding its case here is
  // how it would have come straight back.
  const nodeKind = JOB_NODE_KIND[v.job];
  if (nodeKind) {
    // Wave 26 · explicit `world` filter, added as cheap hygiene now that a
    // second real per-world node consumer exists (The Frozen Pass). This was
    // ALREADY correct by geometry alone — `near()` tests the mob's own real
    // rendered position, and a destination's nodes sit thousands of units
    // from the homestead's, so a home villager could never actually pass
    // this check against a remote node or vice versa — but an implicit
    // guarantee from distance alone is not the same as a real scoping rule,
    // and this costs nothing to make explicit.
    const sameWorld = (n: ResourceNodeState) => (n.world ?? null) === (v.world ?? null);
    const any = st.nodes.some((n) => n.kind === nodeKind && !n.respawnAt && sameWorld(n));
    if (!any) return true; // nothing to work — do not stall the economy
    return st.nodes.some((n) => n.kind === nodeKind && !n.respawnAt && sameWorld(n) && near(n.x, n.z));
  }
  if (v.job === 'farmer') {
    const plot = worldBuildings.find((b) => b.type === 'farmplot' && isBuilt(b));
    return !plot || near(plot.x, plot.z);
  }
  if (v.job === 'merchant') {
    const stall = worldBuildings.find((b) => b.type === 'market_stall' && isBuilt(b));
    return !stall || isUnseen(v, st) || near(stall.x, stall.z);
  }
  return true;
}

export interface VillagerSlice {
  equippingVillagerId: string | null; // villager shown in the NPC equip paperdoll (transient, never saved)
  villagerProgress: Record<string, number>; // villagerId -> seconds until next delivery

  chooseTrait: (villagerId: string, traitId: string) => void;
  tickVillagers: (dt: number) => void;
  /** They have their supper from the player's stores (game/supper.ts), that of `day` (absent: of today): nothing comes of
   *  it if they have had it, if it is not theirs to have, or with nothing left for them. */
  eatSupper: (villagerId: string, day?: number) => void;
  /** The player calls everybody at home to a feast (game/feast/): what is eaten there leaves the stores, it is their supper of the
   *  day, and the Chronicle has it. False, and nothing comes of it, with too little in the stores. */
  layFeast: () => boolean;
  checkVillagerArrival: () => void;
  recruitVillageFolk: (npcId: 'farmer_alric' | 'miller_beda') => void;
  openVillagerEquip: (villagerId: string) => void;
  grantArmory: (item: ItemId, qty: number) => void;
  /** (`id`: that very piece of armor or weapon, one of `item`) */
  donateToArmory: (item: ItemId, qty: number, id?: string) => void;
  /** (here and below, `piece`: the id of the very one, out of the Armory, and what they had goes back there) */
  equipVillagerGear: (villagerId: string, slot: 'helmet' | 'chestplate', piece?: string) => void;
  unequipVillagerGear: (villagerId: string, slot: 'helmet' | 'chestplate') => void;
  /** Wave 9 armor tiers — the tiered half of the chestplate slot. The pair
   *  above still works and still means the plain iron plate (they delegate
   *  here), so the Armory's drag-and-drop and every older caller are
   *  unchanged; this is what a tier button in the Roster calls. */
  equipVillagerChestplate: (villagerId: string, tier: ChestplateTier, piece?: string) => void;
  unequipVillagerChestplate: (villagerId: string) => void;
  setVillagerLook: (villagerId: string, look: Partial<NonNullable<Villager['look']>>) => void;
  resetVillagerLook: (villagerId: string) => void;
  assignJob: (villagerId: string, job: VillagerJob) => void;
  /** where the villager's bed stands: their own, or the first free one where they live, which is theirs from then on
   *  (`PlacedBuilding.owner`); null with none to be had */
  claimBed: (villagerId: string) => PlacedBuilding | null;
  /** G-08 · `tier`: the forge's tier of the loadout's weapon, spent from the Armory's own stock of it (absent: the tier
   *  already carried, for the loadout they hold; else 'base') */
  setDefenderLoadout: (villagerId: string, loadout: DefenderLoadout, tier?: MeleeTier, piece?: string) => void;
  /** another shield out of the Armory for whoever carries one: one of the player's people, or Tam */
  changeShield: (who: string, piece: string) => void;
  unequipDefenderLoadout: (villagerId: string) => void;
  /** Wave 9 carriers — tiered, not boolean, so these mirror the loadout pair
   *  directly above (auto-refund on a swap) rather than equipVillagerGear. */
  equipVillagerCarrier: (villagerId: string, tier: CarrierTier) => void;
  unequipVillagerCarrier: (villagerId: string) => void;
  stationDefender: (villagerId: string, buildingId: string | null) => void;
  setDefenderShift: (villagerId: string, shift: 'day' | 'night') => void;
  /** G27 · the horse the player walked to a Stable becomes the homestead's (riding.ts's stabledHorses) */
  stableHorse: (horseId: string) => void;
  /** G27 · the defender patrols on this stabled horse, or (null) on foot */
  setDefenderMount: (villagerId: string, horseId: string | null) => void;
  gainDefenderXp: (villagerId: string, amount: number) => void;

  /** Phase 5, iteration 5.8b — the trade-mastery half of a completed trip,
   *  extracted out of tickVillagers' own inline block (it was hardcoded
   *  there, flagged during phase-5 validation as a real continuity risk)
   *  so `HaulToDeposit`'s real deposit (haul.ts) can grant the same +10
   *  per completed haul that tickVillagers grants per completed timer-trip
   *  — an AI-migrated villager must not silently stop leveling just
   *  because their yield now comes from a real haul instead of the old
   *  timer. No-ops for a villager with no matching record or job 'idle'. */
  awardTradeXp: (villagerId: string, amount: number) => void;
}

export const createVillagerSlice: SliceCreator<VillagerSlice> = (set, get) => {
  // The day is over: whoever has not come for supper (ai/actions/eatSupper.ts) has had it elsewhere. So it makes
  // no difference whether the player was there, or slept, or how long an evening is.
  onDayRollover((day) => {
    const st = get(), folk = st.villagers.filter(eatsHere);
    if (!st.character || !folk.length || !isServed(st.buildings)) return;
    for (const v of folk) st.eatSupper(v.id, day - 1);
    const today = get().villagers.filter(eatsHere);
    if (folk.some((v) => isFed(v, day - 1)) && !today.some((v) => isFed(v, day))) {
      st.notify(`There was no supper for your people. Bake bread, cook fish or boil a pottage. They leave you the last ${YOURS} of each.`, false, 'bread');
    }
  });

  return {
    equippingVillagerId: null,

    villagerProgress: {},

    // companion traits (AI-wave-2 batch): a villager's own mini skill tree —
    // one slot per 2 mastery levels in their current trade, chosen here
    chooseTrait: (villagerId, traitId) => {
      const st = get();
      const v = st.villagers.find((x) => x.id === villagerId);
      const def = COMPANION_TRAIT_BY_ID[traitId];
      if (!v || !def) return;
      if (def.job !== v.job) return;
      if (hasTrait(v, traitId)) return;
      if (traitsOwnedInJob(v) >= traitSlots(v)) {
        st.notify(`${v.name} cannot learn another trait yet. They need a higher level in their trade first.`);
        return;
      }
      const villagers = st.villagers.map((x) =>
        x.id === villagerId ? { ...x, traits: [...(x.traits ?? []), traitId] } : x);
      set({ villagers, dirty: true });
      audio.play('treasure', 0.7);
      st.notify(`${v.name} learns ${def.name}: ${def.desc}!`, true);
    },

    // Alric & Beda (2026-07-20): the two always-present starter villagers
    // used to be pure decoration — a greeting and nothing else. They now have
    // a real path onto the roster, bypassing the usual bed/building gate
    // entirely (they already live in their own huts, see StarterVillage.tsx)
    // — a quest-flavored, one-time recruitment instead. Once joined they
    // stop rendering as a standalone NpcDef (see Npc.tsx's filter) and
    // become an ordinary roster villager, managed from the Roster panel like
    // any other recruit.
    //
    // Used to pre-assign job:'farmer'/'miner' with a tradeXp head start
    // ("an already-established trade rather than a green newcomer's") — a
    // real bug in practice, not just a design choice worth revisiting: a
    // brand-new homestead usually has no farmplot built yet, and job:
    // 'farmer' has no fallback worksite (villagerRoutine.ts), so
    // Alric fell straight through to the generic wander loop and looked
    // permanently broken — pre-employed on paper, aimlessly pacing in
    // practice. They now join `idle`/unassigned with no tradeXp, exactly
    // like every other newcomer from `checkVillagerArrival` — the player
    // assigns a real job (with real infrastructure already in place) from
    // the Roster panel same as anyone else.
    recruitVillageFolk: (npcId) => {
      const st = get();
      if (st.villagers.some((v) => v.id === npcId)) return; // already joined
      if (homeVillagers(st.villagers).length >= MAX_VILLAGERS) {
        st.notify('Your homestead is full. There is no room for anyone else.');
        return;
      }
      const isAlric = npcId === 'farmer_alric';
      const name = isAlric ? 'Alric' : 'Beda';
      const cost: Partial<Record<ItemId, number>> = isAlric ? { wood: 6 } : { stone: 6 };
      if (!st.canAfford(cost)) {
        st.notify(`You need ${missingText(cost, st.inventory)} to welcome ${name} home.`);
        return;
      }
      const inv = { ...st.inventory };
      for (const [id, n] of Object.entries(cost)) inv[id as ItemId] = (inv[id as ItemId] ?? 0) - (n as number);
      const villager: Villager = { id: npcId, name, job: 'idle' };
      // They walk the road in like every other newcomer. This used to read
      // `const m = villagerMobs[npcId]; if (m) m.arriving = true;` on the
      // theory that they should set off from wherever they already stood —
      // but `villagerMobs[npcId]` does not exist yet at this point
      // (registerVillagerMob runs in VillagerFigure's useMemo, which only
      // mounts once they ARE a villager), so `m` was always undefined and the
      // whole thing was a silent no-op. They spawned on the doorstep instead.
      // arriveByRoad creates the entry as well as setting the flag.
      const entry = roadEntry();
      arriveByRoad(npcId, entry.x, entry.z);
      // Their figure among the court is gone from here on (data/cast/presence.ts's courtHere leaves out whoever is on
      // the roster), and nobody clears up where it stood: Npc.tsx's CourtNpc files that on mount and leaves it.
      delete npcMobs[npcId];
      set({
        inventory: inv,
        villagers: [...st.villagers, villager],
        dirty: true,
      });
      st.recordEvent('joined', name); // (they were neighbors all along)
      audio.play('treasure', 0.7);
      st.notify(`${name} joins your homestead! Give them a job in the roster ({roster}).`, true, 'people');
    },

    checkVillagerArrival: () => {
      const st = get();
      // the homestead's own folk only (homeVillagers): a settlement's residents do not fill it
      const home = homeVillagers(st.villagers).length;
      if (home >= MAX_VILLAGERS) return;
      const req = villagerRequirement(home + 1);
      // newcomers judge the HOMESTEAD, not a remote outpost — a claimed
      // template-world plot's structures shouldn't hasten arrivals at home
      // …and they judge FINISHED structures. Both counts used to include
      // construction sites, so placing a bed ghost was enough to summon its
      // occupant — a villager turning up before there was anything to sleep
      // on. Only a built bed can be claimed (claimBed below), so an early
      // arrival had nowhere to go and slept on the spot. Arrival now uses the same standard the bed claim does.
      const homeBuildings = st.buildings.filter((b) => isHomeBuilding(b) && isBuilt(b));
      if (bedsAtHome(homeBuildings) < req.beds || homeBuildings.length < req.buildings) return;
      const taken = new Set(st.villagers.map((v) => v.name));
      const name = VILLAGER_NAMES.find((n) => !taken.has(n)) ?? `Villager ${st.villagers.length + 1}`;
      const villager: Villager = { id: `v${seq.villager++}`, name, job: 'idle' };
      // they walk in along the road rather than appearing at the hearth
      const entry = roadEntry();
      arriveByRoad(villager.id, entry.x, entry.z);
      set({ villagers: [...st.villagers, villager], dirty: true });
      st.recordEvent('newcomer', name);
      // G-09 · a newcomer's own (GenG) greeting, where it was King Leo's — beside the voice channel, never cutting a
      // line being spoken
      audio.playOnDemand('greeting_villager', 0.5);
      st.notify(`${name} has come to live at your homestead! Give them a job in the roster ({roster}).`, true, 'people');
    },

    // the Armory (equipment system): a shared homestead pool of spare gear,
    // separate from the player's own Satchel. Stocked by raid/dungeon loot
    // (see game/directors/) or donated here from the Satchel; drawn down when a
    // villager equips a piece, refunded on unequip — so the same 3 helmets
    // just move between "in the armory" and "on someone's head".
    openVillagerEquip: (villagerId) => {
      set({ equippingVillagerId: villagerId, panel: 'npcEquip' });
    },

    // raid/dungeon loot lands directly in the Armory (never the player's own
    // Satchel) — it's garrison plunder, not personal treasure
    grantArmory: (item, qty) => {
      const st = get();
      set({ armory: { ...st.armory, [item]: (st.armory[item] ?? 0) + qty }, dirty: true });
    },

    donateToArmory: (item, qty, id) => {
      const st = get();
      const held = st.inventory[item] ?? 0;
      const n = Math.min(id ? 1 : qty, held), one = id ? st.pieces.find((piece) => piece.id === id && piece.at === SATCHEL && itemOf(piece) === item) : undefined;
      if (n <= 0 || (id && !one)) return;
      set({
        ...(one && { pieces: st.pieces.map((piece) => { if (piece !== one) return piece; const { chosen: _, ...it } = piece; return { ...it, at: ARMORY }; }) }),
        inventory: { ...st.inventory, [item]: held - n },
        armory: { ...st.armory, [item]: (st.armory[item] ?? 0) + n },
        dirty: true,
      });
      audio.play('brick_link', 0.5);
      st.notify(`You put ${one ? aNameOf(one) : amountOf(item, n)} in the Armory.`);
    },

    // Wave 9 · the chestplate half of this pair now DELEGATES to the tiered
    // actions below, so there is exactly one code path putting a plate on a
    // villager. Nothing about the boolean callers changed: dropping the plain
    // `chestplate` item on the paperdoll still equips the iron tier, and
    // taking it off still returns whichever tier they were actually wearing.
    equipVillagerGear: (villagerId, slot, piece) => {
      const st = get();
      if (slot === 'chestplate') { st.equipVillagerChestplate(villagerId, 'iron', piece); return; }
      const v = st.villagers.find((x) => x.id === villagerId);
      if (!v) return;
      const item: ItemId = 'helmet';
      const stock = st.armory[item] ?? 0;
      const had = !!v.gear?.[slot];
      if (had && !piece) return; // already wearing one
      if (stock <= 0) {
        st.notify('The Armory has no spare helmets.');
        return;
      }
      const villagers = had ? st.villagers : st.villagers.map((x) =>
        x.id === villagerId ? { ...x, gear: { ...x.gear, [slot]: true } } : x);
      set({ villagers, armory: { ...st.armory, [item]: stock - (had ? 0 : 1) }, ...given(st, villagerId, piece), dirty: true });
      audio.play('brick_connect', 0.6);
      st.notify(`${v.name} puts on ${piece ? theirs(get(), villagerId, 'helmet') : 'a helmet'} from the Armory.`);
    },

    unequipVillagerGear: (villagerId, slot) => {
      const st = get();
      if (slot === 'chestplate') { st.unequipVillagerChestplate(villagerId); return; }
      const v = st.villagers.find((x) => x.id === villagerId);
      if (!v?.gear?.[slot]) return;
      const item: ItemId = 'helmet';
      const villagers = st.villagers.map((x) =>
        x.id === villagerId ? { ...x, gear: { ...x.gear, [slot]: false } } : x);
      set({ villagers, armory: { ...st.armory, [item]: (st.armory[item] ?? 0) + 1 }, dirty: true });
      audio.play('brick_collide', 0.5);
      st.notify(`${v.name} puts the helmet back in the Armory.`);
    },

    // Wave 9 armor tiers — the carrier/loadout shape, for the same reason:
    // `gear.chestplate` is ONE field holding a tier, so upgrading iron to
    // forged must hand the iron plate back to the Armory in the same action
    // or the swap would quietly destroy it. Note the tier a villager wears is
    // read through `chestplateTierOf` rather than off the field, so a legacy
    // `true` (the old single tier) unequips as an Iron Plate rather than
    // falling through and returning nothing.
    equipVillagerChestplate: (villagerId, tier, piece) => {
      const st = get();
      const v = st.villagers.find((x) => x.id === villagerId);
      if (!v) return;
      const worn = chestplateTierOf(v.gear);
      if (worn === tier && !piece) return;
      const def = CHESTPLATE_BY_TIER[tier];
      if ((st.armory[def.item] ?? 0) <= 0) {
        st.notify(`The Armory has no spare ${def.label}.`);
        return;
      }
      const armory = { ...st.armory };
      if (worn) {
        const old = CHESTPLATE_ITEM[worn];
        armory[old] = (armory[old] ?? 0) + 1;
      }
      armory[def.item] = (armory[def.item] ?? 0) - 1;
      const villagers = st.villagers.map((x) =>
        (x.id === villagerId ? { ...x, gear: { ...x.gear, chestplate: tier } } : x));
      set({ villagers, armory, ...given(st, villagerId, piece), dirty: true });
      audio.play('brick_connect', 0.6);
      st.notify(`${v.name} puts on ${piece ? theirs(get(), villagerId, 'chestplate') : `the ${def.label}`}.`);
    },

    unequipVillagerChestplate: (villagerId) => {
      const st = get();
      const v = st.villagers.find((x) => x.id === villagerId);
      const worn = chestplateTierOf(v?.gear);
      if (!v || !worn) return;
      const item = CHESTPLATE_ITEM[worn];
      const villagers = st.villagers.map((x) =>
        (x.id === villagerId ? { ...x, gear: { ...x.gear, chestplate: false } } : x));
      set({ villagers, armory: { ...st.armory, [item]: (st.armory[item] ?? 0) + 1 }, dirty: true });
      audio.play('brick_collide', 0.5);
      st.notify(`${v.name} puts the ${CHESTPLATE_BY_TIER[worn].label} back in the Armory.`);
    },

    // appearance editing (2026-07-20): only the fields the player actually
    // changed are stored, so anything untouched keeps tracking the id-derived
    // default in data/villagerLooks.ts
    setVillagerLook: (villagerId, look) => {
      const st = get();
      const villagers = st.villagers.map((v) =>
        (v.id === villagerId ? { ...v, look: { ...(v.look ?? {}), ...look } } : v));
      set({ villagers, dirty: true });
    },

    resetVillagerLook: (villagerId) => {
      const st = get();
      const villagers = st.villagers.map((v) => {
        if (v.id !== villagerId) return v;
        const { look: _drop, ...rest } = v;
        return rest;
      });
      set({ villagers, dirty: true });
    },

    assignJob: (villagerId, job) => {
      const st = get();
      const who = st.villagers.find((v) => v.id === villagerId);
      if (!who || !tradesFor(who).includes(job)) return;
      const jobDef = JOB_BY_ID[job], stays = job === 'defender', gives = !stays && !!who.loadout;
      // whoever is no guard any more gives back their weapon, for the next one, and their horse: nobody would draw it any more, or
      // could ride it
      const sworn = stays ? { ...who, job } : { ...unarmed(who), job };
      if (!stays) delete stabledHorses.assigned[villagerId];
      set({
        ...(gives && { armory: withArmsOf(st.armory, who) }),
        villagers: st.villagers.map((v) => (v === who ? sworn : v)),
        villagerProgress: { ...st.villagerProgress, [villagerId]: tripSeconds(sworn, st) },
        dirty: true,
      });
      const name = who.name;
      st.notify((job === 'idle' ? `${name} has no job now.` : `${name} is now your ${jobDef.label.toLowerCase()}.`) + (gives ? ' Their weapon is back in the Armory.' : ''));
    },

    // Requested 2026-07-30: "beds... should be exclusively owned by one villager, no other npc can take their place."
    // Claimed once and kept: a change of trade or a newcomer moves nobody out of theirs, and the day's sleepers and the
    // guards off watch claim from the same beds. Only a hut is better than their own bed: whoever has a bed moves into the
    // first free one (beds.ts's bedFor).
    claimBed: (villagerId) => {
      const st = get();
      const who = st.villagers.find((v) => v.id === villagerId);
      if (!who) return null;
      const bed = bedFor(who, st);
      if (!bed || bed.owner === villagerId) return bed;
      const theirs = { ...bed, owner: villagerId };
      set({ buildings: st.buildings.map((b) => (b === bed ? theirs : b.owner === villagerId ? { ...b, owner: null } : b)), dirty: true });
      if (isHut(bed) && livesIn(who) === (st.destination ?? null)) st.notify(`${who.name} lives in a hut of their own now.`, true, 'people');
      return theirs;
    },

    // weapons are drawn from the shared Armory (2026-07-20 rework), same as
    // helmet/chestplate — a defender starts bare-handed and stays that way
    // until real stock is spent arming them. Switching loadouts refunds
    // whatever they were carrying back to the Armory before spending the new
    // requirement, so the same pieces just move between "in the Armory" and
    // "on a defender."
    setDefenderLoadout: (villagerId, loadout, wanted, piece) => {
      const st = get();
      const v = st.villagers.find((x) => x.id === villagerId);
      if (!v || v.job !== 'defender') return;
      // (G-08 · a pick that names no tier keeps the tier of the loadout already carried — the Roster's chip for the
      // loadout they hold is a no-op, as it was before tiers — and is the base tier for any other. A loadout whose
      // weapon has no ladder, the bow, is the base tier whatever is asked, so the record never carries a tier that
      // means nothing.)
      const tier: MeleeTier = !LOADOUT_WEAPON[loadout] ? 'base'
        : wanted ?? (v.loadout === loadout ? (v.loadoutTier ?? 'base') : 'base');
      if (v.loadout === loadout && (v.loadoutTier ?? 'base') === tier && !piece) return;
      // G-08 · a settlement's resident made a defender is still drawn at the homestead (ROADMAP's "a settlement
      // resident made a defender stands guard at the homestead", G-24a's): the forge's tiers go to the homestead's
      // own garrison only, so that a tiered weapon never goes with someone who is elsewhere
      if (tier !== 'base' && v.world) {
        st.notify(`${v.name} lives in a settlement. Weapons as good as that are only for the defenders at home.`);
        return;
      }
      const need = loadoutNeeds(loadout, tier);
      // what they carry goes back first, so that a new tier of the same loadout takes their own shield back up
      const armory = withArmsOf(st.armory, v);
      for (const [id, n] of Object.entries(need)) {
        if ((armory[id as ItemId] ?? 0) < (n as number)) {
          st.notify(`The Armory has no ${ITEMS[id as ItemId].name} for ${v.name}.`);
          return;
        }
      }
      for (const [id, n] of Object.entries(need)) {
        armory[id as ItemId] = (armory[id as ItemId] ?? 0) - (n as number);
      }
      const villagers = st.villagers.map((x) => (x.id === villagerId
        ? { ...x, loadout, loadoutTier: tier === 'base' ? undefined : tier } : x));
      set({ villagers, armory, ...given(st, villagerId, piece), dirty: true });
      const weapon = LOADOUT_WEAPON[loadout];
      const item = weapon && tier !== 'base' ? meleeTierItem(weapon, tier) : null;
      const label = (piece && theirs(get(), villagerId, LOADOUT_KIND[loadout])) || `the ${(item && ITEMS[item]?.name) || (DEFENDER_LOADOUTS.find((d) => d.id === loadout)?.label ?? loadout)}`;
      st.notify(`${v.name} takes ${label} from the Armory.`);
    },

    changeShield: (who, piece) => {
      const st = get(), pieces = handed(st.pieces, piece, who);
      // (both of them are only counted as shields, so no count changes)
      if (pieces === st.pieces || st.pieces.find(({ id }) => id === piece)?.kind !== 'shield' || !heldBy(st.pieces, who, 'shield')) return;
      set({ pieces, dirty: true });
      audio.play('brick_connect', 0.6);
      st.notify(`${who === TAM ? 'Tam' : st.villagers.find(({ id }) => id === who)?.name} takes ${theirs(get(), who, 'shield')} from the Armory.`);
    },

    unequipDefenderLoadout: (villagerId) => {
      const st = get();
      const v = st.villagers.find((x) => x.id === villagerId);
      if (!v || !v.loadout) return;
      const armory = withArmsOf(st.armory, v);
      const villagers = st.villagers.map((x) => (x.id === villagerId ? unarmed(x) : x));
      set({ villagers, armory, dirty: true });
      st.notify(`${v.name} puts their weapon back in the Armory and has none now.`);
    },

    // Wave 9 carriers — deliberately the loadout pair's shape, not
    // equipVillagerGear's: `gear.carrier` is ONE field holding a tier, so
    // going basket -> cart must hand the basket back to the Armory in the
    // same breath it takes the cart, or the upgrade would quietly destroy it.
    // Any job may wear one (carry capacity is a working stat, and a defender
    // who also hauls is perfectly reasonable).
    equipVillagerCarrier: (villagerId, tier) => {
      const st = get();
      const v = st.villagers.find((x) => x.id === villagerId);
      if (!v || v.gear?.carrier === tier) return;
      const item = CARRIER_ITEM[tier];
      if ((st.armory[item] ?? 0) <= 0) {
        st.notify(`The Armory has no spare ${ITEMS[item]?.name ?? tier}.`);
        return;
      }
      const armory = { ...st.armory };
      if (v.gear?.carrier) {
        const old = CARRIER_ITEM[v.gear.carrier];
        armory[old] = (armory[old] ?? 0) + 1;
      }
      armory[item] = (armory[item] ?? 0) - 1;
      const villagers = st.villagers.map((x) =>
        (x.id === villagerId ? { ...x, gear: { ...x.gear, carrier: tier } } : x));
      set({ villagers, armory, dirty: true });
      audio.play('brick_connect', 0.6);
      const def = CARRIERS.find((c) => c.id === tier)!;
      st.notify(`${v.name} takes ${aName(ITEMS[item].name)}: ${def.blurb.toLowerCase()}.`);
    },

    unequipVillagerCarrier: (villagerId) => {
      const st = get();
      const v = st.villagers.find((x) => x.id === villagerId);
      if (!v?.gear?.carrier) return;
      const item = CARRIER_ITEM[v.gear.carrier];
      const villagers = st.villagers.map((x) =>
        (x.id === villagerId ? { ...x, gear: { ...x.gear, carrier: undefined } } : x));
      set({ villagers, armory: { ...st.armory, [item]: (st.armory[item] ?? 0) + 1 }, dirty: true });
      audio.play('brick_collide', 0.5);
      st.notify(`${v.name} puts the ${ITEMS[item].name} back in the Armory.`);
    },

    stationDefender: (villagerId, buildingId) => {
      const st = get();
      const villagers = st.villagers.map((v) => (v.id === villagerId ? { ...v, stationId: buildingId } : v));
      set({ villagers, dirty: true });
      const name = st.villagers.find((v) => v.id === villagerId)?.name ?? 'Villager';
      st.notify(buildingId ? `${name} stands guard at their post now.` : `${name} patrols around the homestead now.`);
    },

    // N80 · a per-defender day/night watch — see Villager.shift's own doc
    // comment for why absent means 'night' (the original blanket shift).
    setDefenderShift: (villagerId, shift) => {
      const st = get();
      const villagers = st.villagers.map((v) => (v.id === villagerId ? { ...v, shift } : v));
      set({ villagers, dirty: true });
      const name = st.villagers.find((v) => v.id === villagerId)?.name ?? 'Villager';
      st.notify(`${name} keeps watch by ${shift === 'day' ? 'day' : 'night'} now.`);
    },

    // F-08b · the stable and its mounts live in riding.ts's leaf module, not the store, but the save holds them
    // (stabled, mounts): changed here, so the save is marked dirty — the clock no longer marks it every 2 s (OD-12), and
    // a change that does not would wait for some other one to be written
    stableHorse: (horseId) => {
      stableHorse(horseId);
      set({ dirty: true });
    },

    setDefenderMount: (villagerId, horseId) => {
      if (horseId) {
        // (not from under the player)
        if (horses[horseId]?.mounted) return;
        stabledHorses.assigned[villagerId] = horseId;
        // (wherever the player left it: it has a rider now who brings it home, to its stall)
        if (horses[horseId]) horses[horseId].out = false;
      } else delete stabledHorses.assigned[villagerId];
      set({ dirty: true });
    },

    gainDefenderXp: (villagerId, amount) => {
      const st = get();
      let leveledUp = false;
      let name = 'Villager';
      const villagers = st.villagers.map((v) => {
        if (v.id !== villagerId) return v;
        name = v.name;
        const xp = (v.xp ?? 0) + amount;
        const levelBefore = levelFromXp(v.xp ?? 0);
        const levelAfter = levelFromXp(xp);
        if (levelAfter > levelBefore) leveledUp = true;
        return { ...v, xp, level: levelAfter };
      });
      set({ villagers, dirty: true });
      if (leveledUp) st.notify(`${name} is a level\u00a0${levelFromXp(villagers.find((v) => v.id === villagerId)!.xp!)} defender now!`, true);
    },

    tickVillagers: (dt) => {
      const st = get();
      if (st.villagers.length === 0) return;
      // folk keep workaday hours (5 AM - 8 PM), not a 24/7 shift — labor and
      // construction simply pause overnight and resume at dawn from wherever
      // progress was left off. Defenders are unaffected (see the per-job
      // `continue` below; the night watch IS their job).
      if (!isWorkingHours(worldEnv.time)) return;
      const progress = { ...st.villagerProgress };
      const gains: Partial<Record<ItemId, number>> = {};
      let changed = false;
      const delivered: string[] = [];
      // Empire arc, Wave 3 (per-world labour): each distinct world present
      // in the roster gets its own buildings/stall/builder pass, scoped to
      // that world's own structures and residents — homestead-only in
      // effect today (every villager's `world` is still absent/null, so
      // this loop runs exactly once over `[null]`, byte-identical to the
      // old single flat pass), but the mechanism no longer assumes one
      // settlement. `checkVillagerArrival`'s generic-newcomer system stays
      // homestead-only on purpose — a settlement's own residents come from
      // its quest chain (Wave 4), not this arrival mechanic.
      const worlds = new Set(st.villagers.map((v) => v.world ?? null));
      for (const world of worlds) {
        const worldBuildings = st.buildings.filter((b) => (b.world ?? null) === world);
        const roster = st.villagers.filter((v) => (v.world ?? null) === world);
        const hasStall = worldBuildings.some((b) => b.type === 'market_stall' && isBuilt(b));
        // builder pass (Phase 19 build-then-construct): every assigned builder
        // chips away at the oldest construction site, ~25s per piece per builder
        // Steady Hands companion trait: that builder counts for 1.25
        //
        // Bugfix (2026-08-18, Wave 17 #3): gated on isWorkingHours, matching
        // the AI reasoner's own gather.ts/farm.ts actions (both already check
        // is_work_hours before running) — this legacy pre-reasoner pass never
        // did. Real progress used to land at any hour as long as a builder
        // happened to be standing at the site, which is exactly backwards
        // from what going to bed (ai/actions/sleep.ts) implies is
        // happening: a villager "asleep" in bed was still, mechanically,
        // finishing your keep.
        // Wave 32 · a builder's weight is base 1, +0.25 for Steady Hands'
        // speed multiplier, +0.5 flat for the new Extra Hands trait — kept as
        // one small helper so the "who's assigned" total right below and the
        // "who's actually standing there" total (atSite, further down) can't
        // drift out of step the way two hand-copied ternaries did pre-Wave-32.
        // (A builder makes no trips: what a supper and being content do for the others' they do for the weight.)
        const builderWeightOf = (v: Villager) => (1
          + (hasTrait(v, 'bui_steady') ? 0.25 : 0)
          + (hasTrait(v, 'bui_hands') ? 0.5 : 0)) / wellKept(v, st) * st.gifts.buildersTimes;
        const builderWeight = !isWorkingHours(worldEnv.time) ? 0 : roster.reduce(
          (t, v) => (v.job === 'builder' ? t + builderWeightOf(v) : t), 0);
        if (builderWeight > 0) {
          const work = buildersWork(st, world), site = work && 'building' in work ? work.building : null;
          // L66 · only builders STANDING AT the site do any building. The pass
          // used to credit every assigned builder wherever they happened to be,
          // so a villager still walking across the map — or parked at a
          // worksite a hundred metres off — raised the walls all the same.
          if (site) {
            const atSiteBuilders = roster.filter((v) => {
              if (v.job !== 'builder') return false;
              const m = villagerMobs[v.id];
              return isUnseen(v, st) || (!!m && Math.hypot(m.x - site.x, m.z - site.z) <= WORK_RANGE);
            });
            const atSite = atSiteBuilders.reduce((t, v) => t + builderWeightOf(v), 0);
            if (atSite > 0) {
              const before = site.built ?? 0;
              st.constructBuilding(site.id, dt * 0.04 * atSite, true);
              // Salvage Eye (Wave 32): the builder side-goods analog. Building
              // has no discrete "trip" to roll this once-per like gathering
              // does, so it fires once per completed PIECE instead — the
              // closest honest equivalent to "once per finished unit of work".
              // Every builder present rolls it (matching the generic
              // side-goods shape: it's a baseline craft-scaled chance the
              // trait doubles, not something the trait switches on from zero).
              // Wave 57 (F5): also gated on `!site.ruin` — a second,
              // independent double-grant surface this wave's own research
              // didn't name (it traced constructBuilding's own completion
              // branch, not this separate before/after check in the builder
              // pass), found while confirming nothing else double-counts a
              // ruin rebuild the way stats/XP/quest-counters did. `site` is
              // the PRE-construct snapshot from just above, so `site.ruin`
              // still reads the ruin flag construct Building is about to
              // clear on this same call.
              if (before < 1 && !site.ruin && (get().buildings.find((b) => b.id === site.id)?.built ?? 0) >= 1) {
                for (const v of atSiteBuilders) {
                  const attrs = attrsOf(v.id);
                  const sideChance = attrs.craft * (hasTrait(v, 'bui_salvage') ? 2 : 1);
                  if (Math.random() * 25 < sideChance) {
                    const mat: ItemId = Math.random() < 0.5 ? 'wood' : 'stone';
                    st.addItems({ [mat]: 1 }, 'gather');
                    st.notify(`${v.name} found 1 ${ITEMS[mat].name} left over from the building work.`, false, 'hammer');
                  }
                }
              }
            }
          } else if (work && 'site' in work) {
            // G-05 · no building site waiting: the builders raise what a siege left in ruins on a socket site (the
            // keep's battered pieces), on the same terms — only those standing at it, at the same rate
            const ruin = work;
            const atSite = roster.reduce((t, v) => {
              const m = villagerMobs[v.id];
              return v.job === 'builder' && (isUnseen(v, st) || (m && Math.hypot(m.x - ruin.x, m.z - ruin.z) <= WORK_RANGE)) ? t + builderWeightOf(v) : t;
            }, 0);
            if (atSite > 0) st.workSitePart(ruin.site, ruin.socket, dt * 0.04 * atSite, true);
          }
        }
        for (const v of roster) {
          if (v.job === 'idle') continue;
          if (v.job === 'defender') continue; // no passive delivery — Defenders.tsx drives them instead
          if (v.job === 'builder') continue;  // no delivery either — see the builder pass above
          if (v.job === 'merchant' && !hasStall) continue; // no stall, nothing to sell
          // §4/5.8b — once carrying is enabled (haul.ts's CARRYING_ENABLED),
          // an AI-driven villager's real yield comes from HaulToDeposit's own
          // addItems()+awardTradeXp() call instead; granting it again here on
          // the old per-trip timer would double-count. The old timer's own
          // progress simply freezes while workSignal is active, resuming
          // exactly where it left off once the AI stops driving this villager
          // (dusk, no reachable node, reassigned) — Phase 24B's own fallback
          // then picks the same villager back up seamlessly, unaffected.
          // (It also pays whoever waits for the end of the rain or is at a feast: workSignal.ts.)
          if (workSignals[v.id]?.active && !isPaidMeanwhile(v.id)) continue;
          const jobDef = JOB_BY_ID[v.job];
          const trip = tripSeconds(v, st);
          // L66 · the trip only runs down while they are actually somewhere
          // that counts: at their worksite, or back at the stores hauling. A
          // villager stuck on the far side of the map used to fill their sack
          // on the timer alone, which is why felling went on hundreds of metres
          // from the nearest tree.
          if (!villagerAtWork(v, st, worldBuildings)) continue;
          const left = (progress[v.id] ?? trip) - dt;
          if (left > 0) {
            progress[v.id] = left;
            changed = true;
            continue;
          }
          progress[v.id] = trip;
          // Phase 24A: Might rolls a double load, Wit pads a merchant's take,
          // Craft brings home side-goods (mirrors the player's own talents);
          // companion traits stack on top of all of it
          const attrs = attrsOf(v.id);
          let haul = jobDef.perTrip;
          if (Math.random() * 20 < attrs.might) haul *= 2;
          haul += broughtMore(v.job, st.gifts);
          if (v.job === 'merchant') {
            haul += Math.round(attrs.wit / 3) + (hasTrait(v, 'mer_silver') ? 2 : 0);
            // Windfall (Wave 32): the merchant's side-goods analog — same
            // craft-scaled roll shape as the generic side-goods chance below,
            // just paid out as bonus gold on this trip's haul, since a
            // merchant has no second item to bring home (SIDE_GOODS has no
            // 'gold' entry, by design — see attributes.ts).
            const windfallChance = attrs.craft * (hasTrait(v, 'mer_windfall') ? 2 : 1);
            if (Math.random() * 25 < windfallChance) haul += 3;
          }
          const haulTrait = HAUL_TRAIT[v.job];
          if (haulTrait && hasTrait(v, haulTrait)) haul += 1;
          gains[jobDef.produces] = (gains[jobDef.produces] ?? 0) + haul;
          const side = SIDE_GOODS[jobDef.produces];
          const sideTrait = SIDE_TRAIT[v.job];
          const sideChance = attrs.craft * (sideTrait && hasTrait(v, sideTrait) ? 2 : 1);
          if (side && Math.random() * 25 < sideChance) gains[side] = (gains[side] ?? 0) + 1;
          // trade mastery: +10 xp per completed trip, kept per job — via the
          // same awardTradeXp() HaulToDeposit's own real completion calls
          // (5.8b), not a second, separately-maintained copy of this logic
          st.awardTradeXp(v.id, 10);
          delivered.push(v.name);
          changed = true;
        }
      }
      if (changed) set({ villagerProgress: progress, dirty: true });
      if (delivered.length) {
        const took = st.addItems(gains, 'gather');
        // cosmetic phrasing only, still homestead-specific by design (every
        // delivery is a home delivery today) — see this pass's own note on
        // `checkVillagerArrival` staying homestead-only for why a mixed
        // multi-world delivery batch isn't a real case yet.
        // Wave 9: stay quiet when a full store took none of it — addItems
        // has already said why, and "brought supplies" over a refused load
        // would flatly contradict it.
        if (Object.keys(took).length) {
          const store = bestStore(st.buildings, isHomeBuilding);
          st.notify(`${listed(delivered)} brought supplies to the ${store ? (BUILDABLE_BY_ID[store.type]?.name ?? 'stores').toLowerCase() : 'stores'}.`, false, 'sack');
        }
      }
    },

    eatSupper: (villagerId, day = worldEnv.dayCount) => {
      const st = get(), v = st.villagers.find((x) => x.id === villagerId), dish = nextMeal(st.inventory);
      if (!v || !dish || !eatsHere(v) || hasSupped(v, day)) return;
      const first = st.villagers.every((x) => x.ateOn === undefined), { freeSupperChance } = st.gifts;
      const isFree = freeSupperChance > 0 && Math.random() < freeSupperChance;
      set({
        inventory: isFree ? st.inventory : { ...st.inventory, [dish]: (st.inventory[dish] ?? 0) - 1 },
        villagers: st.villagers.map((x) => (x.id === villagerId ? { ...x, ateOn: day } : x)),
        dirty: true,
      });
      if (first) st.notify('Your people have supper from your stores now. Whoever has eaten works a tenth faster the next day.', true, 'bread');
    },

    layFeast: () => {
      const st = get(), fare = feastFare(st.inventory);
      if (!fare) return false;
      const inventory = { ...st.inventory };
      for (const [dish, many] of Object.entries(fare)) inventory[dish as ItemId] = (inventory[dish as ItemId] ?? 0) - many;
      set({ inventory, villagers: st.villagers.map((v) => (eatsHere(v) ? { ...v, ateOn: worldEnv.dayCount } : v)), dirty: true });
      st.recordEvent('feast');
      return true;
    },

    awardTradeXp: (villagerId, amount) => {
      const st = get();
      const v = st.villagers.find((x) => x.id === villagerId);
      if (!v || v.job === 'idle') return;
      const lvlBefore = tradeLevelOf(v, v.job);
      const nv: Villager = { ...v, tradeXp: { ...(v.tradeXp ?? {}), [v.job]: tradeXpOf(v, v.job) + amount } };
      set({ villagers: st.villagers.map((x) => (x.id === villagerId ? nv : x)), dirty: true });
      if (tradeLevelOf(nv, v.job) > lvlBefore) {
        const jobDef = JOB_BY_ID[v.job];
        st.notify(`${v.name} is a level\u00a0${tradeLevelOf(nv, v.job)} ${jobDef.label.toLowerCase()} now!`, true);
      }
    },
  };
};
