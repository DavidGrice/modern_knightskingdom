import { describe, expect, it } from 'vitest';
import { MELEE_TIER_ORDER } from '../data/melee';
import { mouldOf, seatsIn, standard, type Design } from './designs';
import { ELEMENTS, type Element } from './elements';
import { glowOf, type Jewel } from './jewels';
import { numbersOf } from './numbers';

const jewel = (stone: Jewel['stone'], cut: Jewel['cut'] = 'clear'): Jewel => ({ stone, cut });
const made = (of: Partial<Design>): Design => ({ ...standard('sword', 'base'), ...of });

describe('the numbers of a weapon', () => {
  it('of iron are what the forge has always made, rung by rung, sharp and blunt: what raids are balanced against', () => {
    // (written out, so that a change to data/melee.ts is seen here)
    const plain = { wear: 1, undead: 1, burn: 0, slow: 0, heal: 0, pierce: 0, leap: 0, venom: 0, grim: 0 };
    const sword = { reach: 2.5, cone: 0.3, cd: 0.55, stamina: 8, sweep: false, charge: 1 };
    const halberd = { reach: 3.3, cone: 0, cd: 0.95, stamina: 14, sweep: true, charge: 1 };
    const rungs = [
      ['sword', 'base', 3, 1.5, sword], ['sword', 'forged', 3.5, 1.75, sword], ['sword', 'crested', 4, 2, sword], ['sword', 'legendary', 4.5, 2.25, sword],
      ['halberd', 'base', 4.5, 2.2, halberd], ['halberd', 'forged', 5.2, 2.5, halberd],
      ['halberd', 'crested', 5.9, 2.9, halberd], ['halberd', 'legendary', 6.75, 3.3, halberd],
      ['spear', 'base', 3.5, 1.8, { reach: 3.9, cone: 0.6, cd: 0.7, stamina: 10, sweep: false, charge: 2.2 }],
    ] as const;
    for (const [kind, plan, dmg, blunt, rest] of rungs) {
      const iron = made({ kind, plan, metal: 'iron' });
      expect([kind, plan, numbersOf(iron)]).toEqual([kind, plan, { ...plain, ...rest, dmg, snap: dmg }]);
      expect([numbersOf(iron, { condition: 0 }).dmg, numbersOf(iron, { condition: 1 }).dmg]).toEqual([blunt, dmg]);
      expect(numbersOf(iron, { rune: true }).dmg).toBeCloseTo(dmg * 1.1, 2);
    }
    expect(numbersOf(standard('crossbow', 'base'))).toMatchObject({ ...plain, dmg: 7, snap: 7, cd: 1.1, stamina: 0 });
    expect(numbersOf(standard('longbow', 'base'))).toMatchObject({ ...plain, dmg: 16, snap: 6, cd: 1.3, stamina: 0 });
  });

  it('a spear, a crossbow and a longbow are the better for a better drawing as a sword is', () => {
    for (const kind of ['spear', 'crossbow', 'longbow'] as const) {
      const [plain, ...finer] = MELEE_TIER_ORDER.map((plan) => numbersOf(made({ kind, plan })).dmg);
      expect(finer.map((dmg) => Math.round(6 * dmg / plain))).toEqual([7, 8, 9]);
    }
  });

  it('metal and grip lean together, and nothing but what they lean on changes', () => {
    const plain = numbersOf(made({})), quick = numbersOf(made({ metal: 'blued', grip: 'ash' }));
    expect(quick.cd).toBeCloseTo(0.55 * 0.86 * 0.97, 3);
    expect(quick.dmg).toBeCloseTo(3 * 0.94, 3);
    expect({ ...quick, cd: 0, dmg: 0, snap: 0, wear: 0 }).toEqual({ ...plain, cd: 0, dmg: 0, snap: 0, wear: 0 });
  });

  it('of the same jewel the second does half, the third a quarter, and the finest counts whole', () => {
    expect(glowOf([jewel('ruby')]).burn).toBeCloseTo(0.06, 6);
    expect(glowOf([jewel('ruby', 'flawed'), jewel('ruby', 'perfect'), jewel('ruby')]).burn).toBeCloseTo(0.08 + 0.03 + 0.01, 6);
    expect(glowOf([jewel('sapphire'), jewel('emerald')])).toEqual({ burn: 0, slow: 0.12, heal: 0.03, pierce: 0 });
  });

  it('jewels burn brighter in gold, and a diamond goes through what black iron leaves of a shield', () => {
    expect(numbersOf(made({ metal: 'gold', jewels: [jewel('ruby')] })).burn).toBeCloseTo(0.06 * 1.4, 6);
    expect(numbersOf(made({ metal: 'black', jewels: [jewel('diamond', 'perfect')] })).pierce).toBeCloseTo(1 - 0.6 * 0.8, 6);
  });

  it('an element does what it says, and nothing else', () => {
    const plain = numbersOf(made({})), differs = (kind: Design['kind'], element: Element) => {
      const was = numbersOf(standard(kind, 'base')), is = numbersOf({ ...standard(kind, 'base'), element });
      return Object.fromEntries(Object.entries(is).filter(([what, much]) => much !== was[what as keyof typeof was]).map(([what, much]) => [what, +Number(much).toFixed(3)]));
    };
    const does = {
      flame: { burn: 0.12 }, frost: { slow: 0.18 }, lightning: { leap: 0.35 }, venom: { venom: 0.35 }, light: { undead: 1.25 }, dark: { grim: 0.35, wear: 1.4 },
    };
    expect(ELEMENTS.map((element) => [element, differs('sword', element)])).toEqual(Object.entries({ ...does, dark: { ...does.dark, stamina: +(plain.stamina * 1.12).toFixed(3) } }));
    for (const kind of ['halberd', 'spear'] as const) for (const element of ELEMENTS) expect([kind, differs(kind, element)]).toMatchObject([kind, does[element]]);
    // (a shot takes no stamina and a bow does not go blunt: what the dark costs there is time)
    for (const [kind, cd] of [['crossbow', 1.144], ['longbow', 1.352]] as const) {
      expect(ELEMENTS.map((element) => [element, differs(kind, element)])).toEqual(Object.entries({ ...does, dark: { grim: 0.35, cd } }));
    }
  });

  it('an element adds to what the jewels do: fires feed one another, and of the cold no more than all there is', () => {
    expect(numbersOf(made({ element: 'flame', jewels: [jewel('ruby')] })).burn).toBeCloseTo(0.12 + 0.06, 6);
    expect(numbersOf(made({ element: 'frost', jewels: [jewel('sapphire')] })).slow).toBeCloseTo(1 - (1 - 0.18) * (1 - 0.12), 6);
    expect(numbersOf(made({ element: 'light', metal: 'silver' })).undead).toBeCloseTo(1.25 * numbersOf(made({ metal: 'silver' })).undead, 6);
    // (what gold does for a jewel it does not do for what is in the blade itself)
    expect(numbersOf(made({ element: 'flame', metal: 'gold' })).burn).toBeCloseTo(0.12, 6);
  });

  it('a jewel there is no seat for does nothing', () => {
    expect(MELEE_TIER_ORDER.map((plan) => seatsIn({ plan, metal: 'silver' }))).toEqual([1, 1, 2, 3]);
    expect(MELEE_TIER_ORDER.map((plan) => seatsIn({ plan, metal: 'star' }))).toEqual([0, 0, 1, 2]);
    expect(numbersOf(made({ metal: 'star', jewels: [jewel('ruby')] })).burn).toBe(0);
  });

  it("a sword by a master's drawing is a great sword; all else has the shape it always has", () => {
    expect(MELEE_TIER_ORDER.map((plan) => mouldOf({ kind: 'sword', plan }))).toEqual(['sword', 'sword', 'greatsword', 'greatsword']);
    expect(mouldOf({ kind: 'longbow', plan: 'legendary' })).toBe('bow');
  });
});
