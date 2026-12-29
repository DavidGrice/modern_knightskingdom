// The plates one lays on a shield. Each level of a skill gives one: a few stones side by side, in that skill's color. Others
// come from two crafts that stand side by side on the floor (clasps), from a quest (won), and from a finished picture (its
// emblem, whose stones belong to every skill).
import type { SkillId } from '../types';
import { SKILLS } from '../data/ranks';
import { PICTURES } from './pictures';

/** `combat.3` a level's, `clasp.mining.smithing` a clasp's, `won.hook` a quest's, `emblem.lion` a picture's */
export type PlateId = string;

/** Which skills a stone belongs to, as bits: `BIT.combat | BIT.farming`. An emblem's stones belong to `ALL_SKILLS`. */
export type SkillBits = number;

export const SKILL_IDS: readonly SkillId[] = SKILLS.map((skill) => skill.id);
export const BIT = Object.fromEntries(SKILL_IDS.map((id, i) => [id, 1 << i])) as Readonly<Record<SkillId, SkillBits>>;
export const ALL_SKILLS: SkillBits = (1 << SKILL_IDS.length) - 1;
export const skillsIn = (bits: SkillBits): SkillId[] => SKILL_IDS.filter((id) => bits & BIT[id]);

export interface Stone {
  x: number;
  y: number;
  of: SkillBits;
  /** a jewel counts double */
  jewel: boolean;
  plate: PlateId;
}

export interface Plate {
  id: PlateId;
  kind: 'level' | 'clasp' | 'won' | 'emblem';
  name: string;
  of: SkillBits;
  /** which level of its skill gave it */
  level?: number;
  /** its stones as it lies unturned, and after one, two and three quarter turns to the right */
  turns: readonly (readonly Stone[])[];
}

type Cell = readonly [x: number, y: number];
const SHAPES = {
  one: [[0, 0]],
  two: [[0, 0], [1, 0]],
  three: [[0, 0], [1, 0], [2, 0]],
  four: [[0, 0], [1, 0], [2, 0], [3, 0]],
  corner: [[0, 0], [1, 0], [0, 1]],
  square: [[0, 0], [1, 0], [0, 1], [1, 1]],
} satisfies Record<string, readonly Cell[]>;
type Shape = keyof typeof SHAPES;

/** The shapes in the order they are dealt, level by level. Each skill begins at another place of it, so that no two of them
 *  hold the same plates. */
const DEALT: readonly Shape[] = ['three', 'two', 'corner', 'three', 'two', 'three', 'two', 'square', 'four', 'corner', 'square', 'one'];
const BEGINS: Readonly<Record<SkillId, number>> = { woodcutting: 5, building: 1, combat: 6, farming: 0, mining: 10, smithing: 3, fishing: 8 };

/** levels beyond this one give loose stones, but no plate */
export const LAST_PLATE = DEALT.length;
/** At these levels a skill's next talent is within reach, and the plate that comes has a jewel in it. */
export const TALENT_LEVELS = [2, 5, 8, 11] as const;

/** the plate that two skills give together, once both have come far enough (floors.ts) */
const CLASPS: Readonly<Record<string, string>> = {
  'woodcutting.building': 'Timber frames', 'building.mining': 'Dressed stone', 'mining.smithing': 'Good ore',
  'combat.smithing': 'A blade of your own', 'combat.farming': 'Field rations', 'farming.fishing': 'A full table',
  'woodcutting.fishing': 'River timber', 'woodcutting.mining': 'Pit props', 'combat.mining': 'Sappers',
  'combat.fishing': 'Boarding party', 'building.fishing': 'The jetty', 'building.smithing': 'Iron gates',
  'farming.smithing': 'Plowshares', 'woodcutting.farming': 'The orchard', 'woodcutting.smithing': 'Charcoal',
  'smithing.fishing': 'Hooks and harpoons', 'mining.fishing': 'River pearls', 'farming.mining': 'Millstones',
  'building.farming': 'The barn', 'building.combat': 'Battlements', 'woodcutting.combat': 'Longbows',
};
export const claspOf = (a: SkillId, b: SkillId): PlateId => `clasp.${skillsIn(BIT[a] | BIT[b]).join('.')}`;

/** plates that no level gives */
const WON: Readonly<Record<string, { name: string; stones: readonly (readonly [x: number, y: number, of: SkillId, jewel?: 'jewel'])[] }>> = {
  hook: { name: "The anglers' hook", stones: [[1, 0, 'fishing'], [1, 1, 'fishing'], [1, 2, 'fishing', 'jewel'], [0, 2, 'fishing'], [0, 1, 'building']] },
  ribbon: { name: "Storm's ribbon", stones: [[0, 1, 'combat'], [1, 1, 'combat', 'jewel'], [1, 0, 'farming'], [2, 0, 'farming', 'jewel']] },
};

/** a quarter turn to the right, and back into the corner */
function turnedOnce(stones: readonly Stone[]): Stone[] {
  const down = Math.max(...stones.map((s) => s.y));
  return stones.map((s) => ({ ...s, x: down - s.y, y: s.x }));
}

function plate(id: PlateId, it: Pick<Plate, 'kind' | 'name' | 'level'>, stones: readonly Omit<Stone, 'plate'>[]): Plate {
  const turns = [stones.map((s) => ({ ...s, plate: id }))];
  for (let i = 0; i < 3; i++) turns.push(turnedOnce(turns[i]));
  return { id, ...it, of: stones.reduce((all, s) => all | s.of, 0), turns };
}

/** what a table has by a name that a save may have made up (`constructor` is in none of them) */
const own = <T>(table: Readonly<Record<string, T>>, name: string): T | undefined => (Object.hasOwn(table, name) ? table[name] : undefined);

function make(id: PlateId): Plate | null {
  const [what, ...rest] = id.split('.');
  if (what === 'emblem') {
    const picture = own(PICTURES, id.slice(7));
    return picture ? plate(id, { kind: 'emblem', name: `The emblem of ${picture.name}` }, Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3), of: ALL_SKILLS, jewel: false }))) : null;
  }
  if (what === 'clasp') {
    const name = own(CLASPS, rest.join('.')), of = rest.reduce((bits, skill) => bits | BIT[skill as SkillId], 0);
    return name ? plate(id, { kind: 'clasp', name }, SHAPES.three.map(([x, y]) => ({ x, y, of, jewel: false }))) : null;
  }
  if (what === 'won') {
    const it = own(WON, id.slice(4));
    return it ? plate(id, { kind: 'won', name: it.name }, it.stones.map(([x, y, skill, jewel]) => ({ x, y, of: BIT[skill], jewel: !!jewel }))) : null;
  }
  const skill = SKILLS.find((s) => s.id === what), level = Number(rest[0]);
  if (!skill || !(Number.isInteger(level) && level >= 1 && level <= LAST_PLATE) || id !== `${what}.${level}`) return null;
  const shape: readonly Cell[] = SHAPES[DEALT[(level - 1 + BEGINS[skill.id]) % DEALT.length]];
  const jewel = (TALENT_LEVELS as readonly number[]).includes(level) ? shape.length >> 1 : -1;
  return plate(id, { kind: 'level', name: `${skill.name} ${level}`, level }, shape.map(([x, y], i) => ({ x, y, of: BIT[skill.id], jewel: i === jewel })));
}

const known = new Map<PlateId, Plate | null>();
/** The plate of that name; null if there is none (a save may name anything). */
export function plateOf(id: PlateId): Plate | null {
  let it = known.get(id);
  if (it === undefined) known.set(id, it = make(id));
  return it;
}
/** whether a quest gives a plate of that name */
export const isWon = (name: string): boolean => Object.hasOwn(WON, name);
