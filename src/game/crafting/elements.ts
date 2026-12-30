// The elements that a blade can be quenched in, what each does in a fight and what goes into the trough for it. Each is the one
// to have for some fight, and none is simply the best (worth.test.ts). How each looks: lib/rig/quenched.ts; how it lights what is
// round about: BLADE_LIGHTS in data/lights.ts.
import { isMeleeSlot, type WeaponSlot } from '../data/weapons';
import type { ItemId } from '../types';
import type { Lean } from './materials';
import type { Element } from '@/lib/rig/tempers';

export { ELEMENTS, type Element } from '@/lib/rig/tempers';

/** what an element does to whoever is struck */
export interface Power {
  /** a blow sets them alight, as a ruby does (jewels.ts) */
  burn: number;
  /** a blow slows them, as a sapphire does */
  slow: number;
  /** so much of each blow leaps on to the next foe within LEAPS metres */
  leap: number;
  /** venom works in them for so much of the blow over again, over VENOM_FOR seconds. Another blow only has it begin anew. */
  venom: number;
  /** so much more harm to whoever has less than WOUNDED of their health left */
  grim: number;
}

export const LEAPS = 4, VENOM_FOR = 6, WOUNDED = 0.4;

export const OF_ELEMENT: Readonly<Record<Element, {
  name: string;
  /** what a weapon is called that has it: "Flame Sword" */
  called: string;
  /** what it is like, in a sentence */
  says: string;
  power?: Partial<Power>;
  /** what else it does to the weapon, as a metal does */
  lean?: Lean;
  /** the jewels that are ground into the trough: as much of them as makes a perfect one, for each */
  takes: Partial<Record<ItemId, number>>;
}>> = {
  flame: { name: 'Flame', called: 'Flame', says: 'Quenched in ground rubies. Fire runs along the blade and catches on whoever it strikes.', power: { burn: 0.12 }, takes: { ruby_clear: 2 } },
  frost: { name: 'Frost', called: 'Frost', says: 'Quenched in sapphire and diamond dust. The cold gets into their arms and legs.', power: { slow: 0.18 }, takes: { sapphire_clear: 1, diamond_clear: 1 } },
  lightning: { name: 'Lightning', called: 'Lightning', says: 'Quenched in ground sapphires. It crackles, and does not stop at the one it strikes.', power: { leap: 0.35 }, takes: { sapphire_clear: 2 } },
  venom: { name: 'Venom', called: 'Venom', says: 'Quenched in ground emeralds. Strike once, step back and wait.', power: { venom: 0.35 }, takes: { emerald_clear: 2 } },
  light: { name: 'Light', called: 'Radiant', says: 'Quenched in diamond dust. It lights your way in the dark, and the dead cannot bear it.', lean: { undead: 1.25 }, takes: { diamond_clear: 2 } },
  dark: { name: 'Dark', called: 'Dark', says: 'Quenched in the dust of all four. It drinks the light and has no mercy on the wounded, but it is heavy to bear and eats at its own edge.', power: { grim: 0.35 }, lean: { stamina: 1.12, wear: 1.4 }, takes: { ruby_flawed: 1, sapphire_flawed: 1, emerald_flawed: 1, diamond_flawed: 1 } },
};

/** Whether it is a thing one can quench so: a blade, and not a bow. */
export const takesElement = (kind: WeaponSlot): boolean => isMeleeSlot(kind);

/** What it does; nothing of it without one. */
export function powerOf(element: Element | undefined): Power {
  return { burn: 0, slow: 0, leap: 0, venom: 0, grim: 0, ...(element && OF_ELEMENT[element].power) };
}
