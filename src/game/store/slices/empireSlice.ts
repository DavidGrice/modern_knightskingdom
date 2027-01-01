// CLN-07 · the store's empire slice: claimed worlds, settlements and their yield, the keep's taxes, caravans, and the
// outcome of a rival's raid.
import type { CaravanRun, ItemId, Villager } from '../../types';
import { isHomeBuilding } from '../../types';
import { SETTLEMENT_FOUNDING } from '../../data/settlements';
import { homeVillagers } from '../../data/villagers';
import {
  CARAVAN_CAP_PER_CART, CARAVAN_INSURANCE_RATE, CARAVAN_LOSS_SURVIVE_FRACTION, CARAVAN_MAX_CARTS, CARAVAN_ROUTES,
  caravanQuoteGold, caravanRouteKey, effectiveCaravanRisk,
} from '../../data/caravan';
import { SETTLEMENT_RAID_YIELD_PENALTY_MS } from '../../settlementRaid';
import { hideoutPressure } from '../../hideouts';
import { freed, isFree } from '../../garrisons';
import { PEACE_TIMES } from '../../data/endings';
import { GOODS, madeIn, tourneyOn } from '../../data/phases';
import { worldEnv } from '../../env';
import { worthIn } from '../../war';
import { amountOf } from '../../data/items';
import { missingText } from '../../repair';
import { audio } from '@/lib/audio';
import { haggleOf } from '../../data/pricing';
import { capital, counted, inSentence, listed } from '@/lib/words';
import { placesIn, WORLD_DESTINATION_BY_ID } from '../../data/worlds';
import { CLAIM_RADIUS } from '../../data/buildables';
import { broughtIn, standingIn } from '../../claims';
import { visitedGroundAt, visitedValley } from '../../ground';
import { TAX_COOLDOWN_MS } from '../constants';
import { sharedActions } from './shared';
import type { SliceCreator } from './types';

export interface EmpireSlice {
  claimWorld: (destId: string, x: number, z: number, groundY: number) => void;
  /** on arriving at `destId`, once its ground is laid: his plot there, with everything on it, moves into the valley if it
   *  lies out of it (game/claims.ts), and otherwise stays as it is */
  bringPlotIn: (destId: string) => void;
  /** Empire arc, Wave 4: closes the settlement deed at a destination —
   *  claims the plot (a no-op if already claimed via the ordinary
   *  claimWorld path: offers.ts), records the settlement, and grants its
   *  first residents. x/z/groundY are the player's own position/sampled
   *  ground when they close the deed, same convention claimWorld already
   *  uses. */
  foundSettlement: (destId: string, x: number, z: number, groundY: number) => void;
  /** Empire arc, Wave 4: wall-clock settlement income, mirroring
   *  collectTaxes' own cooldown-then-flat-amount shape exactly. */
  collectSettlementYield: (destId: string) => void;
  /** Wave 27: load cargo at `from` and dispatch it toward `to` — see
   *  data/caravan.ts's own header for why this is a wall-clock abstraction,
   *  not a physically-simulated journey. Debits the goods (and the
   *  insurance fee, if taken) from inventory immediately; requires at least
   *  one resident at `from` wearing a Hand Cart (gear.carrier === 'cart'). */
  dispatchCaravan: (from: string, to: string, item: ItemId, amount: number, insured: boolean) => void;
  /** Wave 27: collect a caravan run once its ETA has elapsed — pays out gold
   *  via the same Wit/Silver-Tongue formula sellItem() uses, rolling a real
   *  (mitigable, never total) loss chance unless insured. */
  collectCaravan: (from: string, to: string) => void;
  /** Wave 47 (B5) · settles the outcome of a rival raid against a founded
   *  settlement (game/settlementRaid.ts + SettlementRaidRunner.tsx), the
   *  only place `st.settlements[destId]` mutates for a raid. A WIN pays a
   *  gold/xp bonus scaled by `hpFrac` and bumps that settlement's own
   *  `kind:'defend'` errand (see data/settlements.ts). A LOSS never
   *  destroys anything — the real, reversible consequence is
   *  `lastCollectedAt` pushed forward by SETTLEMENT_RAID_YIELD_PENALTY_MS,
   *  delaying (never voiding) the next yield collection. Either way
   *  `lastRaidAt` is stamped so the next raid respects its own cooldown. */
  resolveSettlementRaid: (destId: string, won: boolean, hpFrac?: number) => void;

  collectTaxes: () => void;
}

export const createEmpireSlice: SliceCreator<EmpireSlice> = (set, get) => {
  const { bumpSideQuest } = sharedActions(set, get);

  return {
    collectTaxes: () => {
      const st = get();
      // taxes are a homestead-only mechanic (the Grand Keep's treasury) — neither
      // a remote outpost's own buildings nor the folk of a settlement, who pay
      // there (collectSettlementYield), count toward the Keep
      const folk = homeVillagers(st.villagers).length;
      const homeBuildings = st.buildings.filter(isHomeBuilding);
      const hasKeep = homeBuildings.some((b) => b.type === 'keep');
      if (!hasKeep || folk === 0) {
        st.notify('You need the Grand Keep and at least one villager to collect taxes.');
        return;
      }
      const now = Date.now();
      if (now - st.lastTaxAt < TAX_COOLDOWN_MS) {
        const remainMin = Math.ceil((TAX_COOLDOWN_MS - (now - st.lastTaxAt)) / 60000);
        st.notify(`There are no new taxes yet. Come back in ${counted(remainMin, 'minute')}.`);
        return;
      }
      const amount = Math.round((8 + folk * 4 + Math.min(20, Math.floor(homeBuildings.length / 3))) * st.gifts.taxTimes * (st.war.ending ? PEACE_TIMES : 1));
      set({ lastTaxAt: now, dirty: true });
      st.addItems({ gold: amount }, 'grant');
      audio.play('treasure', 0.7);
      st.notify(`You collect ${amount} gold in taxes!`, true, 'coin');
    },

    claimWorld: (destId, x, z, groundY) => {
      const st = get();
      if (st.claimedWorlds[destId]) return;
      set({ claimedWorlds: { ...st.claimedWorlds, [destId]: { x, z, groundY } }, dirty: true });
      st.notify('This land is yours! You can build here now ({build}).', true, 'flag');
    },

    bringPlotIn: (destId) => {
      const st = get(), claim = st.claimedWorlds[destId], valley = visitedValley(destId), goal = placesIn(destId).plot;
      if (!claim || !valley || !goal) return;
      const onIt = new Set(st.buildings.filter((b) => b.world === destId && !b.siegeOf
        && Math.abs(b.x - claim.x) <= CLAIM_RADIUS && Math.abs(b.z - claim.z) <= CLAIM_RADIUS));
      const to = broughtIn({
        claim, settled: destId in st.settlements, pieces: [...onIt], holds: valley.holds, heightAt: visitedGroundAt, goal,
        standing: standingIn(destId, st.nodes),
      });
      if (!to) return;
      const groundY = visitedGroundAt(to.x, to.z) ?? claim.groundY;
      const dx = to.x - claim.x, dz = to.z - claim.z, up = groundY - claim.groundY;
      set({
        claimedWorlds: { ...st.claimedWorlds, [destId]: { ...claim, ...to, groundY } },
        buildings: st.buildings.map((b) => (onIt.has(b)
          ? { ...b, x: b.x + dx, z: b.z + dz, ...(b.y !== undefined && { y: b.y + up }) } : b)),
        dirty: true,
      });
      st.notify(`Your plot at ${inSentence(WORLD_DESTINATION_BY_ID[destId].name)} has moved to level ground in the valley, with everything you built on it.`, true, 'flag');
    },

    // Empire arc, Wave 4 — see this action's own interface doc comment.
    // Wave 26: generalized off the single hardcoded Fenwick/template-08
    // literal to a lookup into SETTLEMENT_FOUNDING (data/settlements.ts)
    // — template-08's entry there holds these exact old values, so this is
    // byte-identical behavior for Fenwick and real support for any other
    // destId with a table entry (The Frozen Pass, as of this wave).
    foundSettlement: (destId, x, z, groundY) => {
      const st = get();
      if (st.settlements[destId]) return;
      const founding = SETTLEMENT_FOUNDING[destId];
      if (!founding) return;
      // re-validated here, not just in the UI's disabled state — same
      // "a stale panel can never hand out work you have not earned"
      // discipline acceptSideQuest already applies to its own blockers
      if (!st.completedSideQuests.includes(founding.requiredQuestId)) return;
      if (!st.canAfford(founding.cost)) {
        st.notify(`You need ${missingText(founding.cost, st.inventory)} to found a settlement here.`);
        return;
      }
      // claims the plot too if the player never claimed this destination
      // in the ordinary way (offers.ts) — a harmless no-op if they did
      // (claimWorld's own guard short-circuits on an existing claim)
      st.claimWorld(destId, x, z, groundY);
      st.addItems(
        Object.fromEntries(Object.entries(founding.cost).map(([id, n]) => [id, -(n as number)])),
      );
      const now = Date.now();
      const settlerDefs: Villager[] = founding.residents.map((r) => ({ ...r, world: destId }));
      const residents = settlerDefs.filter((r) => !st.villagers.some((v) => v.id === r.id));
      set({
        settlements: { ...st.settlements, [destId]: { since: now, lastCollectedAt: now, raidedOn: worldEnv.dayCount } },
        villagers: [...st.villagers, ...residents],
        dirty: true,
      });
      st.recordEvent('founded', inSentence(WORLD_DESTINATION_BY_ID[destId].name));
      st.settleStory();
      audio.play('treasure', 0.9);
      const names = founding.residents.map((r) => r.name);
      st.notify(`The settlement is yours! ${listed(names)} ${names.length > 1 ? 'live' : 'lives'} here now.`, true, 'people');
    },

    collectSettlementYield: (destId) => {
      const st = get();
      const settlement = st.settlements[destId];
      if (!settlement) return;
      if (!isFree(settlement)) return st.notify('There is nothing to collect here as long as the raiders are around.');
      const now = Date.now();
      if (now - settlement.lastCollectedAt < TAX_COOLDOWN_MS) {
        const remainMin = Math.ceil((TAX_COOLDOWN_MS - (now - settlement.lastCollectedAt)) / 60000);
        st.notify(`There is nothing new to collect yet. Come back in ${counted(remainMin, 'minute')}.`);
        return;
      }
      const residentCount = st.villagers.filter((v) => v.world === destId).length;
      // Wave 47 (B7) · growthTier is the first-ever real "growth" this system
      // has had — each tier earned by closing that settlement's own
      // defend->expand quest link (SETTLEMENT_GROWTH_QUEST_DEST, in
      // questSlice.ts's turnInSideQuest), a permanent yield bump paid off every collection.
      const amount = Math.round((6 + residentCount * 5 + (settlement.growthTier ?? 0) * 10) * st.gifts.settlementTimes * (st.war.ending ? PEACE_TIMES : 1) * (tourneyOn(destId, settlement, worldEnv.dayCount) ? 2 : 1));
      const made = madeIn(destId, settlement, worldEnv.dayCount);
      set({ settlements: { ...st.settlements, [destId]: { ...settlement, lastCollectedAt: now, ...(made && { fetched: worldEnv.dayCount }) } }, dirty: true });
      st.addItems({ gold: amount, ...(made && { [GOODS[destId]]: made }) }, 'grant');
      audio.play('treasure', 0.7);
      st.notify(`You collect ${amount} gold${made ? ` and ${amountOf(GOODS[destId], made)}` : ''} from the settlement!`, true, 'coin');
    },

    // Wave 27 · Trade Caravan — see data/caravan.ts's own header for why
    // this is a wall-clock abstraction rather than a real AI-driven journey
    // between instances. Re-validated here, not just in CourtTalk's own
    // disabled state, matching acceptSideQuest/foundSettlement's own "the
    // store, not just the panel, enforces it" discipline.
    dispatchCaravan: (from, to, item, amount, insured) => {
      const st = get();
      if (from === to) return;
      if (!isFree(st.settlements[from]) || !isFree(st.settlements[to])) return;
      const key = caravanRouteKey(from, to);
      const route = CARAVAN_ROUTES[key];
      if (!route) return;
      if (st.caravans[key]) {
        st.notify('A caravan is already on that road.');
        return;
      }
      // capacity is real residents actually wearing a Hand Cart at the
      // ORIGIN — the same gear.carrier stat carryCapacityOf() already reads
      // for real AI haul trips (attributes.ts), reused here for a new
      // purpose rather than invented fresh.
      const carts = Math.min(
        CARAVAN_MAX_CARTS,
        st.villagers.filter((v) => (v.world ?? null) === from && v.gear?.carrier === 'cart').length,
      );
      if (carts <= 0) {
        st.notify('Nobody who lives here has a Hand Cart. Give somebody one first ({roster}).');
        return;
      }
      const cap = carts * CARAVAN_CAP_PER_CART;
      const held = st.inventory[item] ?? 0;
      const n = Math.min(amount, cap, held);
      if (n <= 0) return;
      const insuranceCost = insured
        ? Math.ceil(caravanQuoteGold(item, n, haggleOf(st), worthIn(to, item, st)) * CARAVAN_INSURANCE_RATE)
        : 0;
      if (insured && (st.inventory.gold ?? 0) < insuranceCost) {
        st.notify(`You need ${insuranceCost} gold to insure this caravan.`);
        return;
      }
      const inv = { ...st.inventory };
      inv[item] = held - n;
      if (insured) inv.gold = (inv.gold ?? 0) - insuranceCost;
      // G-15a · the risk it was quoted at goes with it: the outlaws, or the player's standing, may change while it is out
      const risk = effectiveCaravanRisk(route.riskPct, st.allegiance, hideoutPressure(st.hideouts)), etaMs = route.etaMs * st.gifts.caravanTimes;
      const run: CaravanRun = { from, to, item, amount: n, insured, departedAt: Date.now(), etaMs, risk };
      set({ inventory: inv, caravans: { ...st.caravans, [key]: run }, dirty: true });
      audio.play('canter', 0.7);
      const etaMin = Math.round(etaMs / 60000);
      st.notify(`The caravan sets out with ${amountOf(item, n)}. Collect its gold in about ${counted(etaMin, 'minute')}.`, true, 'horse');
    },

    collectCaravan: (from, to) => {
      const st = get();
      const key = caravanRouteKey(from, to);
      const run = st.caravans[key];
      if (!run) return;
      const now = Date.now();
      if (now - run.departedAt < run.etaMs) {
        const remainMin = Math.ceil((run.etaMs - (now - run.departedAt)) / 60000);
        st.notify(`The caravan is still on the road. Come back in ${counted(remainMin, 'minute')}.`);
        return;
      }
      // an uninsured run rolls the route's own risk — a bad roll is always a
      // PARTIAL loss (mirrors HAUL_TO_DEPOSIT's "the cap must never destroy
      // the difference" philosophy), never a total wipe, and only ever
      // blocks the quest tick, never the gold itself.
      let amount = run.amount;
      let damaged = false;
      // Wave 47 (B5) · the route's own flat riskPct is no longer the whole
      // story — the more contested the player's own standing, the more the
      // OTHER house has reason to watch this road (effectiveCaravanRisk,
      // data/caravan.ts) — and (G-15a) the stronger the outlaws. Genuinely neutral standing, with none about, leaves it
      // untouched. It is the risk quoted as it set out; a run from a save before that was kept is rolled at today's.
      const risk = run.risk ?? effectiveCaravanRisk(CARAVAN_ROUTES[key]?.riskPct ?? 0, st.allegiance, hideoutPressure(st.hideouts));
      if (!run.insured && Math.random() < risk) {
        amount = Math.max(1, Math.round(amount * CARAVAN_LOSS_SURVIVE_FRACTION));
        damaged = true;
      }
      const payout = caravanQuoteGold(run.item, amount, haggleOf(st), worthIn(run.to, run.item, st));
      const caravans = { ...st.caravans };
      delete caravans[key];
      set({ caravans, dirty: true });
      st.addItems({ gold: payout }, 'grant');
      audio.play('treasure', 0.8);
      st.notify(
        damaged
          ? `Bandits robbed the caravan. It sold what it had left, ${amountOf(run.item, amount)}, for ${payout} gold.`
          : `The caravan sold ${amountOf(run.item, amount)} for ${payout} gold.`,
        true,
        'coin',
      );
      // a real caravan collection is the unit that counts, not the dispatch
      // (mirrors rollTripBonus's "a trip = one completed deposit" reasoning)
      // — and only an undamaged delivery advances the quest, since a bandit
      // hit is not the clean run the errand is asking for.
      if (!damaged) bumpSideQuest('caravan', 'any', 1);
    },

    // Wave 47 (B5) · the only place `st.settlements[destId]` mutates for a
    // rival raid (SettlementRaidRunner.tsx ticks the fight itself, this
    // settles the outcome once it's over). A WIN pays a gold/xp bonus scaled
    // by how much of the plot's HP survived and bumps that settlement's own
    // `kind:'defend'` errand (B7's "Hold the Line" quests). A LOSS never
    // destroys anything real — `lastCollectedAt` is pushed forward by
    // SETTLEMENT_RAID_YIELD_PENALTY_MS, a delayed (never voided) yield
    // collection, exactly the "real, reversible consequence" this wave's
    // design pass settled on over permanent settlement loss.
    resolveSettlementRaid: (destId, won, hpFrac = 0) => {
      const st = get();
      const settlement = st.settlements[destId];
      if (!settlement) return;
      const now = Date.now();
      const destName = WORLD_DESTINATION_BY_ID[destId]?.name ?? 'the settlement';
      // raiders who lay around it, or had taken it (game/garrisons.ts): driven off, or else they are still there
      if (!isFree(settlement)) {
        if (won) {
          set({ settlements: { ...st.settlements, [destId]: { ...freed(settlement, worldEnv.dayCount, now), lastRaidAt: now } }, dirty: true });
          st.mendTown(destId);
          st.recordEvent(settlement.lost ? 'settlementRetaken' : 'settlementWon', inSentence(destName));
          st.swayPlace(destId, settlement.lost ? 'freed' : 'held');
          st.addXp('combat', settlement.lost ? 90 : 60);
          audio.play('treasure', 0.8);
          st.notify(settlement.lost ? `${capital(inSentence(destName))} is yours again!` : `The raiders are gone, and ${inSentence(destName)} is safe!`, true, 'flag');
          bumpSideQuest('defend', destId, 1);
        }
        return;
      }
      st.recordEvent(won ? 'settlementWon' : 'settlementLost', inSentence(destName));
      if (won) {
        st.swayPlace(destId, 'held');
        const bonus = Math.round(30 * hpFrac);
        const xp = Math.round(50 * hpFrac);
        set({ settlements: { ...st.settlements, [destId]: { ...settlement, lastRaidAt: now, raidedOn: worldEnv.dayCount } }, dirty: true });
        if (bonus > 0) st.addItems({ gold: bonus }, 'grant');
        if (xp > 0) st.addXp('combat', xp);
        audio.play('treasure', 0.8);
        st.notify(`The raiders are beaten at ${inSentence(destName)}!${bonus > 0 ? ` +${bonus} gold.` : ''}`, true, 'shield');
        bumpSideQuest('defend', destId, 1);
      } else {
        set({
          settlements: {
            ...st.settlements,
            [destId]: { ...settlement, lastRaidAt: now, raidedOn: worldEnv.dayCount, lastCollectedAt: settlement.lastCollectedAt + SETTLEMENT_RAID_YIELD_PENALTY_MS },
          },
          dirty: true,
        });
      }
    },
  };
};
