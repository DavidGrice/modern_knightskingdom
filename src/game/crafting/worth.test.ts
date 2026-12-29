import { describe, expect, it } from 'vitest';
import { WEAPON_SLOTS, isMeleeSlot } from '../data/weapons';
import { everyDesign, standard, type Design } from './designs';
import { STONES } from './jewels';
import { GRIPS, METALS } from './materials';
import { FIGHTS, worthOf, type Fight } from './worth';

type Weighed = Design & { worth: Record<Fight | 'allround', number> };

/** every weapon of a kind that can be made, and how many times what the plain one is worth it is, in each fight and in all
 *  of them taken together, with the rune that makes the most of it */
function weighed(kind: Design['kind']): Weighed[] {
  const plain = worthOf(standard(kind, 'base'));
  return [...everyDesign(kind)].map((design) => {
    const worth = worthOf(design, true), times = {} as Weighed['worth'];
    for (const fight of FIGHTS) times[fight] = worth[fight] / plain[fight];
    times.allround = FIGHTS.reduce((sum, fight) => sum + times[fight], 0) / FIGHTS.length;
    return { ...design, worth: times };
  });
}

describe.each(WEAPON_SLOTS)('of all the ways to make a %s', (kind) => {
  const all = weighed(kind);
  const best = (of: Fight | 'allround', among = all) => among.reduce((a, b) => (b.worth[of] > a.worth[of] ? b : a));

  it('there are as many as one can count: each drawing in each metal and grip, with each setting of its jewels', () => {
    // seats 1, 1, 2, 3 (star iron: 0, 0, 1, 2) for 12 jewels: 13, 91 and 455 settings, and 1 without a seat
    expect(all).toHaveLength(4 * (6 * (13 + 13 + 91 + 455) + (1 + 1 + 13 + 91)));
  });

  it('none is the best in every fight, whatever goes into it', () => {
    const most = FIGHTS.map((fight) => best(fight).worth[fight]);
    expect(all.filter(({ worth }) => FIGHTS.every((fight, i) => worth[fight] >= most[i]))).toEqual([]);
    // and it takes at least four different metals to win them all
    expect(new Set(FIGHTS.map((fight) => best(fight).metal)).size).toBeGreaterThanOrEqual(isMeleeSlot(kind) ? 5 : 4);
  });

  it('the best is worth about twice the plain one, and no more than two and a half times in what it is made for', () => {
    expect(best('allround').worth.allround).toBeGreaterThan(1.8);
    expect(best('allround').worth.allround).toBeLessThan(2);
    for (const fight of FIGHTS) expect(best(fight).worth[fight], fight).toBeLessThan(2.55);
  });

  it('every metal is the one to have for something, but iron, which is cheap', () => {
    const chosen = new Set<string>([...FIGHTS, 'allround' as const].map((fight) => best(fight).metal));
    // (a bow does not go blunt, so that steel has nothing over the others there)
    expect(METALS.filter((metal) => !chosen.has(metal))).toEqual(isMeleeSlot(kind) ? ['iron'] : ['iron', 'steel']);
  });

  it('every grip and every jewel, too', () => {
    const chosen = FIGHTS.map((fight) => best(fight));
    // (a shot takes no stamina, so that leather does nothing for a bow)
    for (const grip of GRIPS) if (grip !== 'plain' && (grip !== 'leather' || isMeleeSlot(kind))) expect(chosen.map((d) => d.grip)).toContain(grip);
    const stones = chosen.flatMap(({ jewels }) => jewels.map(({ stone }) => stone));
    for (const stone of STONES) expect(stones).toContain(stone);
  });

  it('a better drawing is always better, and so is a finer cut', () => {
    for (const metal of METALS) {
      const by = (['base', 'forged', 'crested', 'legendary'] as const).map((plan) => worthOf({ ...standard(kind, plan), metal }).duel);
      expect(by).toEqual([...by].sort((a, b) => a - b));
      expect(new Set(by).size).toBe(4);
    }
    for (const stone of STONES) {
      const cuts = (['flawed', 'clear', 'perfect'] as const).map((cut) => {
        const { duel, shield, unhurt } = worthOf({ ...standard(kind, 'base'), jewels: [{ stone, cut }] });
        return duel + shield + unhurt;
      });
      expect(cuts).toEqual([...cuts].sort((a, b) => a - b));
      expect(new Set(cuts).size).toBe(3);
    }
  });
});
