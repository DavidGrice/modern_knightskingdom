// CLN-07 · the store's goods slice: the satchel and the stores (addItems, canAfford), crafting, a tool's wear and
// repair, buying and selling, spending a brewed dye to open its palette row for the whole save (unlockDye), and (G-14b)
// painting Richard's Jail (paintJail).
import type { ItemId } from '../../types';
import { worthHere } from '../../war';
import { SELL_PRICES, marketPriceMultiplier, nudgeMarketLevel, MARKET_NUDGE_PER_UNIT } from '../../data/trade';
import { buyQuote, haggleOf, sellQuote } from '../../data/pricing';
import { ATTR_FX } from '../../data/effects';
import { wearPerUse } from '../../data/derivedStats';
import { yieldOf } from '../../mill';
import { roomFor } from '../../storage';
import { RECIPES, repairCostFor } from '../../data/recipes';
import { amountOf, goodName, ITEMS } from '../../data/items';
import { missingText, timesOver } from '../../repair';
import { DYE_ROW_BY_ID, swatchIndices } from '../../data/dyes';
import { inUse, newInUse, type WearKey } from '../../data/wear';
import type { JailPart } from '../../data/jailSet';
import { audio } from '@/lib/audio';
import { counted, listed } from '@/lib/words';
import { sharedActions } from './shared';
import type { SliceCreator } from './types';

// Wave 9 · a full store refuses goods on every villager trip and every swing;
// one toast per this window is enough to be understood without becoming the
// notification feed. Module-level (not store state) for the same reason
// `seq.notif` is (storeCounters.ts): it is presentation bookkeeping, never saved.
const FULL_STORE_NOTIFY_MS = 9000;
let lastFullStoreNotifyAt = 0;

export interface InventorySlice {
  sellItem: (item: ItemId, qty: number) => void;
  buyOffer: (item: ItemId, qty: number, price: number) => void;

  /** worn by one use, or by so many `times` as much, if it goes blunt the faster for what it is made of */
  useTool: (key: WearKey, times?: number) => void;
  repairTool: (key: WearKey) => void;

  /** Wave 9 dyes — spends one brewed dye to open its palette row for good */
  unlockDye: (rowId: string) => void;
  /** G-14b · one part of Richard's Jail painted, at his workbench: a colour of the save's palette, for nothing */
  paintJail: (part: JailPart, swatch: number) => void;

  // systems
  /** returns what was actually accepted after the storage cap (game/storage.ts)
   *  — identical to `items` whenever there is room, which is the normal case */
  addItems: (items: Partial<Record<ItemId, number>>, source?: 'gather' | 'craft' | 'grant') => Partial<Record<ItemId, number>>;

  /** makes it, or so many `times` over, if there is enough for all of them. Whether it did */
  craft: (recipeId: string, times?: number) => boolean;
  canAfford: (cost: Partial<Record<ItemId, number>>) => boolean;
}

export const createInventorySlice: SliceCreator<InventorySlice> = (set, get) => {
  const { bumpQuestCounters } = sharedActions(set, get);

  return {
    // wear per use is deliberately gentle — ~50 uses before a tool is fully
    // worn, and being worn slows the tool down rather than disabling it, so
    // durability is a reason to visit the workbench, not a punishment.
    useTool: (key, times = 1) => {
      const st = get();
      const before = st.durability[key] ?? 100;
      if (before <= 0) return;
      // Wave 52 (D2): refactored to a multiplicative chain so Iron Discipline
      // (a trade-off that speeds wear) can stack against Steady Hands (which
      // slows it) instead of the two being mutually exclusive flat values.
      // Verified this reproduces Steady Hands' old 1.4 exactly: 2 * 0.7 = 1.4.
      // Steady Hands, Iron Discipline, Tempered Edges and the Smith's
      // Prentice's Forge-Scarred, in that order (data/derivedStats.ts)
      const wear = wearPerUse(st) * times;
      const after = Math.max(0, before - wear);
      set({ durability: { ...st.durability, [key]: after }, dirty: true });
      if (after > 0) return;
      const { name } = inUse(key, st) ?? ITEMS[key];
      // (there may be another in the satchel that is no plainer, and that one is sharp)
      const another = (get().durability[key] ?? 100) > 0, next = inUse(key, get())?.name;
      st.notify(another ? `Your ${name} is worn out, so you use your ${!next || next === name ? 'other one' : next} now.` : `Your ${name} is worn out. Repair it at the workbench.`, false, 'warn');
    },

    repairTool: (key) => {
      const st = get();
      const cost = repairCostFor(key, st.skillTree);
      if (Object.keys(cost).length === 0) return;
      const { name } = inUse(key, st) ?? ITEMS[key];
      if (!st.canAfford(cost)) { st.notify(`You need ${missingText(cost, st.inventory)} to repair your ${name}.`); return; }
      const inv = { ...st.inventory };
      for (const [k, n] of Object.entries(cost)) inv[k as ItemId] = (inv[k as ItemId] ?? 0) - (n as number);
      set({ inventory: inv, durability: { ...st.durability, [key]: 100 }, dirty: true });
      audio.play('brick_connect', 0.7);
      st.notify(`Your ${name} is repaired!`, true, 'hammer');
    },

    sellItem: (item, qty) => {
      const st = get();
      const price = SELL_PRICES[item];
      if (!price) return;
      const held = st.inventory[item] ?? 0;
      const n = Math.min(qty, held);
      if (n <= 0) return;
      const inv = { ...st.inventory };
      inv[item] = held - n;
      const now = Date.now();
      // Wave 49 (C3) · this item's live supply/demand pressure, folded in as
      // one more additive haggle term right alongside Wit/Silver Tongue/
      // Wanderer below — a market you've flooded pays less, a scarce one
      // pays more, in BOTH directions (see data/trade.ts's own header note:
      // one signed lever drives both the sell and buy price).
      const marketMul = marketPriceMultiplier(st.marketState[item], now);
      // ...and the player's haggle on top: Wit, Silver Tongue, Honest Weight
      // and the Wanderer's Fair Dealer (data/pricing.ts, the one formula the
      // tickets and the caravan's quote share)
      const take = sellQuote(price * worthHere(st, item), n, marketMul, haggleOf(st));
      inv.gold = (inv.gold ?? 0) + take;
      set({
        inventory: inv,
        // selling floods the market — nudge this item's pressure toward
        // oversupply (-1), decaying back to baseline over real time (see
        // nudgeMarketLevel's own decay-then-nudge-then-clamp shape)
        marketState: { ...st.marketState, [item]: nudgeMarketLevel(st.marketState[item], -n * MARKET_NUDGE_PER_UNIT, now) },
        stats: { ...st.stats, goldEarnedLifetime: st.stats.goldEarnedLifetime + take },
        dirty: true,
      });
      audio.play('treasure', 0.5);
    },

    buyOffer: (item, qty, price) => {
      const st = get();
      const now = Date.now();
      // Wave 49 (C3) · the same live market pressure sellItem() reads,
      // applied the other direction: a scarce item (positive pressure) costs
      // MORE to buy, exactly as it also pays more to sell into.
      const marketMul = marketPriceMultiplier(st.marketState[item], now);
      // Wave 23 · the same haggle sellItem() gives when selling, spent the
      // other way here (data/pricing.ts) — clamped to 1g so a maxed haggler
      // is never handed goods for free, and (F-16) never to what sellItem()
      // would pay straight back for them.
      const cost = buyQuote({ item, qty, price }, marketMul, haggleOf(st), (good) => worthHere(st, good));
      if ((st.inventory.gold ?? 0) < cost) {
        st.notify(`You need ${cost} gold for that.`);
        return;
      }
      const inv = { ...st.inventory };
      inv.gold = (inv.gold ?? 0) - cost;
      inv[item] = (inv[item] ?? 0) + qty;
      set({
        inventory: inv,
        durability: newInUse(st.durability, item),
        // buying drains stock — nudge this item's pressure toward scarcity (+1)
        marketState: { ...st.marketState, [item]: nudgeMarketLevel(st.marketState[item], qty * MARKET_NUDGE_PER_UNIT, now) },
        dirty: true,
      });
      audio.play('brick_connect', 0.6);
    },

    // Wave 9 dyes · spend one brewed dye to open its palette row for the rest
    // of the save (data/dyes.ts argues once-not-per-recolour). Deliberately
    // additive: nothing here can ever REMOVE a colour, and a save with no
    // `dyes` at all simply keeps the free swatches it always had.
    unlockDye: (rowId) => {
      const st = get();
      const row = DYE_ROW_BY_ID[rowId];
      if (!row || st.dyes.includes(rowId)) return;
      if ((st.inventory[row.item] ?? 0) <= 0) {
        st.notify(`You have no ${ITEMS[row.item].name}. Make some at a campfire.`);
        return;
      }
      st.addItems({ [row.item]: -1 });
      set({ dyes: [...st.dyes, rowId], dirty: true });
      audio.play('brick_connect', 0.6);
      st.notify(`New colors: ${row.label}! You can use them from now on.`, true, 'palette');
    },

    // G-14b · the part's own saved colour, so it can be painted over as often as he likes. The colour it has already
    // counts as painting it: what Richard's Challenge VI waits for is the three of them painted, whatever the colours
    paintJail: (part, swatch) => {
      const st = get();
      if (!swatchIndices(st.dyes).includes(swatch)) return;
      set({ jailPaint: { ...st.jailPaint, [part]: swatch }, dirty: true });
      audio.play('brick_link', 0.5);
    },

    // Wave 9 · the one inventory-mutation entry point in the game, and so the
    // only place storage capacity has to be enforced (game/storage.ts holds
    // the design reasoning). Returns what was ACTUALLY accepted, so a caller
    // that announces its haul ("You got 3× Wood Log!") can announce the truth
    // instead of what it hoped for. Every pre-Wave-9 call site ignores the
    // return value and behaves exactly as before.
    //
    // The cap binds `source: 'gather'` ONLY — the player's own harvest, a
    // villager's delivery, and the AI's HaulToDeposit. A 'grant' (quest
    // reward, dungeon/crypt loot, the royal chest, a sale's gold) is a gift
    // that arrives once and cannot be re-earned, so turning one away would be
    // destroying content, not squeezing an economy. Same principle the craft
    // action follows for its own direct write: the cap governs what the world
    // YIELDS you, not what you are given or what your own hands convert.
    addItems: (items, source = 'grant') => {
      const st = get();
      const inv = { ...st.inventory };
      const capped = source === 'gather';
      const accepted: Partial<Record<ItemId, number>> = {};
      const refused: Partial<Record<ItemId, number>> = {};
      for (const [rawId, rawN] of Object.entries(items)) {
        const id = rawId as ItemId;
        const n = rawN as number;
        const have = inv[id] ?? 0;
        // spending is never blocked, and an uncapped item (gold, tools,
        // weapons, potions) short-circuits to the old unconditional path
        const take = capped && n > 0 ? Math.min(n, roomFor(id, have, st.buildings)) : n;
        if (take < n) refused[id] = n - take;
        if (take !== 0) {
          inv[id] = have + take;
          accepted[id] = take;
        }
      }
      let durability = st.durability;
      for (const id of Object.keys(accepted) as ItemId[]) if (accepted[id]! > 0) durability = newInUse(durability, id);
      const goldGained = Math.max(0, accepted.gold ?? 0); // (what is paid was earned all the same)
      let gathered = 0;
      if (source === 'gather') {
        for (const n of Object.values(accepted)) gathered += n as number;
      }
      // Bugfix (2026-08-14, found by Wave 13's verify pass): commit THIS
      // call's own inventory/stats BEFORE bumping quest counters below, not
      // after. bumpQuestCounters can synchronously complete a main quest —
      // every main quest carries grantItems now — and completeQuest() makes
      // its own NESTED st.addItems(grantItems, 'grant') call for the gold
      // reward. That nested call reads a fresh get().inventory and commits
      // its own set() immediately. If OUR set() ran after (as it used to),
      // our snapshot taken before the nested call would overwrite the
      // store's inventory right back over what the nested call just
      // committed — silently discarding the quest's gold every time the
      // LAST objective a gather completed was itself the quest's final
      // objective (guaranteed on first_steps, the game's first quest).
      // Setting first means the nested call always layers its own grant on
      // top of what we just wrote, instead of racing it.
      set({
        inventory: inv,
        durability,
        stats: {
          ...st.stats,
          resourcesGathered: st.stats.resourcesGathered + gathered,
          goldEarnedLifetime: st.stats.goldEarnedLifetime + goldGained,
        },
        dirty: true,
      });
      if (source === 'gather') {
        for (const [id, n] of Object.entries(accepted)) {
          // quest counters track what reached the stores, not what was
          // swung at — an objective must not tick on a log that was turned
          // away at a full storehouse
          bumpQuestCounters('gather', id, n as number);
        }
      }
      // Refusal is LOUD (silently eating a haul is indistinguishable from a
      // bug) but throttled — a full store refuses on every villager trip and
      // every axe swing, and five identical toasts is its own kind of noise.
      const refusedIds = Object.keys(refused) as ItemId[];
      if (refusedIds.length) {
        const nowMs = Date.now();
        if (nowMs - lastFullStoreNotifyAt > FULL_STORE_NOTIFY_MS) {
          lastFullStoreNotifyAt = nowMs;
          // (the cap is each good's own: stores with no room for logs may have plenty for stone)
          st.notify(`Your stores have no room for more ${listed(refusedIds.map((id) => goodName(id, 2)))}. Build a Stockpile or a Storehouse, or use some up.`, false, 'sack');
        }
      }
      return accepted;
    },

    canAfford: (cost) => {
      const inv = get().inventory;
      return Object.entries(cost).every(([id, n]) => (inv[id as ItemId] ?? 0) >= (n as number));
    },

    craft: (recipeId, times = 1) => {
      const st = get();
      const recipe = RECIPES.find((r) => r.id === recipeId);
      if (!recipe) return false;
      if (recipe.requiresUnlock && !st.unlocks.includes(recipe.requiresUnlock)) return false;
      if (!Number.isInteger(times) || times < 1 || timesOver(recipe.cost, st.inventory) < times) return false;
      const inv = { ...st.inventory };
      for (const [id, n] of Object.entries(recipe.cost)) {
        inv[id as ItemId] = (inv[id as ItemId] ?? 0) - (n as number) * times;
      }
      // Craft attribute: +4% per point, for each time, that the work turns out a double batch
      const lucky = (st.attrSpent.craft ?? 0) * ATTR_FX.craft.doubleBatchChance;
      const doubled = Array.from({ length: times }, () => Math.random() < lucky).filter(Boolean).length;
      const each = yieldOf(recipe, st.buildings), made = each * (times + doubled);
      // Wave 9 · this writes `inv` directly rather than through addItems, so
      // it deliberately bypasses the storage cap — do NOT "fix" that. The
      // ingredients are already spent two lines above, so a refused output
      // would destroy them outright; and a craft is a CONVERSION of goods you
      // already stored, not a new haul off the land, so it can only ever nudge
      // one good over the line while pulling others down. The cap governs what
      // the world yields you, not what your own hands turn it into.
      inv[recipe.output] = (inv[recipe.output] ?? 0) + made;
      set({
        inventory: inv,
        durability: newInUse(st.durability, recipe.output),
        stats: { ...st.stats, itemsCrafted: st.stats.itemsCrafted + made },
        dirty: true,
      });
      // (one after the other: each teaches more, the better one is by then)
      if (recipe.skill && recipe.skillXp) for (let i = 0; i < times; i++) st.addXp(recipe.skill, recipe.skillXp);
      audio.play(recipe.station === 'forge' ? 'flame' : 'brick_connect', 0.7);
      st.notify(`${!doubled ? '' : times === 1 ? 'A double batch! ' : `${counted(doubled, 'double batch', 'double batches')}! `}You made ${amountOf(recipe.output, made)}.`, false, 'hammer');
      bumpQuestCounters('craft', recipe.id, each * times);
      return true;
    },
  };
};
