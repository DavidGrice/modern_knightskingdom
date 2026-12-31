import { describe as about, expect, it } from 'vitest';
import { WEAPON_SLOTS } from '../data/weapons';
import { ARMOUR, everyDesign, plansOf, standard, type Design, type Making } from './designs';
import { ELEMENTS } from './elements';
import { METALS } from './materials';
import { aNameOf, changes, describe, edgeOf, madeOf, metalWords, nameOf, theNameOf } from './words';

const CROWNED: Design = {
  kind: 'sword', plan: 'legendary', metal: 'gold', grip: 'leather',
  jewels: [{ stone: 'ruby', cut: 'clear' }, { stone: 'ruby', cut: 'clear' }, { stone: 'diamond', cut: 'perfect' }],
};

about('a weapon in words', () => {
  it('has the name it has always had, unless something about it was chosen', () => {
    expect(nameOf(standard('sword', 'base'))).toBe('Knight Sword');
    expect(nameOf(standard('halberd', 'crested'))).toBe('Crested Halberd');
    expect(nameOf({ ...standard('halberd', 'crested'), metal: 'steel' })).toBe('Crested Steel Halberd');
    expect(nameOf({ ...standard('sword', 'base'), metal: 'star' })).toBe('Star Iron Sword');
    expect(nameOf(CROWNED)).toBe('Legendary Gold Sword of Embers');
    // (a satchel counts every spear as a spear, and yet one tells the King's from a plain one)
    expect((['base', 'forged', 'legendary'] as const).map((plan) => nameOf(standard('spear', plan)))).toEqual(['Spear', 'Forged Spear', 'Legendary Spear']);
  });

  it('has the name that somebody gave it, and what it is is said beside that', () => {
    const it = { ...standard('sword', 'forged'), element: 'frost', name: 'Icetooth' } as const;
    expect([nameOf(it), aNameOf(it), theNameOf(it), describe(it).name]).toEqual(['Icetooth', 'Icetooth', 'Icetooth', 'Icetooth']);
    expect(madeOf(it)).toBe("A Forged Frost Sword. Blued steel, with frost in its blade, made by a smith's drawing.");
    expect([aNameOf(standard('helmet', 'base')), theNameOf(standard('helmet', 'base'))]).toEqual(['an Iron Helm', 'the Iron Helm']);
  });

  it('has its element in its name, right before what it is, and in what it is made of', () => {
    const called = ELEMENTS.map((element) => nameOf({ ...standard('sword', 'base'), element }));
    expect(called).toEqual(['Flame Sword', 'Frost Sword', 'Lightning Sword', 'Venom Sword', 'Radiant Sword', 'Dark Sword']);
    expect(nameOf({ ...standard('halberd', 'crested'), element: 'dark' })).toBe('Crested Dark Halberd');
    expect(nameOf({ ...CROWNED, element: 'light' })).toBe('Legendary Gold Radiant Sword of Embers');
    // (what the element says already is not said again)
    const cold = { ...standard('sword', 'base'), element: 'frost', jewels: [{ stone: 'sapphire', cut: 'clear' }] } as const;
    expect([nameOf(cold), nameOf({ ...cold, element: 'flame' })]).toEqual(['Iron Frost Sword', 'Iron Flame Sword of Frost']);
    expect(madeOf({ ...standard('spear', 'forged'), element: 'light' })).toBe("Blued steel, with light in its blade, made by a smith's drawing.");
    // (what shoots has it in the heads of what it shoots)
    expect((['crossbow', 'longbow'] as const).map((kind) => { const it = { ...standard(kind, 'base'), element: 'flame' } as const; return [nameOf(it), madeOf(it)]; })).toEqual([
      ['Flame Crossbow', 'Iron for its bow and the heads of its bolts, with flame in the heads of its bolts.'],
      ['Flame Longbow', 'Iron for its tips and the heads of its arrows, with flame in the heads of its arrows.'],
    ]);
  });

  it('says what its element does, and nothing about the others', () => {
    const does = Object.fromEntries(ELEMENTS.map((element) => {
      const plain = describe(standard('spear', 'base')).does;
      return [element, describe({ ...standard('spear', 'base'), element }).does.filter((line) => !plain.includes(line))];
    }));
    expect(does).toMatchInlineSnapshot(`
      {
        "dark": [
          "Each thrust takes 11.2 stamina.",
          "It stays sharp for about 35 thrusts.",
          "It does 35% more harm to whoever has less than 40% of their health left.",
        ],
        "flame": [
          "It sets them alight: 12% of each thrust over again, in 3 seconds.",
        ],
        "frost": [
          "It slows them by 18% for 2 seconds, their feet and their next blow.",
        ],
        "light": [
          "It does 25% more harm to the dead.",
        ],
        "lightning": [
          "Its lightning leaps on to the next foe within 4 meters, with 35% of the thrust.",
        ],
        "venom": [
          "Its venom does 35% of each thrust over again, in 6 seconds. Another thrust only has it begin anew, and the dead do not mind it.",
        ],
      }
    `);
  });

  it('says what it is made of', () => {
    expect(madeOf(standard('spear', 'base'))).toBe('Iron.');
    expect(madeOf(CROWNED)).toBe('Gold, with a leather grip, set with two clear rubies and a perfect diamond, made by a royal drawing.');
    expect(madeOf({ ...standard('longbow', 'base'), metal: 'blued', grip: 'ash' }))
      .toBe('Blued steel for its tips and the heads of its arrows, with an ash stave.');
  });

  it('says every number it gives', () => {
    expect(describe(CROWNED).does).toMatchInlineSnapshot(`
      [
        "A blow does 5 harm.",
        "You are ready for the next after 0.59 seconds.",
        "Each blow takes 8.1 stamina.",
        "It stays sharp for about 35 blows.",
        "A shield keeps off 28% less of it.",
        "It sets them alight: 13% of each blow over again, in 3 seconds.",
      ]
    `);
    expect(describe(standard('longbow', 'base')).does).toMatchInlineSnapshot(`
      [
        "An arrow does 6 harm when you let go at once, and 16 at full draw.",
        "You are ready for the next after 1.3 seconds.",
        "There is room in it for 1 jewel.",
      ]
    `);
    expect(describe(standard('sword', 'base'), { condition: 0 }).does).toMatchInlineSnapshot(`
      [
        "A blow does 1.5 harm.",
        "You are ready for the next after 0.55 seconds.",
        "Each blow takes 8 stamina.",
        "It is blunt, and does half of what it could.",
        "There is room in it for 1 jewel.",
      ]
    `);
  });

  it('says how much longer a worn one is sharp for, and nothing of the kind of one that never goes blunt', () => {
    const line = (design: Design, condition: number) => describe(design, { condition }).does.find((one) => one.includes('sharp'));
    expect([100, 80, 40, 12, 3, 1].map((condition) => line(standard('sword', 'base'), condition))).toEqual([
      'It stays sharp for about 50 blows.', 'It stays sharp for about 40 more blows.', 'It stays sharp for about 20 more blows.',
      'It stays sharp for about 6 more blows.', 'It stays sharp for about 2 more blows.', 'It stays sharp for about 1 more blow.',
    ]);
    expect(line(standard('longbow', 'base'), 40)).toBeUndefined();
    expect([100, 39.6, 0].map((condition) => edgeOf({ ...standard('spear', 'base'), id: 'm1', at: 'satchel', condition }))).toEqual(['sharp', '40% sharp', 'blunt']);
    expect(edgeOf({ ...standard('crossbow', 'base'), id: 'm1', at: 'satchel', condition: 100 })).toBeNull();
  });

  it('says what a change would do to a worn one that comes out of the fire sharp', () => {
    expect(changes(standard('sword', 'base'), { ...standard('sword', 'base'), metal: 'steel' }, { condition: 0 }, { condition: 100 })).toEqual([
      { name: 'Harm', from: '1.5', to: '3.1', better: true }, { name: 'Stays sharp for', from: '0', to: '100 blows', better: true },
    ]);
    expect(changes(standard('longbow', 'base'), { ...standard('longbow', 'base'), metal: 'steel' }).map(({ name }) => name)).toEqual(['Harm']);
  });

  it('says what a change would do, and which way is better', () => {
    expect(changes(standard('sword', 'base'), { ...standard('sword', 'base'), metal: 'gold', grip: 'oak' })).toMatchInlineSnapshot(`
      [
        {
          "better": true,
          "from": "3",
          "name": "Harm",
          "to": "3.4",
        },
        {
          "better": false,
          "from": "0.55",
          "name": "Time between",
          "to": "0.59 s",
        },
        {
          "better": false,
          "from": "8",
          "name": "Stamina",
          "to": "8.6",
        },
        {
          "better": false,
          "from": "50",
          "name": "Stays sharp for",
          "to": "35 blows",
        },
      ]
    `);
    expect(changes(CROWNED, CROWNED)).toEqual([]);
  });

  it('has words for armor, too: its name, what it is made of, what it takes off, and what another metal would change', () => {
    const helm = standard('helmet', 'base'), plate = standard('chestplate', 'crested'), shield = standard('shield', 'base');
    expect([helm, plate, shield].map(nameOf)).toEqual(['Iron Helm', 'Castle-Crested Plate', 'Kingdom Shield']);
    expect([{ ...helm, metal: 'gold' }, { ...plate, metal: 'steel' }, { ...shield, metal: 'star' }].map((it) => nameOf(it as Making))).toEqual(['Gold Helm', 'Crested Steel Chestplate', 'Star Iron Shield']);
    expect(describe(plate)).toEqual({
      name: 'Castle-Crested Plate', made: "Gold, made by a master's drawing.", does: ['It takes 36% off every blow.', 'It takes 14% more off a spell.'],
    });
    expect(describe({ ...shield, metal: 'black' }).does).toEqual(['Held up, it takes three quarters of a blow.', 'It takes 6% more off a bolt or an arrow.']);
    expect(changes(standard('chestplate', 'base'), { ...standard('chestplate', 'forged'), metal: 'silver' })).toEqual([
      { name: 'Every blow', from: '20%', to: '28% less', better: true }, { name: 'The dead', from: '0%', to: '12% less', better: true },
    ]);
    expect(changes({ ...helm, metal: 'steel' }, helm)).toEqual([{ name: 'By hand', from: '3%', to: '0% less', better: false }]);
    for (const kind of ARMOUR) for (const plan of plansOf(kind)) for (const metal of METALS) {
      const { name, made, does } = describe({ ...standard(kind, plan), metal });
      for (const line of [made, ...does, metalWords(metal, kind)]) expect(line).toMatch(/^[A-Z][^–—]*\.$/);
      expect([name, made, ...does].join(' ')).not.toMatch(/undefined|NaN/);
    }
  });

  it('is plain: no dashes, no odd numbers, and each sentence one', () => {
    for (const kind of WEAPON_SLOTS) {
      let i = 0;
      for (const design of everyDesign(kind)) {
        if (i++ % 37) continue; // (every one of them says one of the same few things)
        const { name, made, does } = describe(design);
        for (const line of [made, ...does]) expect(line).toMatch(/^[A-Z][^–—]*\.$/);
        expect([name, made, ...does].join(' ')).not.toMatch(/undefined|NaN|Infinity|\d\.\d{3}|(?<![.\d])1 \w+s\b|–|—/);
      }
    }
  });
});
