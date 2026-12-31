// What a suit of each metal does for whoever has it on: none is the best against everything, and each is the one to have for something.
import { describe, expect, it } from 'vitest';
import { ARMOUR, plansOf, standard } from './designs';
import { guardOf, softens, through, type Worn } from './guard';
import { GUARDS, METALS, OF_METAL, type Metal } from './materials';

const suit = (metal: Metal): Worn[] => ARMOUR.map((kind) => ({ ...standard(kind, 'base'), metal }) as Worn);
const guards = Object.fromEntries(METALS.map((metal) => [metal, guardOf(suit(metal))]));

describe('the metals of a suit', () => {
  it('each but plain iron help against something, and none against everything the most', () => {
    const best = (what: (typeof GUARDS)[number]) => METALS.reduce((a, b) => (guards[b][what] > guards[a][what] ? b : a));
    expect(Object.fromEntries(GUARDS.map((what) => [what, best(what)]))).toEqual({ blows: 'steel', shots: 'black', spells: 'gold', dead: 'silver', effort: 'blued' });
    expect(Object.values(guards.iron)).toEqual([0, 0, 0, 0, 0]);
    // (star iron is the best in nothing, and the only one that is of some use in all of it)
    expect(METALS.filter((metal) => GUARDS.every((what) => guards[metal][what] > 0))).toEqual(['star']);
  });

  it('do as much as is said of the metal when all three parts are of it, and half of that by the chestplate alone', () => {
    for (const metal of METALS) for (const what of GUARDS) {
      const all = OF_METAL[metal].worn.guard[what] ?? 0;
      expect(guards[metal][what]).toBeCloseTo(all, 9);
      expect(guardOf([null, null, suit(metal)[2]])[what]).toBeCloseTo(all / 2, 9);
    }
  });

  it('add up, part by part', () => {
    const [shield, helmet] = suit('gold'), plate = suit('silver')[2];
    expect(guardOf([shield, helmet, plate])).toEqual({ blows: 0, shots: 0, spells: 0.14, dead: 0.12, effort: 0 });
  });

  it('count for whatever strikes, by how it does, and once more if it is one of the dead', () => {
    const guard = { blows: 0.1, shots: 0.2, spells: 0.3, dead: 0.5, effort: 0.9 };
    expect([through(guard, { by: 'blows' }), through(guard, { by: 'shots' }), through(guard, { by: 'spells' }), through(guard, { by: null })]).toEqual([0.9, 0.8, 0.7, 1]);
    expect(through(guard, { by: 'blows', dead: true })).toBeCloseTo(0.45, 9);
  });

  it('are a small thing beside the armor itself, which takes off as much as ever, whatever it is of', () => {
    expect(plansOf('chestplate').map((plan) => softens({ kind: 'chestplate', plan }))).toEqual([0.2, 0.28, 0.36]);
    expect([softens({ kind: 'helmet', plan: 'base' }), softens({ kind: 'shield', plan: 'base' })]).toEqual([0.1, 0]);
    for (const metal of METALS) for (const what of GUARDS) expect(guards[metal][what]).toBeLessThan(0.3);
  });
});
