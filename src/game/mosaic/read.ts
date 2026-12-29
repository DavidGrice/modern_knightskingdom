// What a shield says. Stones of one skill that lie side by side are its field; the strongest field of a skill wakes its
// talents. Lines and rings of one color are patterns, which give something of their own.
import type { SkillId } from '../types';
import { ALL_SKILLS, BIT, SKILL_IDS, TALENT_LEVELS, type PlateId, type SkillBits } from './plates';
import { BESIDE, PLACES, SHIELDS, type PatternId, type Place, type Shield, type ShieldId } from './shields';
import { boardOf, lyingOn, type Board, type Laid, type Levels, type Mosaic } from './mosaic';

/** a field that counts so many wakes the first, second, third and fourth talent of its skill */
export const FIELD = [3, 8, 14, 21] as const;
/** What a field gains by three edges or more against gold or silver, or the other way about: the heralds' rule that metal
 *  lies on color and color on metal. */
export const LIES_WELL = 2;
const METALS: SkillBits = BIT.building | BIT.farming;
/** what a shield adds to the fields it was made for */
export const FAVOR = 2;
/** what each emblem that touches a field adds to it */
export const EMBLEM = 4;

export interface Field {
  /** its places, the emblems' not among them */
  places: readonly Place[];
  jewels: number;
  emblems: number;
  liesWell: boolean;
  favored: boolean;
  /** what all of this comes to */
  counts: number;
  /** so many of its talents one's level allows */
  open: number;
  /** so many are awake: open, and the field strong enough */
  awake: number;
}

export interface Reading {
  fields: Readonly<Record<SkillId, Field>>;
  patterns: readonly PatternId[];
  /** places without a stone */
  free: number;
}

// (Laying a shield by itself reads some thousands of them, so what was seen is a number per place that only counts up.)
const seen = new Int32Array(PLACES);
let look = 0;

/** The strongest field of a skill. An emblem joins what touches it, across itself; but two emblems do not hand a field on to
 *  each other. */
function strongest(shield: Shield, board: Board, skill: SkillId): Omit<Field, 'open' | 'awake'> {
  const bit = BIT[skill], metal = (bit & METALS) !== 0, favored = shield.favors.includes(skill), looked = ++look;
  let best: Omit<Field, 'open' | 'awake'> = { places: [], jewels: 0, emblems: 0, liesWell: false, favored, counts: 0 };
  for (const start of shield.places) {
    const first = board[start];
    if (!first || !(first.of & bit) || first.of === ALL_SKILLS || seen[start] === looked) continue;
    const found: Place[] = [start], across: Place[] = [], emblems: PlateId[] = [];
    seen[start] = looked;
    let own = 0, jewels = 0, edges = 0;
    for (const place of found) {
      const here = board[place]!, emblem = here.of === ALL_SKILLS;
      if (emblem) {
        if (!emblems.includes(here.plate)) emblems.push(here.plate);
      } else {
        own++;
        if (here.jewel) jewels++;
      }
      for (const step of BESIDE) {
        const next = place + step, other = board[next];
        if (!other) continue;
        if (other.of === ALL_SKILLS) {
          if ((emblem && other.plate !== here.plate) || across.includes(next)) continue;
          across.push(next);
          found.push(next);
        } else if (other.of & bit) {
          if (seen[next] === looked) continue;
          seen[next] = looked;
          found.push(next);
        } else if (!emblem && (metal ? other.of & ~METALS : other.of & METALS)) edges++;
      }
    }
    const liesWell = edges >= 3;
    const counts = own + jewels + (liesWell ? LIES_WELL : 0) + emblems.length * EMBLEM + (favored ? FAVOR : 0);
    if (counts > best.counts) best = { places: found, jewels, emblems: emblems.length, liesWell, favored, counts };
  }
  return best;
}

/** the skills that every stone of a line belongs to */
const throughout = (board: Board, line: readonly Place[]): SkillBits => line.reduce((of, place) => of & (board[place]?.of ?? 0), ALL_SKILLS);

const HOLDS: Readonly<Record<PatternId, (shield: Shield, board: Board) => boolean>> = {
  band: ({ lines }, board) => lines.rows.some((row) => throughout(board, row)),
  pillar: ({ lines }, board) => lines.columns.some((column) => throughout(board, column)),
  cross: ({ lines }, board) => lines.rows.some((row) => lines.columns.some((column) => throughout(board, row) & throughout(board, column))),
  spear: ({ lines }, board) => throughout(board, lines.middle) !== 0,
  ring: ({ lines }, board) => throughout(board, lines.ring) !== 0,
  courses: ({ lines }, board) => lines.rows.filter((row) => throughout(board, row)).length >= 3,
  border: ({ lines }, board) => lines.rim.every((place) => board[place]),
  seven: ({ places }, board) => SKILL_IDS.every((skill) => (
    places.filter((place) => (board[place]?.of ?? 0) & BIT[skill] && board[place]!.of !== ALL_SKILLS).length >= 3
  )),
};

export const patternsOn = (shield: Shield, board: Board): PatternId[] => shield.patterns.filter((pattern) => HOLDS[pattern](shield, board));

/** what the strongest field of each skill counts, in the order of SKILL_IDS: the part of a reading that a search asks for */
export function countsOn(id: ShieldId, laid: Laid): number[] {
  const board = boardOf(laid);
  return SKILL_IDS.map((skill) => strongest(SHIELDS[id], board, skill).counts);
}

export function readShield(id: ShieldId, laid: Laid, levels: Levels): Reading {
  const shield = SHIELDS[id], board = boardOf(laid);
  const fields = Object.fromEntries(SKILL_IDS.map((skill): [SkillId, Field] => {
    const field = strongest(shield, board, skill);
    const open = TALENT_LEVELS.filter((level) => levels[skill] >= level).length;
    const places = field.places.filter((place) => board[place]!.of !== ALL_SKILLS);
    return [skill, { ...field, places, open, awake: Math.min(open, FIELD.filter((many) => field.counts >= many).length) }];
  })) as Record<SkillId, Field>;
  return {
    fields,
    patterns: patternsOn(shield, board),
    free: shield.places.filter((place) => !board[place]).length,
  };
}

/** what the shield one wears says */
export const readWorn = (m: Mosaic, levels: Levels): Reading => readShield(m.shield, lyingOn(m, levels), levels);

/** Every talent that is awake, by its id (data/skillTree.ts), skill by skill: those of the fields, and those of old. */
export function talentsOf(m: Mosaic, levels: Levels): string[] {
  const { fields } = readWorn(m, levels);
  return SKILL_IDS.flatMap((skill) => [1, 2, 3, 4].map((tier) => `${skill}${tier}`)
    .filter((id, i) => i < fields[skill].awake || m.old.includes(id)));
}

