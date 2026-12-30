// How one comes by the shields, floors and pictures that nobody has from the start: the plan comes with so many levels in
// all, or sooner for an errand, and then one makes the thing of goods, once. (Of a picture that is the frame: what fills it are one's stones.)
import { inSentence } from '@/lib/words';
import type { ItemId } from '../types';
import { SKILL_IDS } from './plates';
import { has, type Levels, type Mosaic } from './mosaic';
import { FLOORS, type FloorId } from './floors';
import { PICTURES, type PictureId } from './pictures';
import { SHIELDS, type ShieldId } from './shields';

export type Thing = ShieldId | FloorId | PictureId;
export type Goods = Partial<Record<ItemId, number>>;

export const isShield = (thing: Thing): thing is ShieldId => Object.hasOwn(SHIELDS, thing);
export const isPicture = (thing: Thing): thing is PictureId => Object.hasOwn(PICTURES, thing);
/** as it stands in a sentence: "the kite shield", "the king's great shield", "the Floor of the Wheel", "the picture of the Dragon" */
export function theThing(thing: Thing): string {
  if (isPicture(thing)) return `the picture of ${inSentence(PICTURES[thing].name)}`;
  if (!isShield(thing)) return `the ${FLOORS[thing].name}`;
  const name = SHIELDS[thing].name.replace(/^The /, '');
  return `the ${name[0].toLowerCase()}${name.slice(1)}`;
}

/** `errand`: the one that brings the plan as well (data/quests/hall.ts) */
export const MAKINGS: Readonly<Partial<Record<Thing, { levels: number; errand?: string; cost: Goods }>>> = {
  kite: { levels: 8, cost: { wood: 12, iron_bar: 4 } },
  round: { levels: 8, cost: { wood: 16, gold: 40 } },
  builder: { levels: 16, errand: 'j_gate', cost: { wood: 8, iron_bar: 10 } },
  great: { levels: 45, cost: { iron_bar: 20, gold: 150 } },
  wheel: { levels: 20, errand: 'ga_masters', cost: { stone: 20, gold: 30 } },
  rose: { levels: 30, errand: 'q_rose', cost: { stone: 24, wood: 10 } },
  dragon: { levels: 10, cost: { wood: 6, gold: 20 } },
  salmon: { levels: 25, errand: 'wy_wager', cost: { wood: 6, gold: 10 } },
  bull: { levels: 40, errand: 'k_banner', cost: { wood: 6, iron_bar: 4 } },
};

export const levelsInAll = (levels: Levels): number => SKILL_IDS.reduce((sum, skill) => sum + levels[skill], 0);

/** whether the levels alone have brought its plan */
export const isDueByLevels = (levels: Levels, thing: Thing): boolean => levelsInAll(levels) >= (MAKINGS[thing]?.levels ?? 0);

/** Where one stands with a thing: one `has` it; its plan is still to come (`later`, with so many levels in all, or for an
 *  errand that is not among those one has `done`); one has the plan and is `short` of these goods; or it can be made. */
export type Standing = { is: 'has' } | { is: 'later'; levels: number; errand?: string } | { is: 'short'; cost: Goods; lacks: Goods } | { is: 'ready'; cost: Goods };
export function standingOf(m: Mosaic, levels: Levels, inventory: Goods, done: readonly string[], thing: Thing): Standing {
  const making = MAKINGS[thing];
  if (has(m, thing) || !making) return { is: 'has' };
  const { errand } = making;
  if (!isDueByLevels(levels, thing) && !(errand && done.includes(errand))) return { is: 'later', levels: making.levels, ...(errand && { errand }) };
  const lacks = Object.fromEntries(Object.entries(making.cost).flatMap(([id, many]) => {
    const lack = many - (inventory[id as ItemId] ?? 0);
    return lack > 0 ? [[id, lack]] : [];
  }));
  return Object.keys(lacks).length ? { is: 'short', cost: making.cost, lacks } : { is: 'ready', cost: making.cost };
}
