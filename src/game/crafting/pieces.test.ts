import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemId, Villager } from '../types';
import { audio } from '@/lib/audio';
import { mulberry32, pickWith } from '@/lib/rng';
import { CHESTPLATE_ITEM, TIER_BY_PLAN } from '../data/armor';
import { MELEE_TIER_ORDER, meleeTierItem } from '../data/melee';
import { RECIPES } from '../data/recipes';
import { WEAPON_SLOTS } from '../data/weapons';
import { HERO, game } from '@/testing/session';
import { useGameStore } from '../store/gameStore';
import { COUNTED, itemOf } from './designs';
import { ELEMENTS } from './elements';
import { ARMORY, SATCHEL, TAM, cleanName, heldBy, inHand, settled, suitOf, wholePieces, type Piece } from './pieces';

const villager = (id: string): Villager => ({ id, name: id, job: 'defender' });
/** a sword that somebody went to some trouble for */
const own = (more: Partial<Piece> = {}): Piece => ({
  id: 'm50', kind: 'sword', plan: 'base', metal: 'star', grip: 'oak', jewels: [], condition: 60, at: SATCHEL, ...more,
});
/** starts from `pieces`, with the counts that go with them */
const holding = (...pieces: Piece[]) => {
  const inventory: Partial<Record<ItemId, number>> = {};
  for (const piece of pieces) inventory[itemOf(piece)] = (inventory[itemOf(piece)] ?? 0) + 1;
  useGameStore.setState({ inventory, pieces, durability: { sword: inHand(pieces, 'sword')?.condition } });
};
/** one less in the satchel, for whatever reason */
const lose = (item: ItemId) => useGameStore.setState(({ inventory }) => ({ inventory: { ...inventory, [item]: Math.max(0, (inventory[item] ?? 0) - 1) } }));
const at = (id: string) => game().pieces.find((p) => p.id === id)?.at;

let notes: string[] = [];
beforeEach(() => {
  vi.spyOn(audio, 'play').mockReturnValue(null);
  notes = [];
  game().newGame(HERO);
  useGameStore.setState({ notify: (text: string) => { notes.push(text); } });
});

describe('what is counted as one of a kind', () => {
  it('is every rung that the forge has', () => {
    for (const kind of ['sword', 'halberd'] as const) for (const plan of MELEE_TIER_ORDER) expect(itemOf({ kind, plan })).toBe(meleeTierItem(kind, plan));
    expect((['base', 'forged', 'crested'] as const).map((plan) => itemOf({ kind: 'chestplate', plan }))).toEqual(Object.values(CHESTPLATE_ITEM));
    for (const kind of [...WEAPON_SLOTS, 'shield', 'helmet'] as const) expect(itemOf({ kind, plan: 'base' })).toBe(kind);
    expect(itemOf({ kind: 'spear', plan: 'crested' })).toBe('spear');
    expect(new Set(COUNTED.map(([item]) => item)).size).toBe(COUNTED.length);
  });
});

describe('a thing of its own', () => {
  it('comes with every count that goes up, from whichever side', () => {
    game().addItems({ sword: 2, wood: 5 });
    game().grantArmory('helmet', 1);
    useGameStore.setState((s) => ({ inventory: { ...s.inventory, halberd_forged: 1 } }));
    expect(game().pieces).toEqual([
      { id: 'm1', kind: 'sword', plan: 'base', metal: 'iron', grip: 'plain', jewels: [], condition: 100, at: SATCHEL },
      { id: 'm2', kind: 'sword', plan: 'base', metal: 'iron', grip: 'plain', jewels: [], condition: 100, at: SATCHEL },
      { id: 'm3', kind: 'helmet', plan: 'base', metal: 'iron', grip: 'plain', jewels: [], condition: 100, at: ARMORY },
      { id: 'm4', kind: 'halberd', plan: 'forged', metal: 'blued', grip: 'plain', jewels: [], condition: 100, at: SATCHEL },
    ]);
  });

  it('is left alone by whatever has nothing to do with it', () => {
    game().addItems({ sword: 1 });
    const { pieces } = game();
    game().addItems({ wood: 5 });
    useGameStore.setState({ villagers: [villager('v1')] });
    expect(game().pieces).toBe(pieces);
    const was = game(), patch = { panel: 'none' as const };
    expect(settled(was, patch)).toBe(patch);
  });

  it('goes to a guard and to Tam by way of the Armory, and comes back the same', () => {
    holding(own());
    useGameStore.setState({ villagers: [villager('v1')], armory: { shield: 2 } });
    game().donateToArmory('sword', 1);
    expect(at('m50')).toBe(ARMORY);
    game().setDefenderLoadout('v1', 'sword_shield');
    expect(at('m50')).toBe('v1');
    game().unequipDefenderLoadout('v1');
    game().setCompanionLoadout('sword_shield');
    expect(at('m50')).toBe(TAM);
    game().unequipCompanionLoadout();
    expect(game().pieces.find((p) => p.id === 'm50')).toEqual({ ...own(), at: ARMORY });
  });

  it('is the last of its kind to go', () => {
    holding(own({ id: 'm1' }), own({ id: 'm2', metal: 'iron', grip: 'plain', condition: 100 }), own({ id: 'm3', jewels: [{ stone: 'ruby', cut: 'clear' }] }));
    lose('sword');
    expect(game().pieces.map((p) => p.id)).toEqual(['m1', 'm3']);
    game().donateToArmory('sword', 1);
    expect([at('m1'), at('m3')]).toEqual([ARMORY, SATCHEL]);
  });

  it('goes the later for an element that is in it: that is dearer than any one jewel', () => {
    holding(own({ id: 'm1', jewels: [{ stone: 'ruby', cut: 'perfect' }] }), own({ id: 'm2', element: 'frost' }), own({ id: 'm3' }));
    expect(inHand(game().pieces, 'sword')?.id).toBe('m2');
    game().donateToArmory('sword', 2);
    expect([at('m1'), at('m2'), at('m3')]).toEqual([ARMORY, SATCHEL, ARMORY]);
  });

  it('goes the bluntest first, of those that are alike: the sharp one is not given away', () => {
    const plain = { metal: 'iron', grip: 'plain' } as const;
    holding(own({ ...plain, id: 'm1', condition: 2 }), own({ ...plain, id: 'm2', condition: 100 }));
    expect(game().durability.sword).toBe(2);
    game().donateToArmory('sword', 1);
    expect([at('m1'), at('m2'), game().durability.sword]).toEqual([ARMORY, SATCHEL, 100]);
  });

  it('is of what the forge always makes it of, when it comes from anywhere else', () => {
    holding();
    game().addItems({ helmet: 1, chestplate_forged: 1, chestplate_crested: 1, sword_crested: 1 });
    expect(Object.fromEntries(game().pieces.map((p) => [itemOf(p), p.metal]))).toEqual({ helmet: 'iron', chestplate_forged: 'blued', chestplate_crested: 'gold', sword_crested: 'silver' });
  });

  it('is on whoever has it: the player what they have chosen, anybody else the one they have', () => {
    const helm = { kind: 'helmet', grip: 'plain' } as const;
    holding(own({ ...helm, id: 'm1', metal: 'gold' }), own({ ...helm, id: 'm2', metal: 'steel', chosen: true }));
    expect(suitOf(game().pieces)).toMatchObject({ shield: null, helmet: { id: 'm2' }, chestplate: null });
    expect(suitOf([{ ...own({ ...helm, metal: 'black' }), at: 'v1' }], 'v1')).toMatchObject({ helmet: { metal: 'black' } });
    expect(heldBy(game().pieces, 'v1', 'helmet')).toBeNull();
  });

  it('goes with whoever has it when they are gone', () => {
    useGameStore.setState({ armory: { sword: 1, shield: 1, helmet: 1 }, villagers: [villager('v1'), villager('v2')] });
    game().setDefenderLoadout('v1', 'sword_shield');
    useGameStore.setState({ villagers: [villager('v2')] });
    expect(game().pieces.map((p) => [p.kind, p.at])).toEqual([['helmet', ARMORY]]);
  });

  it('wears by itself, and a sharp one is taken up when one has gone blunt', () => {
    const wear = (times: number) => { for (let i = 0; i < times; i++) game().useTool('sword'); };
    game().addItems({ sword: 1 });
    wear(10);
    game().addItems({ sword: 1 }); // the one in hand is as worn as before
    const [one, other] = game().pieces.map((p) => p.condition);
    expect([one < 100, other, game().durability.sword]).toEqual([true, 100, one]);
    wear(45);
    expect(notes).toEqual(['Your Knight Sword is worn out, so you use your other one now.']);
    expect(game().pieces.map((p) => p.condition > 0)).toEqual([false, true]);
    wear(60);
    expect([notes.length, notes.at(-1)]).toEqual([2, 'Your Knight Sword is worn out. Repair it at the workbench.']);
    expect(game().durability.sword).toBe(0);
    game().addItems({ iron_bar: 9, plank: 9 });
    game().repairTool('sword');
    expect(game().pieces.map((p) => p.condition)).toEqual([100, 0]);
  });

  it('is saved, and is there again', () => {
    holding(own({ jewels: [{ stone: 'emerald', cut: 'flawed' }] }));
    game().donateToArmory('sword', 1);
    const { pieces } = game(), text = JSON.stringify(game().toSave());
    game().newGame(HERO);
    expect(game().pieces).toEqual([]);
    game().loadFromSave(JSON.parse(text));
    expect(game().pieces).toEqual(pieces);
  });
});

describe('a save that is broken where the pieces are', () => {
  const ruby = { stone: 'ruby', cut: 'clear' } as const, good = own({ jewels: [ruby] });

  it('keeps what is whole of them', () => {
    expect(wholePieces([good])).toEqual([good]);
    for (const element of ELEMENTS) for (const kind of WEAPON_SLOTS) expect(wholePieces([{ ...good, kind, element }])).toEqual([{ ...good, kind, element }]);
    for (const nothing of [undefined, null, {}, 'm1', 7]) expect(wholePieces(nothing)).toEqual([]);
    const broken = [
      null, 7, 'm1', [], {}, { ...good, id: undefined }, { ...good, id: 'x1' }, { ...good, id: 1 }, { ...good, kind: 'spoon' }, { ...good, plan: 'best' },
      { ...good, element: 'water' }, { ...good, element: null }, { ...good, kind: 'helmet', element: 'flame' },
      { ...good, metal: 'tin' }, { ...good, grip: null }, { ...good, jewels: undefined }, { ...good, jewels: {} }, { ...good, jewels: [null] },
      { ...good, jewels: [{ stone: 'ruby', cut: 'round' }] }, { ...good, condition: null }, { ...good, condition: '60' }, { ...good, at: undefined }, { ...good, chosen: 'yes' },
    ];
    for (const one of broken) expect([one, wholePieces([one, good])]).toEqual([one, [good]]);
    expect(wholePieces([good, { ...good, kind: 'helmet' }])).toEqual([good]); // (no two are the same one)
  });

  it('keeps a name as far as it can be one, and never loses the sword over it', () => {
    const named = (name: unknown) => wholePieces([{ ...good, name }]);
    expect(named('Lionheart')).toEqual([{ ...good, name: 'Lionheart' }]);
    expect(named('Ögmundr, the 2nd')).toEqual([{ ...good, name: 'Ögmundr, the 2nd' }]);
    for (const nothing of [undefined, null, 7, {}, '', '  \n\t ', '{}', '\u200b\u202e']) {
      const [one] = named(nothing);
      expect([nothing, one.id, one.name]).toEqual([nothing, good.id, undefined]);
    }
    expect(['  a   b ', 'press {block} now', 'x\u0000y', 'x'.repeat(99), `${'x'.repeat(23)} y`, '🗡'.repeat(30)].map(cleanName)).toEqual(['a b', 'press block now', 'x y', 'x'.repeat(24), 'x'.repeat(23), '🗡'.repeat(24)]);
  });

  it('is opened all the same, with as many swords as before', () => {
    holding(good);
    game().addItems({ sword: 1, helmet: 1 });
    const text = JSON.stringify(game().toSave());
    for (const pieces of [undefined, null, {}, [null], [{ ...good, jewels: undefined }], [good, {}]]) {
      game().loadFromSave({ ...JSON.parse(text), pieces });
      game().addItems({ sword: 1 });
      expect(game().pieces.map((p) => p.kind).sort()).toEqual(['helmet', 'sword', 'sword', 'sword']);
      expect(game().pieces.some((p) => p.metal === 'star')).toBe(Array.isArray(pieces) && pieces.length === 2);
    }
  });
});

describe('whatever one does', () => {
  it('the counts and the pieces say the same, and nothing of one\'s own is lost while a plain one like it is left, or one that the player chose to use', () => {
    const rnd = mulberry32(50), some = <T>(of: readonly T[]) => pickWith(rnd, of);
    const items = COUNTED.map(([item]) => item), ids = ['v1', 'v2', 'v3'];
    const deeds: (() => void)[] = [
      () => game().addItems({ [some(items)]: some([1, 2]) }),
      () => game().grantArmory(some(items), 1),
      () => lose(some(items)),
      () => game().buyOffer(some(items), 1, 1),
      () => { game().craft(some(RECIPES.filter((r) => items.includes(r.output))).id); },
      () => game().donateToArmory(some(items), some([1, 3])),
      () => game().setDefenderLoadout(some(ids), some(['sword_shield', 'halberd', 'bow']), some([undefined, ...MELEE_TIER_ORDER])),
      () => game().unequipDefenderLoadout(some(ids)),
      () => game().equipVillagerGear(some(ids), some(['helmet', 'chestplate'])),
      () => game().unequipVillagerGear(some(ids), some(['helmet', 'chestplate'])),
      () => game().equipVillagerChestplate(some(ids), some(['iron', 'forged', 'crested'])),
      () => game().setCompanionLoadout(some(['sword_shield', 'halberd'])),
      () => game().unequipCompanionLoadout(),
      () => game().equipCompanionHelmet(),
      () => game().equipCompanionChestplate(some(['iron', 'forged', 'crested'])),
      // ...and one certain piece, whether it lies in the Armory or not
      () => {
        const { id, kind, plan } = some([...game().pieces, own()]), who = some([...ids, TAM]), tier = TIER_BY_PLAN[plan];
        if (kind === 'shield') game().changeShield(who, id);
        else if (who === TAM) {
          if (kind === 'helmet') game().equipCompanionHelmet(id);
          else if (kind === 'chestplate') game().equipCompanionChestplate(tier, id);
          else if (kind === 'sword' || kind === 'halberd') game().setCompanionLoadout(kind === 'sword' ? 'sword_shield' : kind, plan, id);
        } else if (kind === 'helmet') game().equipVillagerGear(who, kind, id);
        else if (kind === 'chestplate') game().equipVillagerChestplate(who, tier, id);
        else if (kind !== 'spear' && kind !== 'longbow') game().setDefenderLoadout(who, kind === 'sword' ? 'sword_shield' : kind === 'crossbow' ? 'bow' : kind, plan, id);
      },
      () => { const { id, kind, plan } = some([...game().pieces, own()]); game().donateToArmory(itemOf({ kind, plan }), 1, id); },
      () => game().useTool(some(['sword', 'halberd', 'spear', 'axe'])),
      () => game().repairTool(some(['sword', 'halberd', 'spear', 'axe'])),
      () => game().takeInHand(some([...game().pieces, own()]).id),
      // one of the player's things is given something of its own
      () => {
        const piece = some(game().pieces.filter((p) => p.at === SATCHEL));
        if (piece) useGameStore.setState((s) => ({ pieces: s.pieces.map((p) => (p === piece ? { ...p, metal: 'star' as const } : p)) }));
      },
    ];
    useGameStore.setState({ villagers: ids.map(villager), unlocks: RECIPES.flatMap((r) => r.requiresUnlock ?? []) });
    const stars = () => game().pieces.filter((p) => p.metal === 'star');
    const counted = (stock: Partial<Record<ItemId, number>>) => items.map((item) => `${item} ${stock[item] ?? 0}`).join();
    for (let n = 0; n < 5000; n++) {
      if (n % 50 === 0) useGameStore.setState((s) => ({ inventory: { ...s.inventory, gold: 9999, iron_bar: 99, plank: 99, wood: 99, stone: 99 } }));
      const before = stars();
      some(deeds)();
      const { inventory, armory, pieces, durability } = game();
      const has = (where: string) => {
        const stock: Partial<Record<ItemId, number>> = {};
        for (const p of pieces) if (p.at === where) stock[itemOf(p)] = (stock[itemOf(p)] ?? 0) + 1;
        return stock;
      };
      expect([counted(has(SATCHEL)), counted(has(ARMORY))]).toEqual([counted(inventory), counted(armory)]);
      for (const kind of ['sword', 'halberd', 'spear'] as const) {
        const hand = inHand(pieces, kind);
        if (hand && hand.condition !== (durability[kind] ?? 100)) expect.fail(`the ${kind} in hand is at ${hand.condition}, and ${durability[kind]} is said`);
      }
      const all = new Set(pieces.map((p) => p.id));
      expect(all.size).toBe(pieces.length);
      const gone = before.filter((p) => !all.has(p.id) && pieces.some((q) => q.at === p.at && itemOf(q) === itemOf(p) && q.metal !== 'star' && !q.chosen));
      expect(gone).toEqual([]);
    }
    // (and there was something to lose)
    expect(stars().length).toBeGreaterThan(5);
  });
});
