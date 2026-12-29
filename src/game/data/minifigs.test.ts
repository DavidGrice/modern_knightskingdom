import { describe, expect, it } from 'vitest';
import type { FigureLook } from '../types';
import { CAPTAINS } from './captains';
import { NPC_BY_ID } from './cast/roster';
import { TAM_CONFIG } from './companion';
import { DYE_ROWS } from './dyes';
import { KIND_FIGURE } from './enemies';
import { PALETTE_SWATCHES } from './minifigs';
import { villagerConfig } from './villagerLooks';

const looks = (): FigureLook[] => [
  ...Object.values(NPC_BY_ID).map(({ config }) => config), ...Object.values(KIND_FIGURE), TAM_CONFIG,
  ...Object.values(CAPTAINS).flatMap((all) => all.map(({ look }) => look)),
];
const coloursOf = ({ armColor, handColor, legColor, hipColor, shirtColor, headgearColor }: FigureLook) => (
  [armColor, handColor, legColor, hipColor, shirtColor, headgearColor].filter((n) => n !== undefined)
);

describe('how people look', () => {
  it("is as the original has it, for those who are the original's own", () => {
    const { king, queen, richard, john, storm } = NPC_BY_ID;
    const own = [king.config, queen.config, richard.config, john.config, storm.config, ...(['skeleton', 'bandit', 'gilbert', 'cedric', 'storm', 'mountedRaider'] as const).map((kind) => KIND_FIGURE[kind])];
    for (const look of own) {
      expect([look.headDonor, ...coloursOf(look)], look.name).toEqual([look.bodyDonor]);
    }
  });

  it('has no colour in it that the original\'s palette has none for: bright pink is what it says there', () => {
    const none = (n: number) => (n >= 84 && n <= 95) || (n >= 128 && n <= 143) || (n >= 152 && n <= 155) || (n >= 176 && n <= 191) || n >= 240;
    const folk = Array.from({ length: 840 }, (_, n) => villagerConfig({ id: `v${n}`, name: n % 2 ? 'Osric' : 'Hilda', job: 'idle' }));
    for (const look of [...looks(), ...folk]) expect(coloursOf(look).filter(none), look.name).toEqual([]);
    expect([...PALETTE_SWATCHES, ...DYE_ROWS.flatMap(({ swatches }) => swatches)].filter(none)).toEqual([]);
  });

  it('may be picked from colours that are each there once', () => {
    const all = [...PALETTE_SWATCHES, ...DYE_ROWS.flatMap(({ swatches }) => swatches)];
    expect(new Set(all).size).toBe(all.length);
  });
});
