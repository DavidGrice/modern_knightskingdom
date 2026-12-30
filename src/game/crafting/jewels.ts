// The four jewels, how finely each is cut, and what one does in a weapon. Each changes how one fights, and none only a number.

export const STONES = ['ruby', 'sapphire', 'emerald', 'diamond'] as const;
export type Stone = (typeof STONES)[number];

/** how it is cut, the worst first */
export const CUTS = ['flawed', 'clear', 'perfect'] as const;
export type Cut = (typeof CUTS)[number];

export interface Jewel { stone: Stone; cut: Cut }

/** what a loose one is counted as */
export type JewelItem = `${Stone}_${Cut}`;
export const jewelItem = ({ stone, cut }: Jewel): JewelItem => `${stone}_${cut}`;
/** every jewel there is */
export const JEWELS: readonly Jewel[] = STONES.flatMap((stone) => CUTS.map((cut) => ({ stone, cut })));

/** what jewels do, all of them in a weapon together */
export interface Glow {
  /** a blow sets them alight: this much of it over again, over BURNS_FOR seconds */
  burn: number;
  /** a blow slows them by this much, their feet and their own next blow, for SLOWS_FOR seconds */
  slow: number;
  /** the health one gets back for a blow that lands */
  heal: number;
  /** how much of what a shield would keep off goes through it all the same */
  pierce: number;
}

export const BURNS_FOR = 3, SLOWS_FOR = 2;

export const OF_STONE: Readonly<Record<Stone, {
  name: string;
  /** what a weapon is called that has more of it than of any other */
  epithet: string;
  /** what it does, in a sentence */
  says: string;
  does: keyof Glow;
  /** how much of that, by how it is cut */
  by: Readonly<Record<Cut, number>>;
}>> = {
  ruby: { name: 'Ruby', epithet: 'of Embers', says: 'It sets whoever it strikes alight.', does: 'burn', by: { flawed: 0.04, clear: 0.06, perfect: 0.08 } },
  sapphire: { name: 'Sapphire', epithet: 'of Frost', says: 'It slows whoever it strikes.', does: 'slow', by: { flawed: 0.08, clear: 0.12, perfect: 0.16 } },
  emerald: { name: 'Emerald', epithet: 'of Spring', says: 'Every blow that lands gives you a little health back.', does: 'heal', by: { flawed: 0.02, clear: 0.03, perfect: 0.04 } },
  diamond: { name: 'Diamond', epithet: 'of Dawn', says: 'Part of each blow goes straight through a shield.', does: 'pierce', by: { flawed: 0.1, clear: 0.15, perfect: 0.2 } },
};

export const OF_CUT: Readonly<Record<Cut, string>> = { flawed: 'Flawed', clear: 'Clear', perfect: 'Perfect' };

/** "Flawed Ruby" */
export const jewelName = ({ stone, cut }: Jewel): string => `${OF_CUT[cut]} ${OF_STONE[stone].name}`;

/** of the same jewel the second does half of what it would alone, and the third a quarter: two kinds are worth more */
const AGAIN = [1, 0.5, 0.25];

/** two that each let a share through, one behind the other */
export const bothOf = (one: number, other: number): number => 1 - (1 - one) * (1 - other);

/** What `jewels` do together, in a metal in which they burn `bright` times as strong. */
export function glowOf(jewels: readonly Jewel[], bright = 1): Glow {
  const glow: Glow = { burn: 0, slow: 0, heal: 0, pierce: 0 };
  for (const stone of STONES) {
    const { does, by } = OF_STONE[stone];
    // (the finest of them counts whole)
    jewels.filter((jewel) => jewel.stone === stone).map(({ cut }) => by[cut] * bright).sort((a, b) => b - a)
      .forEach((much, i) => { glow[does] += much * (AGAIN[i] ?? 0); });
  }
  return glow;
}
