// What the forge asks for, gives back and refuses.
import { describe, expect, it } from 'vitest';
import type { ItemId } from '../types';
import { mulberry32, pickWith } from '@/lib/rng';
import { ITEMS } from '../data/items';
import { MELEE_TIER_ORDER } from '../data/melee';
import { RECIPES } from '../data/recipes';
import { WEAPON_SLOTS } from '../data/weapons';
import { ZERO_XP } from '../store/persistence';
import { ARMOUR, everyDesign, plansOf, standard, type Design, type Making } from './designs';
import { ELEMENTS, OF_ELEMENT } from './elements';
import { barsIn, countsAs, finerThan, isForged, learnedBy, offerFor, plus, sparedOf, stuffOf, whyNot, workOn, type Smith } from './forge';
import { GRIPS, METALS } from './materials';

const ruby = { stone: 'ruby', cut: 'clear' } as const, diamond = { stone: 'diamond', cut: 'perfect' } as const;
const sword = (more: Partial<Design> = {}): Design => ({ ...standard('sword', 'base'), ...more });
/** a good smith who has so much */
const smith = (inventory: Smith['inventory'] = {}, more: Partial<Smith> = {}): Smith => ({ inventory, unlocks: ['smithing'], xp: { ...ZERO_XP, smithing: 5000 }, ...more });
const RICH = Object.fromEntries(Object.keys(ITEMS).map((item) => [item, 999])) as Record<ItemId, number>;
const many = (stock: Smith['inventory'], item: string) => stock[item as ItemId] ?? 0;

/** some hundreds of all the weapons there can be, of every kind */
const rnd = mulberry32(4);
const SOME = WEAPON_SLOTS.flatMap((kind) => {
  const all = [...everyDesign(kind)];
  return Array.from({ length: 150 }, () => pickWith(rnd, all));
});

describe('what is in a weapon', () => {
  it('is what the crafting list asks for a plain one', () => {
    for (const kind of WEAPON_SLOTS) expect([kind, stuffOf(standard(kind, 'base'))]).toEqual([kind, RECIPES.find(({ id }) => id === kind)!.cost]);
  });

  it('is as much iron and wood for the finer ones as they have always taken, all the rungs up to them together', () => {
    const of = (kind: 'sword' | 'halberd') => MELEE_TIER_ORDER.map((plan) => stuffOf({ ...standard(kind, plan), metal: 'iron' }));
    expect(of('sword')).toEqual([{ iron_bar: 3, plank: 1 }, { iron_bar: 6, plank: 2 }, { iron_bar: 11, plank: 4 }, { iron_bar: 16, plank: 6 }]);
    expect(of('halberd')).toEqual([{ iron_bar: 4, plank: 3 }, { iron_bar: 8, plank: 6 }, { iron_bar: 14, plank: 11 }, { iron_bar: 20, plank: 16 }]);
  });

  it('is this much for whatever is not a blade', () => {
    const of = (kind: 'spear' | 'crossbow' | 'longbow') => MELEE_TIER_ORDER.map((plan) => stuffOf({ ...standard(kind, plan), metal: 'iron' }));
    expect(of('spear')).toEqual([{ iron_bar: 2, plank: 3 }, { iron_bar: 4, plank: 5 }, { iron_bar: 7, plank: 8 }, { iron_bar: 10, plank: 11 }]);
    expect(of('crossbow')).toEqual([{ iron_bar: 1, plank: 3 }, { iron_bar: 2, plank: 5 }, { iron_bar: 4, plank: 8 }, { iron_bar: 6, plank: 11 }]);
    expect(of('longbow')).toEqual([{ plank: 4, wood: 2 }, { iron_bar: 1, plank: 6, wood: 2 }, { iron_bar: 2, plank: 8, wood: 2 }, { iron_bar: 3, plank: 10, wood: 2 }]);
  });

  it('is bars of the metal it is of, what the grip is wrapped in, and its jewels', () => {
    expect(stuffOf(sword({ metal: 'steel', grip: 'leather' }))).toEqual({ steel_bar: 3, plank: 1, leather: 1 });
    expect(stuffOf(sword({ metal: 'blued', grip: 'oak' }))).toEqual({ steel_bar: 3, plank: 3, wood: 3 });
    expect(stuffOf(sword({ metal: 'gold', grip: 'ash', jewels: [ruby] }))).toEqual({ gold: 45, plank: 1, wood: 2, ruby_clear: 1 });
    expect(stuffOf(sword({ plan: 'legendary', jewels: [ruby, diamond, ruby] }))).toEqual({ iron_bar: 16, plank: 6, ruby_clear: 2, diamond_perfect: 1 });
    // (a longbow has no iron in it, but whoever wants one of silver has to bring some)
    expect([stuffOf(standard('longbow', 'base')), stuffOf({ ...standard('longbow', 'base'), metal: 'silver' })]).toEqual([{ plank: 4, wood: 2 }, { silver_bar: 1, plank: 4, wood: 2 }]);
  });

  it('is more with every rung, and there is a bar of every metal for it', () => {
    for (const kind of WEAPON_SLOTS) {
      for (const metal of METALS) {
        const bars = MELEE_TIER_ORDER.map((plan) => barsIn({ ...standard(kind, plan), metal }));
        expect([kind, metal, bars]).toEqual([kind, metal, [...bars].sort((a, b) => a - b)]);
        for (const item of Object.keys(stuffOf({ ...standard(kind, 'crested'), metal }))) expect(ITEMS).toHaveProperty(item);
      }
    }
  });
});

describe('armor', () => {
  const plate = (more: Partial<Making> = {}): Making => ({ ...standard('chestplate', 'base'), ...more });
  /** every piece of it that there can be */
  const ALL = ARMOUR.flatMap((kind) => plansOf(kind).flatMap((plan) => METALS.map((metal): Making => ({ ...standard(kind, plan), metal }))));

  it('is made of what it has always been, the finer plates of all the rungs up to them together, and in any metal', () => {
    for (const kind of ARMOUR) expect([kind, stuffOf(standard(kind, 'base'))]).toEqual([kind, RECIPES.find(({ id }) => id === kind)!.cost]);
    expect(plansOf('chestplate').map((plan) => stuffOf(plate({ plan })))).toEqual([{ iron_bar: 4, plank: 1 }, { iron_bar: 8, plank: 2 }, { iron_bar: 14, plank: 4 }]);
    expect(workOn(plate(), plate({ metal: 'silver' }))).toEqual({ takes: { silver_bar: 4 }, leaves: { iron_bar: 2 } });
    expect(ALL).toHaveLength(35);
    for (const to of ALL) expect([to, whyNot(null, to, smith(RICH))]).toEqual([to, null]);
  });

  it('is not made any richer by making it and melting it down', () => {
    for (const from of [null, ...ALL]) for (const to of ALL.filter(({ kind }) => !from || kind === from.kind)) {
      const work = workOn(from, to), back = from ? workOn(from, null).leaves : {};
      const before = plus(RICH, back), after = [work.leaves, sparedOf(work), workOn(to, null).leaves].reduce((sum, more) => plus(sum, more), plus(RICH, work.takes, -1));
      for (const item of Object.keys(after)) if (many(after, item) > many(before, item)) expect.fail(`${item} from ${JSON.stringify(from)} to ${JSON.stringify(to)}`);
    }
  });

  it('has a drawing and a metal to choose, and no grip, jewel or element; nor is there a royal one', () => {
    const { plans, metals, grips, jewels, elements, seats } = offerFor(null, plate(), smith());
    expect([plans.map(({ says }) => says), metals.length, grips, jewels, elements, seats]).toEqual([['Iron Chestplate', 'Forged Plate', 'Castle-Crested Plate'], 7, [], [], [], 0]);
    expect(offerFor(null, standard('helmet', 'base'), smith()).plans).toHaveLength(1);
    expect([whyNot(null, plate({ plan: 'legendary' }), smith(RICH)), whyNot(null, { ...standard('shield', 'base'), plan: 'forged' }, smith(RICH))]).toEqual([
      'There is no such drawing of an Iron Chestplate.', 'There is no such drawing of a Kingdom Shield.',
    ]);
    expect(whyNot(null, plate({ jewels: [ruby] }), smith(RICH))).toBe('There is no room in it for a jewel.');
  });

  it('counts for a quest as all that was made on the way, and teaches by the metal in it', () => {
    expect(countsAs(null, standard('chestplate', 'crested'))).toEqual(['chestplate', 'chestplate_forged', 'chestplate_crested']);
    expect([learnedBy(null, plate()), learnedBy(plate(), plate({ metal: 'gold' }))]).toEqual([52, 0]);
  });
});

describe('work at the forge', () => {
  it('takes only what a weapon does not have already', () => {
    expect(workOn(sword(), sword({ plan: 'forged' }))).toEqual({ takes: { iron_bar: 3, plank: 1 }, leaves: {} });
    expect(workOn(sword(), sword({ grip: 'leather', jewels: [ruby] }))).toEqual({ takes: { leather: 1, ruby_clear: 1 }, leaves: {} });
    expect(workOn(sword({ metal: 'steel' }), sword({ metal: 'blued' }))).toEqual({ takes: { wood: 3 }, leaves: {} });
  });

  it('takes a new metal whole, and half of the old one comes back', () => {
    expect(workOn(sword({ plan: 'forged', metal: 'iron' }), sword({ plan: 'forged', metal: 'silver' }))).toEqual({ takes: { silver_bar: 6 }, leaves: { iron_bar: 3 } });
  });

  it('gives back a jewel that is taken out, and nothing of a grip', () => {
    expect(workOn(sword({ grip: 'leather', jewels: [ruby] }), sword({ grip: 'oak', jewels: [diamond] }))).toEqual({ takes: { plank: 2, diamond_perfect: 1 }, leaves: { ruby_clear: 1 } });
  });

  it('gives back half of the metal and every jewel when a weapon is melted down', () => {
    expect(workOn(sword({ plan: 'crested', metal: 'silver', grip: 'leather', jewels: [ruby, ruby] }), null)).toEqual({ takes: {}, leaves: { silver_bar: 5, ruby_clear: 2 } });
    expect(workOn(sword({ metal: 'gold' }), null).leaves).toEqual({ gold: 22 });
    expect(workOn(standard('crossbow', 'base'), null)).toEqual({ takes: {}, leaves: {} }); // (one bar, and there is no half of it)
  });

  it('never makes something of nothing: there is no more of anything in satchel and weapon together than before', () => {
    for (const [i, from] of SOME.entries()) {
      const to = SOME[(i + 7) % SOME.length], { takes, leaves } = workOn(from, to);
      const before = plus(RICH, stuffOf(from)), after = plus(plus(plus(RICH, takes, -1), leaves), stuffOf(to));
      for (const item of Object.keys(after)) if (many(after, item) > many(before, item)) expect.fail(`${item} from ${JSON.stringify(from)} to ${JSON.stringify(to)}`);
    }
  });

  it('earns nobody anything by making weapons and melting them down again, however lucky they are', () => {
    for (const [i, from] of SOME.entries()) {
      const to = SOME[(i + 7) % SOME.length], work = workOn(from, to);
      const before = plus(RICH, workOn(from, null).leaves), after = [work.leaves, sparedOf(work), workOn(to, null).leaves].reduce((sum, more) => plus(sum, more), plus(RICH, work.takes, -1));
      for (const item of Object.keys(after)) if (many(after, item) > many(before, item)) expect.fail(`${item} from ${JSON.stringify(from)} to ${JSON.stringify(to)}`);
    }
  });

  it('costs metal even whoever is always lucky, each time a blade is made and melted down', () => {
    for (const to of SOME.filter(({ plan }) => plan !== 'base')) {
      const work = workOn(null, to), back = plus(sparedOf(work), workOn(to, null).leaves);
      for (const item of Object.keys(sparedOf(work))) expect([to, item, many(back, item) < many(work.takes, item)]).toEqual([to, item, true]);
    }
  });

  it('takes ground jewels to quench a blade in, besides those that are set into it, and they are gone for good', () => {
    expect(workOn(null, sword({ element: 'venom' }))).toEqual({ takes: { iron_bar: 3, plank: 1, emerald_clear: 2 }, leaves: {} });
    expect(workOn(sword(), sword({ element: 'flame' }))).toEqual({ takes: { ruby_clear: 2 }, leaves: {} });
    expect(workOn(sword(), sword({ element: 'flame', jewels: [ruby] }))).toEqual({ takes: { ruby_clear: 3 }, leaves: {} });
    // (one that is taken out of it for that is as good as any)
    expect(workOn(sword({ jewels: [ruby] }), sword({ element: 'flame' }))).toEqual({ takes: { ruby_clear: 1 }, leaves: {} });
    // nothing for one that it has already, and nothing to be rid of it: but nothing of it comes back
    expect(workOn(sword({ element: 'flame' }), sword({ element: 'flame', grip: 'leather' }))).toEqual({ takes: { leather: 1 }, leaves: {} });
    expect(workOn(sword({ element: 'flame' }), sword())).toEqual({ takes: {}, leaves: {} });
    expect(workOn(sword({ element: 'flame' }), sword({ element: 'dark' }))).toEqual({ takes: { ruby_flawed: 1, sapphire_flawed: 1, emerald_flawed: 1, diamond_flawed: 1 }, leaves: {} });
    expect(workOn(sword({ element: 'light', jewels: [ruby] }), null)).toEqual({ takes: {}, leaves: { iron_bar: 1, ruby_clear: 1 } });
  });

  it('takes as much in jewels for every element: two clear ones, or four that are flawed', () => {
    const worth = { flawed: 1, clear: 2, perfect: 4 } as Record<string, number>;
    for (const element of ELEMENTS) {
      const dust = Object.entries(OF_ELEMENT[element].takes).map(([item, many]) => worth[item.split('_')[1]] * many!);
      expect([element, dust.reduce((sum, much) => sum + much, 0)]).toEqual([element, 4]);
    }
  });

  it('leaves a lucky hand a quarter of the metal it takes, and none of the rest', () => {
    expect(sparedOf(workOn(null, sword({ plan: 'crested', metal: 'steel', grip: 'oak', jewels: [ruby] })))).toEqual({ steel_bar: 2 });
    expect(sparedOf(workOn(null, standard('crossbow', 'base')))).toEqual({});
  });

  it('teaches as much as it always did, for the metal and wood that are worked', () => {
    const taught = (kind: 'sword' | 'halberd') => [learnedBy(null, { ...standard(kind, 'base') }),
      ...(['forged', 'crested'] as const).map((plan, i) => learnedBy({ ...standard(kind, MELEE_TIER_ORDER[i]), metal: 'iron' }, { ...standard(kind, plan), metal: 'iron' }))];
    expect([taught('sword'), taught('halberd')]).toEqual([[40, 60, 102], [60, 90, 138]]); // (it was 40, 60, 100 and 55, 85, 140)
    expect(learnedBy(null, standard('sword', 'legendary'))).toBe(432);
  });

  it('teaches nothing by another metal, a grip or a jewel', () => {
    for (const plan of MELEE_TIER_ORDER) for (const metal of METALS) expect(learnedBy(sword({ plan }), sword({ plan, metal }))).toBe(0);
    expect(learnedBy(sword(), sword({ grip: 'oak', jewels: [ruby] }))).toBe(0);
  });

  it('teaches something by quenching, whatever it is and however often, and nothing by leaving the blade as it is', () => {
    for (const element of ELEMENTS) expect(learnedBy(sword(), sword({ element }))).toBe(40);
    expect(learnedBy(null, sword({ element: 'frost' }))).toBe(learnedBy(null, sword()) + 40);
    expect([learnedBy(sword({ element: 'frost' }), sword({ element: 'frost', grip: 'oak' })), learnedBy(sword({ element: 'frost' }), sword())]).toEqual([0, 0]);
  });

  it('makes the edge sharp again where metal was in the fire, and only there', () => {
    expect([isForged(sword(), sword({ element: 'light' })), isForged(sword({ element: 'light' }), sword({ element: 'dark' })), isForged(sword({ element: 'light' }), sword())]).toEqual([true, true, false]);
    expect([isForged(null, sword()), isForged(sword(), sword({ metal: 'star' })), isForged(sword(), sword({ plan: 'forged' }))]).toEqual([true, true, true]);
    expect([isForged(sword(), sword({ grip: 'oak' })), isForged(sword(), sword({ jewels: [ruby] })), isForged(sword({ metal: 'steel' }), sword({ metal: 'blued' }))]).toEqual([false, false, false]);
  });

  it('counts for a quest as all that was made on the way', () => {
    expect(countsAs(null, sword({ plan: 'crested' }))).toEqual(['sword', 'sword_forged', 'sword_crested']);
    expect(countsAs(sword(), sword({ plan: 'crested' }))).toEqual(['sword_forged', 'sword_crested']);
    expect(countsAs(sword(), sword({ metal: 'steel' }))).toEqual([]);
    expect([countsAs(null, standard('spear', 'crested')), countsAs(standard('spear', 'base'), standard('spear', 'crested'))]).toEqual([['spear'], []]);
  });

  it('makes a finer jewel of any but the finest', () => {
    expect((['flawed', 'clear', 'perfect'] as const).map(finerThan)).toEqual(['clear', 'perfect', null]);
  });
});

describe('a smith cannot', () => {
  const not = (from: Design | null, to: Design, who = smith(RICH)) => whyNot(from, to, who);

  it('make anything before they have learned to, nor work by a royal drawing without one, or before they are good enough', () => {
    expect(not(null, sword(), smith(RICH, { unlocks: [] }))).toBe('You have yet to learn smithing.');
    const { royal_sword: _, ...rest } = RICH, legendary = sword({ plan: 'legendary' });
    expect([not(null, legendary, smith(rest)), not(null, standard('halberd', 'legendary'), smith(rest))]).toEqual(['You need a Royal Sword Drawing for that.', null]);
    expect(not(null, legendary, smith(RICH, { xp: { ...ZERO_XP, smithing: 1249 } }))).toBe('That is work for a smith of level 5, and you are at level 4.');
    expect(not(null, legendary, smith(RICH, { xp: { ...ZERO_XP, smithing: 1250 } }))).toBeNull();
  });

  it('make a weapon plainer, or into what it is already, or into one of another kind', () => {
    expect(not(sword({ plan: 'crested' }), sword({ plan: 'forged' }))).toBe('It is finer than that already.');
    expect(not(sword(), sword())).toBe('It is made like that already.');
    expect(not(sword(), standard('spear', 'forged'))).toBe('No smith makes Spears out of Knight Swords.');
  });

  it('set more jewels than there is room for', () => {
    expect(not(null, sword({ jewels: [ruby, ruby] }))).toBe('There is only room in it for 1 jewel.');
    expect(not(null, sword({ metal: 'star', jewels: [ruby] }))).toBe('There is no room in it for a jewel.');
  });

  it('quench a blade before they are good enough, nor the heads of what a bow shoots; to be rid of an element takes no skill', () => {
    const at = (level: number) => smith(RICH, { xp: { ...ZERO_XP, smithing: level } }), flame = sword({ element: 'flame' });
    expect([not(sword(), flame, at(449)), not(sword(), flame, at(450)), not(null, flame, at(449))]).toEqual([
      'That is work for a smith of level 3, and you are at level 2.', null, 'That is work for a smith of level 3, and you are at level 2.',
    ]);
    expect([not(flame, sword(), at(0)), not(flame, sword({ element: 'flame', grip: 'oak' }), at(0))]).toEqual([null, null]);
    expect(not(sword(), flame, smith(RICH, { unlocks: [] }))).toBe('You have yet to learn smithing.');
    for (const kind of ['crossbow', 'longbow'] as const) {
      const burning = { ...standard(kind, 'base'), element: 'flame' } as const;
      expect([not(null, burning, at(449)), not(null, burning, at(450)), not(standard(kind, 'base'), burning, smith({ ruby_clear: 2 }))]).toEqual(['That is work for a smith of level 3, and you are at level 2.', null, null]);
    }
    expect(not(sword(), flame, smith({ ruby_clear: 1 }))).toBe('You need 1 more Clear Ruby.');
    expect(not(flame, flame)).toBe('It is made like that already.');
  });

  it('do it with less than it takes', () => {
    expect(not(null, sword({ metal: 'steel', jewels: [ruby] }), smith({ steel_bar: 1 }))).toBe('You need 2 more Steel Bars, 1 more Plank and 1 more Clear Ruby.');
    // (of more things than that it says only how many)
    expect(not(null, sword({ metal: 'steel', jewels: [ruby], grip: 'leather' }), smith({ steel_bar: 1 }))).toBe('You still need 4 of the things that it takes.');
    expect(not(sword({ metal: 'steel' }), sword({ metal: 'steel', plan: 'forged' }), smith({ steel_bar: 3, plank: 1 }))).toBeNull();
  });

  it('but can make every weapon there is once they have it all', () => {
    for (const to of SOME) expect([to, not(null, to)]).toEqual([to, null]);
  });
});

describe('what there is to choose from', () => {
  it('is all there is, each with what they have of its stuff', () => {
    const { plans, metals, grips, jewels, seats, not } = offerFor(null, sword({ metal: 'silver' }), smith({ iron_bar: 3, steel_bar: 2, plank: 3, ruby_clear: 1 }));
    expect([plans.map(({ it }) => it), grips.map(({ it }) => it), jewels.length, seats]).toEqual([MELEE_TIER_ORDER, GRIPS, 12, 1]);
    expect(metals.map(({ it, has }) => [it, has])).toEqual([
      ['iron', { iron_bar: 3 }], ['steel', { steel_bar: 2 }], ['blued', { steel_bar: 2 }], ['silver', { silver_bar: 0 }], ['gold', { gold: 0 }],
      ['black', { black_bar: 0 }], ['star', { star_bar: 0 }],
    ]);
    expect(grips.map(({ has }) => has)).toEqual([{}, { leather: 0 }, { wood: 0 }, { plank: 3 }]);
    expect(jewels.filter(({ have }) => have).map(({ name, have }) => [name, have])).toEqual([['Clear Ruby', 1]]);
    expect(not).toBe('You need 3 more Silver Bars.');
  });

  it('says why a drawing is not for them, and which are plainer than the weapon they have', () => {
    const { plans } = offerFor(sword({ plan: 'forged' }), sword({ plan: 'forged' }), smith(RICH, { xp: { ...ZERO_XP, smithing: 0 } }));
    expect(plans.map(({ not, less }) => [not, less])).toEqual([
      ['It is finer than that already.', true], [null, false], [null, false], ['That is work for a smith of level 5, and you are at level 0.', false],
    ]);
  });

  it('says for each drawing how many jewels there is room for in the metal it is to be, and which drawing it lacks', () => {
    const { plans } = offerFor(null, { ...standard('halberd', 'base'), metal: 'star' }, smith(RICH, { inventory: { ...RICH, royal_halberd: 0 } }));
    expect(plans.map(({ says, not }) => [says, not])).toEqual([
      ['No room for a jewel', null], ['No room for a jewel', null], ['Room for 1 jewel', null], ['Room for 2 jewels', 'You need a Royal Halberd Drawing for that.'],
    ]);
  });

  it('counts a jewel that is set already as gone, and one that would be taken out as there', () => {
    const left = (from: Design | null, to: Design) => offerFor(from, to, smith({ ruby_clear: 2 })).jewels.find(({ name }) => name === 'Clear Ruby')!.have;
    const crested = sword({ plan: 'crested' });
    expect([left(null, crested), left(null, { ...crested, jewels: [ruby] }), left(null, { ...crested, jewels: [ruby, ruby] })]).toEqual([2, 1, 0]);
    expect(left({ ...crested, jewels: [ruby] }, crested)).toBe(3);
  });

  it('is, for every weapon, every element, and why one cannot be had: for want of skill or of jewels, but not of metal', () => {
    const offered = (from: Design | null, to: Design, who: Smith) => Object.fromEntries(offerFor(from, to, who).elements.map(({ it, not }) => [it, not]));
    const all = { ruby_clear: 2, sapphire_clear: 1, diamond_clear: 1, emerald_clear: 1 };
    const NONE = 'You need 1 Flawed Ruby, 1 Flawed Sapphire, 1 Flawed Emerald and 1 Flawed Diamond.';
    expect(offered(null, sword(), smith(all))).toEqual({
      flame: null, frost: null, lightning: 'You need 1 more Clear Sapphire.', venom: 'You need 1 more Clear Emerald.', light: 'You need 1 more Clear Diamond.', dark: NONE.replaceAll('You need 1', 'You need 1 more').replaceAll(', 1', ', 1 more').replace('and 1', 'and 1 more'),
    });
    // one that is to be set into it cannot be ground as well; and one that it has takes nothing
    expect(offered(null, sword({ jewels: [ruby] }), smith(all)).flame).toBe('You need 1 more Clear Ruby.');
    expect(offered(sword({ element: 'venom' }), sword({ element: 'flame' }), smith({}, { xp: ZERO_XP }))).toEqual({
      ...Object.fromEntries(ELEMENTS.map((element) => [element, 'That is work for a smith of level 3, and you are at level 0.'])), venom: null,
    });
    for (const kind of WEAPON_SLOTS) expect([kind, offerFor(null, standard(kind, 'base'), smith()).elements.length]).toEqual([kind, 6]);
  });

  it('comes with what it takes, and with what is left over', () => {
    const { work } = offerFor(sword({ metal: 'steel', jewels: [ruby] }), sword({ metal: 'silver', plan: 'forged' }), smith({ silver_bar: 2 }));
    expect(work).toEqual({ takes: { silver_bar: 6, plank: 1 }, leaves: { steel_bar: 1, ruby_clear: 1 } });
  });
});
