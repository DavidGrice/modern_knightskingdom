import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { useGameStore } from '../gameStore';
import { BUY_OFFERS, SELL_PRICES, marketPriceMultiplier } from '../../data/trade';
import { GUILDS } from '../../data/guilds';
import { QUESTS } from '../../data/quests';
import { RECIPES } from '../../data/recipes';
import { buyQuote, haggleOf } from '../../data/pricing';
import type { CharacterConfig, ItemId } from '../../types';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const NOW = 1_800_000_000_000;
const PURSE = 1e9;

/** every offer the merchant also buys back: his own stock and every guild's (a guild's purchase is a buyOffer) */
const resold = [...BUY_OFFERS, ...GUILDS.flatMap((g) => g.vendor)].filter((o) => SELL_PRICES[o.item]);

/** a purse and nothing else, this Wit and these perks, the item's market at `level` */
function stage(wit: number, perks: string[], wanderer: boolean, item: ItemId, level: number) {
  game().newGame({ ...HERO, classId: wanderer ? 'wanderer' : undefined });
  useGameStore.setState({
    attrSpent: { wit },
    perks,
    inventory: { gold: PURSE },
    marketState: level ? { [item]: { level, lastTradeAt: NOW } } : {},
  });
}

beforeEach(() => {
  vi.spyOn(Date, 'now').mockImplementation(() => NOW);
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
});
afterEach(() => { vi.restoreAllMocks(); });

// F-16 (OD-07) · buying goods and selling them straight back at the same market never makes gold, at any Wit
describe('buy then sell at one market', () => {
  it('never pays: bought and sold back all at once or one by one, for every offer, haggle and market pressure', () => {
    let loops = 0, fell = 0;
    for (const o of resold) for (const wit of [0, 5, 10, 25, 60, 100, 1000, 1e6]) for (const k of [0, 1, 2, 3]) {
      const perks = [...(k & 1 ? ['silver_tongue'] : []), ...(k & 2 ? ['honest_weight'] : [])];
      for (const wanderer of [false, true]) for (const level of [-1, -0.5, 0, 0.5, 1]) for (const oneByOne of [false, true]) {
        stage(wit, perks, wanderer, o.item, level);
        // what the panels show for it (ShopWindow's and GuildWindow's tickets), before the purchase moves the market
        const ticket = buyQuote(o, marketPriceMultiplier(game().marketState[o.item], NOW), haggleOf(game()));
        game().buyOffer(o.item, o.qty, o.price);
        expect(PURSE - (game().inventory.gold ?? 0)).toBe(ticket);
        expect(game().inventory[o.item]).toBe(o.qty);
        if (oneByOne) for (let i = 0; i < o.qty; i++) game().sellItem(o.item, 1);
        else game().sellItem(o.item, o.qty);
        expect(game().inventory[o.item]).toBe(0);
        expect(game().inventory.gold).toBeLessThanOrEqual(PURSE);
        loops++;
        if ((game().inventory.gold ?? 0) < PURSE) fell++;
      }
    }
    expect(loops).toBe(resold.length * 8 * 4 * 2 * 5 * 2);
    expect(fell / loops).toBeGreaterThan(0.9);
  });

  // every unit bought lifts the market 1% for the sale after it: a flooded market bought up to its ceiling a lot at a
  // time, then sold all at once, sells everything at +25% that was bought on average near 0% — and the one sale floods
  // it again, ready for the next round
  it('never pays to buy a flooded market up to its ceiling a lot at a time, then sell it all back, round after round', () => {
    let rounds = 0;
    for (const o of resold) for (const wit of [0, 5, 8, 10, 25, 100, 1e6]) for (const k of [0, 3]) for (const wanderer of [false, true]) {
      stage(wit, k ? ['silver_tongue', 'honest_weight'] : [], wanderer, o.item, -1);
      let gold = PURSE;
      for (let round = 0; round < 3; round++) {
        while ((game().marketState[o.item]?.level ?? 0) < 1) game().buyOffer(o.item, o.qty, o.price);
        game().sellItem(o.item, game().inventory[o.item] ?? 0);
        expect(game().marketState[o.item]?.level).toBe(-1);
        expect(game().inventory.gold).toBeLessThan(gold);
        gold = game().inventory.gold ?? 0;
        rounds++;
      }
    }
    expect(rounds).toBe(resold.length * 7 * 2 * 2 * 3);
  });

  it('costs the Wit-25 player measured on main 3 gold on an iron bar, where it paid him 15', () => {
    stage(25, [], false, 'iron_bar', 0);
    game().buyOffer('iron_bar', 1, 14);
    expect(game().inventory.gold).toBe(PURSE - 19);
    game().sellItem('iron_bar', 1);
    expect(game().inventory.gold).toBe(PURSE - 3);
  });

  it('never pays to buy a weapon, melt it down and sell the metal', () => {
    for (const [kind, melts] of [['halberd', 2], ['spear', 1]] as const) {
      const offer = GUILDS.flatMap((g) => g.vendor).find(({ item }) => item === kind)!;
      for (const wit of [0, 8, 15, 25, 100]) for (const level of [-1, 0, 1]) {
        stage(wit, ['silver_tongue', 'honest_weight'], true, 'iron_bar', level);
        for (let i = 0; i < 10; i++) {
          game().buyOffer(kind, 1, offer.price);
          expect(game().meltDown(game().pieces.at(-1)!.id)).toBe(true);
        }
        expect(game().inventory.iron_bar).toBe(10 * melts);
        for (let i = 0; i < 10 * melts; i++) game().sellItem('iron_bar', 1);
        expect(game().inventory.gold).toBeLessThan(PURSE);
      }
    }
  });
});

// (the wood for it is there for the taking)
describe('buying what something is made of, making it and selling that', () => {
  const sold = new Set<ItemId>([...BUY_OFFERS, ...GUILDS.flatMap((g) => g.vendor)].map(({ item }) => item));
  const made = RECIPES.filter(({ cost, output }) => SELL_PRICES[output] && (Object.keys(cost) as ItemId[]).every((item) => item === 'wood' || sold.has(item)) && Object.keys(cost).some((item) => item !== 'wood'));

  it('never pays, however good one is at both and however lucky', () => {
    expect(made.map(({ id }) => id)).toEqual(['steel_bar']);
    vi.spyOn(Math, 'random').mockReturnValue(0); // (every batch a double one)
    let loops = 0;
    for (const { id, cost, output, outputCount } of made) for (const wit of [0, 5, 25, 100, 1000]) for (const perks of [[], ['silver_tongue', 'honest_weight']]) for (const craft of [15, 100]) {
      for (const level of [-1, 0, 1]) for (const oneByOne of [false, true]) {
        const goods = Object.entries(cost).filter(([item]) => item !== 'wood') as [ItemId, number][];
        for (const [item, each] of goods) for (const offer of [...BUY_OFFERS, ...GUILDS.flatMap((g) => g.vendor)].filter((o) => o.item === item)) {
          stage(wit, perks, true, item, level);
          useGameStore.setState(({ attrSpent, inventory }) => ({ attrSpent: { ...attrSpent, craft }, inventory: { ...inventory, wood: 30 }, unlocks: ['smithing'] }));
          for (let have = 0; have < each * 30; have += offer.qty) game().buyOffer(item, offer.qty, offer.price);
          expect(game().craft(id, 30)).toBe(true);
          expect(game().inventory[output]).toBe(60 * outputCount);
          if (oneByOne) for (let i = 0; i < 60 * outputCount; i++) game().sellItem(output, 1);
          else game().sellItem(output, 60 * outputCount);
          expect(game().inventory.gold).toBeLessThan(PURSE);
          loops++;
        }
      }
    }
    expect(loops).toBeGreaterThan(100);
  });
});

describe('making something several times over', () => {
  const STEEL = { iron_bar: 7, wood: 9 };
  let notes: string[] = [];
  beforeEach(() => {
    game().newGame(HERO);
    notes = [];
    useGameStore.setState({ unlocks: ['smithing'], inventory: { ...STEEL }, notify: (text: string) => { notes.push(text); } });
  });

  it('takes, gives and teaches as much as doing it so many times', () => {
    expect(game().craft('steel_bar', 3)).toBe(true);
    expect([game().inventory, notes.at(-1), game().stats.itemsCrafted]).toEqual([{ iron_bar: 1, wood: 6, steel_bar: 3 }, 'You made 3 Steel Bars.', 3]);
    const { smithing } = game().xp;
    game().newGame(HERO);
    useGameStore.setState({ unlocks: ['smithing'], inventory: { ...STEEL } });
    for (let i = 0; i < 3; i++) game().craft('steel_bar');
    expect([game().inventory, game().xp.smithing]).toEqual([{ iron_bar: 1, wood: 6, steel_bar: 3 }, smithing]);
  });

  it('counts for a quest as many times as it is done', () => {
    useGameStore.setState({ unlocks: ['mining', 'smithing'], completedQuests: QUESTS.slice(0, QUESTS.findIndex(({ id }) => id === 'forge_ahead')).map(({ id }) => id), inventory: { iron_ore: 9, wood: 9 } });
    game().craft('iron_bar', 2);
    expect(game().questProgress.forge_ahead.bars).toBe(2);
  });

  it('teaches more by the last of many than by the first, as one gets better at it on the way', () => {
    useGameStore.setState({ inventory: { iron_bar: 160, wood: 80 } });
    game().craft('steel_bar', 80);
    expect(game().xp.smithing).toBe(2903);
  });

  it('is done a whole number of times, and once at the least', () => {
    for (const times of [0, -3, 1.5, NaN]) expect(game().craft('steel_bar', times)).toBe(false);
    expect([game().inventory, notes]).toEqual([STEEL, []]);
  });

  it('is not done at all where there is not enough for all of it', () => {
    expect(game().craft('steel_bar', 4)).toBe(false);
    expect([game().inventory, notes]).toEqual([STEEL, []]);
  });

  it('may turn out a double batch each time', () => {
    useGameStore.setState({ attrSpent: { craft: 10 } });
    const dice = [0.39, 0.41, 0];
    vi.spyOn(Math, 'random').mockImplementation(() => dice.shift()!);
    game().craft('steel_bar', 3);
    expect([game().inventory.steel_bar, notes.at(-1)]).toEqual([5, '2 double batches! You made 5 Steel Bars.']);
  });
});

describe('a weapon worn blunt', () => {
  let notes: string[] = [];
  /** used until it gives out, and its condition then */
  const wearOut = (key: 'halberd' | 'sword') => { for (let i = 0; i < 80; i++) game().useTool(key); return game().durability[key]; };
  beforeEach(() => {
    game().newGame(HERO);
    notes = [];
    useGameStore.setState({ notify: (text: string) => { notes.push(text); } });
  });

  it('is said by its own name, and mended at the workbench for a share of what its kind is made of', () => {
    useGameStore.setState({ inventory: { halberd_forged: 1, iron_bar: 9, plank: 9 } });
    expect(wearOut('halberd')).toBe(0);
    expect(notes).toEqual(['Your Forged Halberd is worn out. Repair it at the workbench.']);
    game().repairTool('halberd');
    expect(game().durability.halberd).toBe(100);
    expect(notes.at(-1)).toBe('Your Forged Halberd is repaired!');
    const { iron_bar = 0, plank = 0, halberd_forged } = game().inventory;
    expect([iron_bar + plank < 18, halberd_forged]).toEqual([true, 1]);
  });

  it('comes off the forge as good as new when a better one is made of it, and so does one bought or won', () => {
    useGameStore.setState({ inventory: { sword: 1, iron_bar: 9, plank: 9, gold: 999 }, unlocks: ['smithing'] });
    wearOut('sword');
    expect(game().forge({ kind: 'sword', plan: 'forged', metal: 'iron', grip: 'plain', jewels: [] }, 'm1')).toBe('m1');
    expect([game().inventory.sword, game().inventory.sword_forged, game().durability.sword]).toEqual([0, 1, 100]);
    wearOut('sword');
    game().addItems({ sword: 1 }); // a plainer one than the one in hand: that is still blunt
    expect(game().durability.sword).toBe(0);
    game().addItems({ sword_legendary: 1 });
    expect(game().durability.sword).toBe(100);
    wearOut('sword');
    useGameStore.setState({ inventory: { gold: 999 } });
    game().buyOffer('sword', 1, 10);
    expect(game().durability.sword).toBe(100);
  });
});
