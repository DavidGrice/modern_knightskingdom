// The shields one lays plates on: which places each has, which skills it favors, and which patterns count on it. A place is
// one number, `x + 16 * y`, so that the whole of a shield fits a flat list.
import type { SkillId } from '../types';

export type ShieldId = 'knight' | 'kite' | 'round' | 'builder' | 'great';
export type PatternId = 'band' | 'pillar' | 'cross' | 'spear' | 'ring' | 'courses' | 'border' | 'seven';
export type Place = number;

/** how far apart two places are, one below the other */
export const ROW = 16;
export const PLACES = ROW * ROW;
export const placeAt = (x: number, y: number): Place => x + ROW * y;
/** The steps to the places left of, above, right of and below one. (No shield is sixteen places wide, so a step over the rim
 *  never lands in the next row.) */
export const BESIDE = [-1, -ROW, 1, ROW] as const;

export interface Shield {
  id: ShieldId;
  name: string;
  short: string;
  wide: number;
  high: number;
  /** its places, row by row from the top */
  places: readonly Place[];
  /** 1 for every place that it has */
  has: Uint8Array;
  /** the skills it was made for */
  favors: readonly SkillId[];
  patterns: readonly PatternId[];
  lines: {
    /** the rows of its full width */
    rows: readonly (readonly Place[])[];
    /** the columns that run from the top to the rim and are long enough to count (three places short of its height at most) */
    columns: readonly (readonly Place[])[];
    middle: readonly Place[];
    /** the sixteen places around its heart (of a shield that has its heart in the middle of a place) */
    ring: readonly Place[];
    rim: readonly Place[];
  };
}

/** `rows`: how many places each row has, from the top; a narrower row stands in the middle */
function shield(id: ShieldId, name: string, short: string, rows: readonly number[], favors: readonly SkillId[], patterns: readonly PatternId[]): Shield {
  const wide = Math.max(...rows), high = rows.length, has = new Uint8Array(PLACES);
  const places = rows.flatMap((many, y) => Array.from({ length: many }, (_, i) => placeAt((wide - many) / 2 + i, y)));
  for (const place of places) has[place] = 1;
  const columns = Array.from({ length: wide }, (_, x) => places.filter((place) => place % ROW === x));
  const middle = columns[(wide - 1) >> 1], heart = [(wide - 1) / 2, (high - 1) / 2];
  return {
    id, name, short, wide, high, places, has, favors, patterns,
    lines: {
      rows: rows.flatMap((many, y) => (many === wide ? [places.filter((place) => place >> 4 === y)] : [])),
      columns: columns.filter((column) => column.length >= high - 3),
      middle,
      ring: places.filter((place) => Math.max(Math.abs(place % ROW - heart[0]), Math.abs((place >> 4) - heart[1])) === 2),
      rim: places.filter((place) => BESIDE.some((step) => !has[place + step])),
    },
  };
}

export const SHIELDS: Readonly<Record<ShieldId, Shield>> = {
  knight: shield('knight', "Knight's shield", "Knight's", [9, 9, 9, 9, 9, 9, 9, 7, 5, 3], ['smithing'], ['band', 'pillar', 'cross', 'border', 'seven']),
  kite: shield('kite', 'Kite shield', 'Kite', [5, 7, 7, 7, 7, 7, 7, 5, 5, 3, 3, 1], ['combat', 'woodcutting'], ['spear', 'band', 'border', 'seven']),
  round: shield('round', 'Round shield', 'Round', [5, 7, 9, 9, 9, 9, 9, 7, 5], ['farming', 'fishing'], ['ring', 'band', 'border', 'seven']),
  builder: shield('builder', "Builder's shield", "Builder's", [8, 8, 8, 8, 8, 8, 8, 8, 8], ['building', 'mining'], ['courses', 'band', 'pillar', 'border', 'seven']),
  great: shield('great', "The king's great shield", "The king's", [11, 11, 11, 11, 11, 11, 11, 11, 9, 7, 5, 3], [], ['band', 'pillar', 'cross', 'border', 'seven']),
};
export const SHIELD_IDS = Object.keys(SHIELDS) as ShieldId[];
