import { describe, expect, it } from 'vitest';
import figures from '@/lib/rig/figures.generated.json';
import type { Villager } from '../types';
import { NPC_BY_ID } from './cast/roster';
import { SETTLEMENT_FOUNDING } from './settlements';
import { folkLook, NAMES_OF_WOMEN, VILLAGER_LOOKS, villagerConfig } from './villagerLooks';
import { LATER_NAMES, VILLAGER_NAMES } from './villagers';

const somebody = (more: Partial<Villager> = {}): Villager => ({ id: 'v3', name: 'Osric', job: 'idle', ...more });
const pairOf = ({ headDonor, bodyDonor }: { headDonor: string; bodyDonor: string }) => `${headDonor}|${bodyDonor}`;
/** six who came one after the other, the first of them with this number */
const six = (first: number) => VILLAGER_NAMES.map((name, i) => folkLook({ id: `v${first + i}`, name }));

describe('the folk', () => {
  it('wear plain shirts and gowns, and straw, wool or linen on their heads', () => {
    for (const look of [1, 7, 20, 101].flatMap(six)) {
      expect([look.shirtColor, look.headgearColor].every((colour) => colour !== undefined)).toBe(true);
      expect(look.armColor).toBe(look.shirtColor);
      expect([look.headDonor, look.bodyDonor].filter((donor) => !(donor in figures))).toEqual([]);
    }
  });

  it('are told apart, the six who come to a homestead one after the other', () => {
    for (let first = 1; first <= 200; first++) {
      const looks = six(first), on = (look: (typeof looks)[number]) => `${look.headDonor}|${look.headgearColor}`;
      expect(new Set(looks.map(on)).size, `from v${first} on`).toBeGreaterThanOrEqual(5);
      expect(new Set(looks.map((look) => `${on(look)}|${look.shirtColor}`)).size, `from v${first} on`).toBe(6);
    }
  });

  it('look like a woman where their name is one', () => {
    const settlers = Object.values(SETTLEMENT_FOUNDING).flatMap(({ residents }) => residents);
    const all = [...[...VILLAGER_NAMES, ...LATER_NAMES].map((name, i) => ({ id: `v${i + 1}`, name })), ...settlers, { id: 'farmer_alric', name: 'Alric' }, { id: 'miller_beda', name: 'Beda' }];
    expect(all.filter((who) => /queenleonora|princessstorm/.test(folkLook(who).headDonor)).map(({ name }) => name).sort()).toEqual([...NAMES_OF_WOMEN].sort());
  });

  it('wear none of the pairs that the player can dress them in, so that whichever he picks is seen', () => {
    const pairs = VILLAGER_LOOKS.map(pairOf);
    expect(Array.from({ length: 50 }, (_, i) => six(i)).flat().filter((look) => pairs.includes(pairOf(look)))).toEqual([]);
  });

  it('have Alric and Beda among them, who do not change when they join the homestead', () => {
    for (const { id, name, config } of [NPC_BY_ID.farmer_alric, NPC_BY_ID.miller_beda]) {
      expect(villagerConfig(somebody({ id, name }))).toEqual(config);
      expect(config.shirtColor).toBeDefined();
    }
  });
});

describe('a villager whom the player has dressed', () => {
  it('keeps the face, the print and the colours he had before the folk had clothes of their own', () => {
    const look = { headDonor: 'minifigrichardstrong00', bodyDonor: 'minifigrichardstrong00' };
    expect(villagerConfig(somebody({ look }))).toEqual({ name: 'Osric', ...look, armColor: 37, handColor: 18, legColor: 56, hipColor: 18 });
  });

  it('keeps all that came with him from the road', () => {
    const look = { headDonor: 'minifigjohnmayne00', bodyDonor: 'minifiggilbertbad00', armColor: 73, handColor: 18, hipColor: 72, legColor: 40 };
    expect(villagerConfig(somebody({ look }))).toEqual({ name: 'Osric', ...look });
  });

  it('is one of the folk still if it was only his arms or his legs', () => {
    const own = folkLook(somebody());
    expect(villagerConfig(somebody({ look: { armColor: 20 } }))).toEqual({ name: 'Osric', ...own, armColor: 20 });
  });
});
