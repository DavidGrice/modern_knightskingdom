import { describe, expect, it } from 'vitest';
import { MELEE_TIER_ORDER, meleeStatsFor, meleeTierItem } from '../data/melee';
import { RANGED } from '../data/ranged';
import { mouldOf, seatsIn, standard, type Design } from './designs';
import { glowOf, type Jewel } from './jewels';
import { numbersOf } from './numbers';

const jewel = (stone: Jewel['stone'], cut: Jewel['cut'] = 'clear'): Jewel => ({ stone, cut });
const made = (of: Partial<Design>): Design => ({ ...standard('sword', 'base'), ...of });

describe('the numbers of a weapon', () => {
  it('of iron are what the forge has always made, rung by rung, sharp and blunt: what raids are balanced against', () => {
    for (const kind of ['sword', 'halberd'] as const) {
      for (const plan of MELEE_TIER_ORDER) {
        const { dmg, wornDmg, ...rest } = meleeStatsFor(kind, { [meleeTierItem(kind, plan)!]: 1 }), iron = made({ kind, plan, metal: 'iron' });
        expect(numbersOf(iron)).toMatchObject({ dmg, ...rest, wear: 1, undead: 1, burn: 0, slow: 0, heal: 0, pierce: 0 });
        expect(numbersOf(iron, { condition: 0 }).dmg).toBe(wornDmg);
        expect(numbersOf(iron, { condition: 1 }).dmg).toBe(dmg);
        expect(numbersOf(iron, { rune: true }).dmg).toBeCloseTo(meleeStatsFor(kind, { [meleeTierItem(kind, plan)!]: 1, [`${kind}_rune`]: 1 }).dmg, 1);
      }
    }
    expect(numbersOf(standard('crossbow', 'base'))).toMatchObject({ dmg: RANGED.crossbow.dmg, cd: RANGED.crossbow.cd });
    expect(numbersOf(standard('longbow', 'base'))).toMatchObject({ dmg: 16, snap: 6, cd: 1.3, stamina: 0 });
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
