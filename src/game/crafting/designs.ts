// A weapon as one decides on it before it is struck: what it is, by which drawing, of what, and with which jewels in it.
import type { Mould } from '@/lib/rig/moulds';
import type { ItemId } from '../types';
import type { WeaponSlot } from '../data/weapons';
import { MELEE_TIER_ORDER, type MeleeTier } from '../data/melee';
import { GRIPS, METALS, OF_METAL, type Grip, type Metal } from './materials';
import { ELEMENTS, takesElement, type Element } from './elements';
import { JEWELS, type Jewel } from './jewels';

/** the drawing a smith works by: the rungs of the ladder that there has always been */
export type Plan = MeleeTier;

/** how high a drawing is on it, from 0 */
export const rung = (plan: Plan): number => MELEE_TIER_ORDER.indexOf(plan);

export interface Design {
  kind: WeaponSlot;
  plan: Plan;
  metal: Metal;
  grip: Grip;
  jewels: readonly Jewel[];
  /** what a blade was quenched in, if it was */
  element?: Element;
}

export const PLANS: Readonly<Record<Plan, {
  /** what is said of a weapon made by it; '' for the plain one */
  name: string;
  /** the drawing itself */
  drawing: string;
  /** how fine it is: a blow with it does so many times what one does with a plain weapon */
  fine: number;
  /** for so many jewels */
  seats: number;
  /** what the forge has always made by it */
  metal: Metal;
}>> = {
  base: { name: '', drawing: 'Plain drawing', fine: 1, seats: 1, metal: 'iron' },
  forged: { name: 'Forged', drawing: "Smith's drawing", fine: 7 / 6, seats: 1, metal: 'blued' },
  crested: { name: 'Crested', drawing: "Master's drawing", fine: 8 / 6, seats: 2, metal: 'silver' },
  legendary: { name: 'Legendary', drawing: 'Royal drawing', fine: 9 / 6, seats: 3, metal: 'gold' },
};

/** All that is made to last and is a thing of its own (pieces.ts): the weapons, and what one wears or carries against them. */
export type Kind = WeaponSlot | 'shield' | 'helmet' | 'chestplate';

/** What a satchel or the Armory counts each of them as, by the drawing it was made by. */
export const COUNTED: readonly (readonly [ItemId, Kind, Plan])[] = [
  ['sword', 'sword', 'base'], ['sword_forged', 'sword', 'forged'], ['sword_crested', 'sword', 'crested'], ['sword_legendary', 'sword', 'legendary'],
  ['halberd', 'halberd', 'base'], ['halberd_forged', 'halberd', 'forged'],
  ['halberd_crested', 'halberd', 'crested'], ['halberd_legendary', 'halberd', 'legendary'],
  ['spear', 'spear', 'base'], ['crossbow', 'crossbow', 'base'], ['longbow', 'longbow', 'base'],
  ['shield', 'shield', 'base'], ['helmet', 'helmet', 'base'],
  ['chestplate', 'chestplate', 'base'], ['chestplate_forged', 'chestplate', 'forged'], ['chestplate_crested', 'chestplate', 'crested'],
];

/** The thing it is counted as (a spear is a spear, by whatever drawing). */
export const itemOf = (it: { kind: Kind; plan: Plan }): ItemId => COUNTED.find(([, kind, plan]) => kind === it.kind && plan === it.plan)?.[0] ?? it.kind;

/** What the forge makes by `plan` when nobody asks for anything else. */
export const standard = (kind: WeaponSlot, plan: Plan): Design => ({ kind, plan, metal: PLANS[plan].metal, grip: 'plain', jewels: [] });

/** Whether the two are made alike, however worn one of them is. */
export const sameMake = (one: Design | null, other: Design | null): boolean => one === other || (!!one && !!other
  && one.kind === other.kind && one.plan === other.plan && one.metal === other.metal && one.grip === other.grip && one.element === other.element
  && one.jewels.length === other.jewels.length && one.jewels.every(({ stone, cut }, i) => stone === other.jewels[i].stone && cut === other.jewels[i].cut));

/** How many jewels there is room for in it. */
export const seatsIn = ({ plan, metal }: Pick<Design, 'plan' | 'metal'>): number => (
  Math.max(0, PLANS[plan].seats + (OF_METAL[metal].lean.seats ?? 0))
);

/** What shape it has: by a master's drawing a sword is a great sword, as only the King and Cedric have in the original. */
export function mouldOf({ kind, plan }: Pick<Design, 'kind' | 'plan'>): Mould {
  if (kind === 'sword') return plan === 'crested' || plan === 'legendary' ? 'greatsword' : 'sword';
  return kind === 'longbow' ? 'bow' : kind;
}

/** every way to fill up to `seats` seats, each once whatever the order (none of them, too) */
function settings(seats: number, from: readonly Jewel[] = JEWELS): Jewel[][] {
  if (!seats) return [[]];
  return [[], ...from.flatMap((jewel, i) => settings(seats - 1, from.slice(i)).map((rest) => [jewel, ...rest]))];
}

/** Every weapon of a kind that can be made, one after the other: some fourteen thousand, and of a blade seven times as many, for
 *  each of them can have one of the elements. */
export function* everyDesign(kind: WeaponSlot): Generator<Design> {
  for (const plan of MELEE_TIER_ORDER) {
    for (const metal of METALS) {
      const jewelled = settings(seatsIn({ plan, metal }));
      for (const grip of GRIPS) for (const jewels of jewelled) {
        yield { kind, plan, metal, grip, jewels };
        if (takesElement(kind)) for (const element of ELEMENTS) yield { kind, plan, metal, grip, jewels, element };
      }
    }
  }
}
