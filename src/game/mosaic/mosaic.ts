// The three mosaics of the great hall as one: the floor is what one earns, the shield is what one chooses, the pictures are
// what one builds. Only what the player decided is kept here; everything else (which plates are his, which talents are awake,
// how many stones he has left) is worked out from it and from the levels of his skills.
import type { SkillId } from '../types';
import { levelFromXp } from '../data/ranks';
import { CLASP_LEVEL, FLOORS, FLOOR_IDS, neighborsOn, type FloorId } from './floors';
import { PICTURE_IDS, PICTURE_STONES, pouredFrom, pouredIn, type PictureId, type Poured } from './pictures';
import { LAST_PLATE, SKILL_IDS, claspOf, isWon, plateOf, type PlateId, type Stone } from './plates';
import { PLACES, ROW, SHIELDS, SHIELD_IDS, placeAt, type ShieldId } from './shields';

/** where a plate lies: its upper left corner, and how many quarter turns to the right */
export type Spot = readonly [x: number, y: number, turn: number];
export type Laid = Readonly<Record<PlateId, Spot>>;

export interface Mosaic {
  /** the floor that lies in the hall */
  readonly floor: FloorId;
  /** the shield one wears: only its plates wake talents */
  readonly shield: ShieldId;
  /** the shields, floors and pictures one has made or been given, beyond those that everybody begins with */
  readonly made: readonly string[];
  /** the plates that quests gave, by name (`hook`) */
  readonly won: readonly string[];
  /** How each shield was laid; each remembers its own. The plates are lent to all of them. A plate that one does not have at
   *  the moment (the clasp of another floor) keeps its place here until another is laid over it. */
  readonly laid: Readonly<Partial<Record<ShieldId, Laid>>>;
  readonly poured: Readonly<Partial<Record<PictureId, Poured>>>;
  /** loose stones beyond those that the levels gave */
  readonly extra: Readonly<Partial<Record<SkillId, number>>>;
  /** talents learned before there were shields, for which old.ts found no room on one: they stay awake whatever lies */
  readonly old: readonly string[];
}

/** what everybody begins with, plans and all */
const GIVEN: ReadonlySet<string> = new Set<ShieldId | FloorId | PictureId>(['knight', 'star', 'lion', 'keep']);

export const FRESH_MOSAIC: Mosaic = { floor: 'star', shield: 'knight', made: [], won: [], laid: {}, poured: {}, extra: {}, old: [] };

/** whether one has a shield, a floor or a picture */
export const has = (m: Mosaic, thing: ShieldId | FloorId | PictureId): boolean => GIVEN.has(thing) || m.made.includes(thing);

export type Levels = Readonly<Record<SkillId, number>>;
export const levelsOf = (xp: Readonly<Partial<Record<SkillId, number>>>): Levels => (
  Object.fromEntries(SKILL_IDS.map((id) => [id, levelFromXp(xp[id] ?? 0)])) as Record<SkillId, number>
);

/** the pairs of skills whose clasp is closed on the floor that lies */
export const closedOn = (floor: FloorId, levels: Levels): [SkillId, SkillId][] => (
  neighborsOn(FLOORS[floor]).filter((pair) => pair.every((skill) => levels[skill] >= CLASP_LEVEL))
);

export const isWhole = (m: Mosaic, picture: PictureId): boolean => pouredIn(m.poured[picture]).size === PICTURE_STONES;

/** Every plate that is one's own: the levels', the clasps' of the floor that lies, the quests', the finished pictures'. */
export function platesOf(m: Mosaic, levels: Levels): PlateId[] {
  return [
    ...SKILL_IDS.flatMap((skill) => Array.from({ length: Math.min(LAST_PLATE, levels[skill]) }, (_, i) => `${skill}.${i + 1}`)),
    ...closedOn(m.floor, levels).map(([a, b]) => claspOf(a, b)),
    ...m.won.map((name) => `won.${name}`),
    ...PICTURE_IDS.filter((picture) => isWhole(m, picture)).map((picture) => `emblem.${picture}`),
  ];
}

/** what lies on a shield, of the plates that one has */
export function lyingOn(m: Mosaic, levels: Levels, shield: ShieldId = m.shield): Laid {
  const laid = m.laid[shield] ?? {};
  return Object.fromEntries(platesOf(m, levels).flatMap((id) => (Object.hasOwn(laid, id) ? [[id, laid[id]]] : [])));
}

/** the plates that wait to be laid on the shield one wears */
export function inHand(m: Mosaic, levels: Levels): PlateId[] {
  const laid = m.laid[m.shield] ?? {};
  return platesOf(m, levels).filter((id) => !Object.hasOwn(laid, id));
}

/** a plate's stones where they would lie; null if there is no such plate */
export function stonesAt(id: PlateId, [x, y, turn]: Spot): { place: number; stone: Stone }[] | null {
  const plate = plateOf(id);
  return plate && plate.turns[turn].map((stone) => ({ place: placeAt(x + stone.x, y + stone.y), stone }));
}

/** the stone on every place of a shield, by its place */
export type Board = readonly (Stone | undefined)[];
export function boardOf(laid: Laid): Board {
  const board: (Stone | undefined)[] = Array(PLACES).fill(undefined);
  for (const id in laid) {
    const [x, y, turn] = laid[id], corner = placeAt(x, y);
    for (const stone of plateOf(id)?.turns[turn] ?? []) board[corner + placeAt(stone.x, stone.y)] = stone;
  }
  return board;
}

/** Whatever a save holds, made whole: what there is no such thing as is left out, and a plate that would stick out over the
 *  rim or lie over another goes back into the hand. */
export function mended(from: unknown): Mosaic {
  const thing = (it: unknown): Record<string, unknown> => (it && typeof it === 'object' && !Array.isArray(it) ? it as Record<string, unknown> : {});
  const names = (it: unknown, known: (name: string) => boolean): string[] => (
    Array.isArray(it) ? [...new Set(it.filter((name): name is string => typeof name === 'string' && known(name)))] : []
  );
  const it = thing(from);
  const made = names(it.made, (name) => [...SHIELD_IDS, ...FLOOR_IDS, ...PICTURE_IDS].some((id) => id === name) && !GIVEN.has(name));
  const isThere = (id: string) => GIVEN.has(id) || made.includes(id);
  const one = <Id extends string>(ids: readonly Id[], name: unknown, or: Id): Id => ids.find((id) => id === name && isThere(id)) ?? or;
  const some = <Id extends string, T>(ids: readonly Id[], values: unknown, read: (value: unknown, id: Id) => T | undefined): Partial<Record<Id, T>> => {
    const all = thing(values), out: Partial<Record<Id, T>> = {};
    for (const id of ids) {
      const value = Object.hasOwn(all, id) ? read(all[id], id) : undefined;
      if (value !== undefined) out[id] = value;
    }
    return out;
  };
  return {
    floor: one(FLOOR_IDS, it.floor, FRESH_MOSAIC.floor),
    shield: one(SHIELD_IDS, it.shield, FRESH_MOSAIC.shield),
    made,
    won: names(it.won, isWon),
    laid: some(SHIELD_IDS, it.laid, (laid, shield) => {
      const taken = new Set<number>(), kept: Record<PlateId, Spot> = {};
      for (const [id, spot] of Object.entries(thing(laid))) {
        if (!Array.isArray(spot) || spot.length !== 3 || !spot.every(Number.isInteger) || spot[2] < 0 || spot[2] > 3) continue;
        const stones = stonesAt(id, spot as unknown as Spot);
        // (a place is one number, so a corner beside the shield could read as one on it)
        if (!stones || (spot as number[]).some((at) => at < 0 || at >= ROW)) continue;
        if (stones.some(({ place }) => !SHIELDS[shield].has[place] || taken.has(place))) continue;
        for (const { place } of stones) taken.add(place);
        kept[id] = spot as unknown as Spot;
      }
      return Object.keys(kept).length ? kept : undefined;
    }),
    poured: some(PICTURE_IDS, it.poured, (poured, id) => (isThere(id) && typeof poured === 'string' && pouredFrom(pouredIn(poured))) || undefined),
    extra: some(SKILL_IDS, it.extra, (many) => (Number.isInteger(many) && (many as number) > 0 ? many as number : undefined)),
    old: names(it.old, (id) => /^[a-z]+[1-4]$/.test(id) && SKILL_IDS.some((skill) => id.slice(0, -1) === skill)),
  };
}

