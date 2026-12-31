// The player at the forge: what they make, make over, melt down and take in hand.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { mulberry32, pickWith } from '@/lib/rng';
import { begin, game } from '@/testing/session';
import { COUNTED, everyDesign, itemOf, standard, type Design } from '../../crafting/designs';
import { plus, whyNot, workOn, type Stock } from '../../crafting/forge';
import { ARMORY, SATCHEL, inHand, type Piece } from '../../crafting/pieces';
import { nameOf } from '../../crafting/words';
import { ITEMS } from '../../data/items';
import { QUESTS } from '../../data/quests';
import { WEAPON_SLOTS, isWeapon, type WeaponSlot } from '../../data/weapons';
import type { ItemId } from '../../types';
import { useGameStore } from '../gameStore';

const ruby = { stone: 'ruby', cut: 'clear' } as const;
const sword = (more: Partial<Design> = {}): Design => ({ ...standard('sword', 'base'), ...more });
const RICH = Object.fromEntries(Object.keys(ITEMS).filter((id) => !COUNTED.some(([item]) => item === id)).map((id) => [id, 999])) as Stock;
const has = (item: ItemId) => game().inventory[item] ?? 0;
const own = (kind: WeaponSlot) => game().pieces.filter((piece) => piece.kind === kind && piece.at === SATCHEL);

let said: string[] = [];
beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(audio, 'play').mockReturnValue(null);
  said = [];
  begin({ unlocks: ['smithing'], inventory: { ...RICH }, notify: (text: string) => { said.push(text); } });
});

describe('a weapon', () => {
  it('is made as it was asked for, of what it takes', () => {
    const to = sword({ metal: 'steel', grip: 'leather', jewels: [ruby] });
    expect(game().forge(to)).toBe('m1');
    expect(own('sword')).toEqual([{ ...to, id: 'm1', condition: 100, at: SATCHEL }]);
    expect([has('sword'), has('steel_bar'), has('plank'), has('leather'), has('ruby_clear')]).toEqual([1, 996, 998, 998, 998]);
    expect([said[0], game().stats.itemsCrafted, game().xp.smithing > 0]).toEqual(['You made a Steel Sword of Embers.', 1, true]);
  });

  it('is not made without what it takes, and nothing is lost', () => {
    useGameStore.setState({ inventory: { iron_bar: 2, plank: 9 } });
    expect(game().forge(sword())).toBeNull();
    expect([game().inventory, own('sword'), said]).toEqual([{ iron_bar: 2, plank: 9 }, [], []]);
  });

  it('is made over into another, and stays the same one', () => {
    game().forge(sword({ jewels: [ruby] }));
    const [{ id }] = own('sword');
    for (let i = 0; i < 10; i++) game().useTool('sword');
    const worn = own('sword')[0].condition, bars = has('iron_bar');
    expect(game().forge(sword({ jewels: [ruby], grip: 'oak' }), id)).toBe(id);
    expect([own('sword')[0].condition === worn, worn < 100, said.at(-1)]).toEqual([true, true, 'Your Iron Sword of Embers is ready.']);
    expect(game().forge(sword({ plan: 'crested', metal: 'silver' }), id)).toBe(id);
    expect(own('sword')).toEqual([{ ...sword({ plan: 'crested', metal: 'silver' }), id, condition: 100, at: SATCHEL }]);
    expect([has('sword'), has('sword_crested'), has('iron_bar') - bars, has('ruby_clear'), game().durability.sword]).toEqual([0, 1, 1, 999, 100]);
    expect(said.at(-1)).toBe('Your Iron Sword of Embers is a Crested Sword now.');
  });

  it('has a name of its own if they give it one, which it keeps when it is made over, saved, given away and taken back', () => {
    useGameStore.setState({ villagers: [{ id: 'v1', name: 'Edda', job: 'defender' }], armory: { shield: 1 } });
    game().forge(sword());
    game().forge(sword());
    game().callIt('m2', '  Lionheart ');
    expect([own('sword')[0].name, said.at(-1), Object.hasOwn(own('sword')[1], 'name')]).toEqual(['Lionheart', 'Your Knight Sword is called Lionheart from now on.', false]);
    game().forge(sword({ metal: 'steel' }), 'm2');
    expect([own('sword')[0], said.at(-1)]).toMatchObject([{ name: 'Lionheart', metal: 'steel' }, 'Your Lionheart is ready.']);
    game().donateToArmory('sword', 1); // (of two that are counted as the same it is the last to go)
    expect(own('sword').map(({ id }) => id)).toEqual(['m2']);
    game().donateToArmory('sword', 1, 'm2');
    expect(said.at(-1)).toBe('You put Lionheart in the Armory.');
    game().setDefenderLoadout('v1', 'sword_shield', 'base', 'm2');
    expect(said.at(-1)).toBe('Edda takes Lionheart from the Armory.');
    game().loadFromSave(JSON.parse(JSON.stringify(game().toSave())));
    expect(game().pieces.find(({ id }) => id === 'm2')).toMatchObject({ at: 'v1', name: 'Lionheart' });
    useGameStore.setState({ dirty: false });
    game().callIt('m2', 'Mine'); // (it is not in the satchel)
    expect([game().dirty, game().pieces.find(({ id }) => id === 'm2')?.name]).toEqual([false, 'Lionheart']);
  });

  it('loses its name again when there is nothing in what they write, and is said to have no other than it has', () => {
    game().forge(sword({ metal: 'gold' }));
    game().callIt('m1', 'Dawn');
    useGameStore.setState({ dirty: false });
    game().callIt('m1', ' Dawn');
    expect([game().dirty, own('sword')[0].name]).toEqual([false, 'Dawn']);
    game().callIt('m1', ' \n ');
    expect([own('sword')[0], said.at(-1), game().dirty]).toEqual([{ ...sword({ metal: 'gold' }), id: 'm1', condition: 100, at: SATCHEL }, 'Dawn is only a Gold Sword again.', true]);
  });

  it('is not made over by whoever does not have it', () => {
    game().grantArmory('sword', 1);
    const [{ id }] = game().pieces;
    expect([game().forge(sword({ metal: 'steel' }), id), game().forge(sword({ metal: 'steel' }), 'm77')]).toEqual([null, null]);
    expect([game().pieces, has('steel_bar')]).toEqual([[{ ...sword(), id, condition: 100, at: ARMORY }], 999]);
  });

  it('counts for a quest as what it was on the way, too', () => {
    const asks = QUESTS.findIndex(({ objectives }) => objectives.some(({ kind, target }) => kind === 'craft' && target === 'sword')), quest = QUESTS[asks];
    useGameStore.setState({ completedQuests: QUESTS.slice(0, asks).map(({ id }) => id) });
    game().forge(sword({ plan: 'forged' }));
    expect(game().questProgress[quest.id]).toEqual({ sword: 1 });
  });

  it('leaves metal over for whoever has a hand for it', () => {
    useGameStore.setState({ attrSpent: { craft: 25 } });
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    game().forge(sword({ metal: 'black', plan: 'crested' }));
    expect([has('black_bar'), said.slice(-2)]).toEqual([990, ['You made a Crested Black Iron Sword.', 'The work went well: 2 Black Iron Bars left over.']]);
  });

  it('is saved whatever is done to it, and only what goes through the fire counts as made', () => {
    const saves = (what: () => unknown) => { useGameStore.setState({ dirty: false }); what(); return game().dirty; };
    game().forge(sword());
    game().forge(sword());
    const oak = saves(() => game().forge(sword({ grip: 'oak' }), 'm1')), others = [() => game().takeInHand('m2'), () => game().recut({ stone: 'ruby', cut: 'clear' }), () => game().meltDown('m2')].map(saves);
    expect([oak, ...others]).toEqual([true, true, true, true]);
    expect([game().xp.smithing, game().stats.itemsCrafted]).toEqual([80, 2]);
  });

  it('is quenched for an element, and sharp then; for another in its place, and in water again for none', () => {
    useGameStore.setState({ xp: { ...game().xp, smithing: 500 } });
    game().forge(sword({ grip: 'oak' }));
    for (let i = 0; i < 10; i++) game().useTool('sword');
    const { smithing } = game().xp;
    game().forge(sword({ grip: 'oak', element: 'lightning' }), 'm1');
    expect(own('sword')).toEqual([{ ...sword({ grip: 'oak', element: 'lightning' }), id: 'm1', condition: 100, at: SATCHEL }]);
    // (it teaches 40, and whoever is of the third level gets more out of everything)
    expect([has('sapphire_clear'), said.at(-1), game().xp.smithing - smithing]).toEqual([997, 'Your Iron Sword is an Iron Lightning Sword now.', 54]);
    game().forge(sword({ grip: 'oak', element: 'dark' }), 'm1');
    expect([own('sword')[0].element, has('sapphire_clear'), has('sapphire_flawed')]).toEqual(['dark', 997, 998]);
    game().useTool('sword');
    const { condition } = own('sword')[0];
    game().forge(sword({ grip: 'oak' }), 'm1');
    expect(own('sword')).toEqual([{ ...sword({ grip: 'oak' }), id: 'm1', condition, at: SATCHEL }]);
    expect([Object.hasOwn(own('sword')[0], 'element'), condition < 100, has('sapphire_flawed'), said.at(-1)]).toEqual([false, true, 998, 'Your Iron Dark Sword is an Iron Sword now.']);
  });

  it('keeps its element when something else about it is changed, and when it is saved', () => {
    useGameStore.setState({ xp: { ...game().xp, smithing: 500 } });
    game().forge(sword({ element: 'venom' }));
    game().forge(sword({ element: 'venom', plan: 'crested', metal: 'silver' }), 'm1');
    const { pieces } = game(), saved = JSON.parse(JSON.stringify(game().toSave()));
    expect([pieces[0].element, has('emerald_clear')]).toEqual(['venom', 997]);
    begin();
    game().loadFromSave(saved);
    expect(game().pieces).toEqual(pieces);
  });

  it('is melted down for half of its metal and all of its jewels', () => {
    const id = game().forge(sword({ metal: 'star', plan: 'crested', jewels: [ruby] }))!;
    expect([has('star_bar'), has('ruby_clear')]).toEqual([988, 998]);
    expect(game().meltDown(id)).toBe(true);
    expect([own('sword'), has('sword_crested'), has('star_bar'), has('ruby_clear')]).toEqual([[], 0, 993, 999]);
    expect(said.at(-1)).toBe('You melted down your Crested Star Iron Sword of Embers. You get 5 Star Iron Bars and 1 Clear Ruby back.');
    expect(game().meltDown(id)).toBe(false);
  });
});

describe('the one in hand', () => {
  const hand = () => inHand(game().pieces, 'sword')!;

  it('is the finest, until the player chooses another, and that one is worn from then on', () => {
    game().addItems({ sword: 1, sword_crested: 1 });
    const [plain, crested] = own('sword');
    expect(hand().id).toBe(crested.id);
    game().takeInHand(plain.id);
    expect(hand().id).toBe(plain.id);
    for (let i = 0; i < 5; i++) game().useTool('sword');
    expect(own('sword').map(({ id, condition }) => [id, condition < 100])).toEqual([[plain.id, true], [crested.id, false]]);
    game().addItems({ sword_legendary: 1 });
    expect(hand().id).toBe(plain.id);
    game().takeInHand(crested.id);
    expect([hand().id, own('sword').filter(({ chosen }) => chosen).length, game().durability.sword]).toEqual([crested.id, 1, 100]);
  });

  it('is said by its own name when it goes blunt', () => {
    game().forge(sword({ metal: 'steel', jewels: [ruby] }));
    for (let i = 0; i < 200; i++) game().useTool('sword');
    expect(said.at(-1)).toBe('Your Steel Sword of Embers is worn out. Repair it at the workbench.');
    game().repairTool('sword');
    expect(said.at(-1)).toBe('Your Steel Sword of Embers is repaired!');
  });

  it('stays in hand when it goes blunt, whatever else is chosen of another kind, and is the last of those alike to go', () => {
    game().forge(sword());
    game().forge(sword({ metal: 'star' }));
    game().addItems({ halberd: 1 });
    game().takeInHand('m1');
    game().takeInHand('m3');
    for (let i = 0; i < 200; i++) game().useTool('sword');
    expect([hand().id, hand().condition]).toEqual(['m1', 0]);
    game().donateToArmory('sword', 1);
    expect(own('sword').map(({ id }) => id)).toEqual(['m1']);
  });

  it('gives way to the next when it goes blunt, and that one is named', () => {
    game().forge(sword({ metal: 'steel' }));
    game().forge(sword({ grip: 'oak' }));
    for (let i = 0; i < 200 && !said.at(-1)!.includes('worn out'); i++) game().useTool('sword');
    expect([hand().id, said.at(-1)]).toEqual(['m2', 'Your Steel Sword is worn out, so you use your Iron Sword now.']);
  });

  it('is nobody\'s choice any more once somebody else has it', () => {
    game().addItems({ sword: 1 });
    game().takeInHand(hand().id);
    game().donateToArmory('sword', 1);
    expect(game().pieces).toEqual([{ ...sword(), id: 'm1', condition: 100, at: ARMORY }]);
  });

  it('is the last of those that are alike to be given away, and is saved', () => {
    game().addItems({ sword: 2 });
    game().takeInHand('m2');
    const saved = JSON.parse(JSON.stringify(game().toSave()));
    game().donateToArmory('sword', 1);
    expect(hand().id).toBe('m2');
    begin();
    game().loadFromSave(saved);
    expect(hand().id).toBe('m2');
  });

  it('is not changed by what is not in the satchel', () => {
    game().addItems({ sword: 1, helmet: 1 });
    game().grantArmory('sword', 1);
    const before = game().pieces;
    for (const id of ['m3', 'm9']) game().takeInHand(id);
    expect(game().pieces).toBe(before);
  });
});

describe('a jewel', () => {
  it('is cut out of two that are alike', () => {
    useGameStore.setState({ inventory: { ruby_flawed: 3, ruby_perfect: 2 } });
    expect(game().recut({ stone: 'ruby', cut: 'flawed' })).toBe(true);
    expect([has('ruby_flawed'), has('ruby_clear'), said]).toEqual([1, 1, ['You cut a Clear Ruby.']]);
    expect([game().recut({ stone: 'ruby', cut: 'flawed' }), game().recut({ stone: 'ruby', cut: 'perfect' })]).toEqual([false, false]);
    expect([has('ruby_flawed'), has('ruby_clear'), has('ruby_perfect')]).toEqual([1, 1, 2]);
  });
});

describe('a royal drawing', () => {
  it('is won of whoever has one that the player lacks, and is said', () => {
    begin({ notify: (text: string) => { said.push(text); } });
    for (let i = 0; i < 6; i++) game().winDrawing('cedric');
    expect([has('royal_halberd'), has('royal_sword'), has('royal_spear'), has('royal_crossbow'), has('royal_longbow')]).toEqual([1, 1, 1, 1, 1]);
    expect(said).toHaveLength(5); // (the sixth time there was none left to win)
    expect(said[0]).toBe('You found a Royal Halberd Drawing among the spoils. A good smith can work by it at the forge.');
  });

  it("is Cedric's to lose each time he is taken, and black iron with it: more the first time", () => {
    begin();
    game().markCedricDefeated(null);
    expect([has('royal_halberd'), has('royal_sword'), has('black_bar')]).toEqual([1, 0, 8]);
    game().freeCedric();
    game().markCedricDefeated(null);
    expect([has('royal_halberd'), has('royal_sword'), has('black_bar')]).toEqual([1, 1, 12]);
  });
});

describe('whatever one does at the forge', () => {
  it('nothing comes of nothing, and the counts say the same as the pieces', () => {
    const rnd = mulberry32(12), all = WEAPON_SLOTS.flatMap((kind) => [...everyDesign(kind)].filter((_, i) => i % 97 === 0));
    vi.spyOn(Math, 'random').mockImplementation(rnd);
    useGameStore.setState({ attrSpent: { craft: 10 }, xp: { ...game().xp, smithing: 5000 } });
    /** all that is in the satchel, and that would be if every weapon there were melted down */
    const together = () => game().pieces.reduce<Stock>((sum, piece) => (isWeapon(piece.kind) ? plus(sum, workOn(piece as Piece & Design, null).leaves) : sum), game().inventory);
    const metals = ['iron_bar', 'steel_bar', 'silver_bar', 'black_bar', 'star_bar', 'gold', 'ruby_clear', 'diamond_perfect', 'leather'] as const;
    let made = 0;
    for (let n = 0; n < 1500; n++) {
      const before = together(), to = pickWith(rnd, all), mine = game().pieces.filter(({ kind }) => kind === to.kind), from = mine.length && rnd() < 0.6 ? pickWith(rnd, mine) as Piece & Design : null;
      if (from && rnd() < 0.2) expect(game().meltDown(from.id)).toBe(true);
      else {
        const can = whyNot(from, to, game()) === null;
        expect(!!game().forge(to, from?.id)).toBe(can);
        made += Number(can);
        if (can) expect(game().pieces.some((piece) => nameOf(piece as Piece & Design) === nameOf(to))).toBe(true);
      }
      const after = together();
      for (const item of metals) if ((after[item] ?? 0) > (before[item] ?? 0)) expect.fail(`${item}: ${before[item]} and then ${after[item]}, in step ${n}`);
      for (const [item] of COUNTED) expect([item, game().pieces.filter((piece) => itemOf(piece) === item).length]).toEqual([item, has(item)]);
    }
    expect(made).toBeGreaterThan(100);
  });
});
