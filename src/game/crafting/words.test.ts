import { describe as about, expect, it } from 'vitest';
import { WEAPON_SLOTS } from '../data/weapons';
import { everyDesign, standard, type Design } from './designs';
import { changes, describe, itemOf, madeOf, nameOf } from './words';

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
  });

  it('is counted as the thing of its kind and drawing, which a spear has only one of', () => {
    expect(itemOf({ kind: 'sword', plan: 'legendary' })).toBe('sword_legendary');
    expect(itemOf({ kind: 'spear', plan: 'crested' })).toBe('spear');
    expect(itemOf({ kind: 'longbow', plan: 'base' })).toBe('longbow');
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
        "It stays sharp for about 50 blows.",
        "It is blunt, and does half of what it could.",
        "There is room in it for 1 jewel.",
      ]
    `);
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
          "from": "0.55 s",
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
          "from": "50 blows",
          "name": "Stays sharp for",
          "to": "35 blows",
        },
      ]
    `);
    expect(changes(CROWNED, CROWNED)).toEqual([]);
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
