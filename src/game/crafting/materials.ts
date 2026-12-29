// What a weapon can be made of, and how that has it lean. No metal is simply better than another: each is the one to have for
// something (worth.test.ts). How each looks: lib/rig/finishes.ts.
import type { Grip, Metal } from '@/lib/rig/finishes';

export { GRIPS, METALS, type Grip, type Metal } from '@/lib/rig/finishes';

/** What a material does to a weapon: each number so many times what it is without it, and shares added on top. */
export interface Lean {
  /** the harm of a blow, the time from one to the next, the stamina one takes, how fast it goes blunt */
  dmg?: number;
  cd?: number;
  stamina?: number;
  wear?: number;
  /** the harm to those who are dead already */
  undead?: number;
  /** how much of what a shield would keep off goes through it all the same (0 to 1) */
  pierce?: number;
  /** what the jewels set in it do */
  jewels?: number;
  /** seats for jewels it has more (or fewer) than its plan gives it */
  seats?: number;
}

interface Material {
  name: string;
  /** what it is like, in a sentence */
  says: string;
  lean: Lean;
}

export const OF_METAL: Readonly<Record<Metal, Material>> = {
  iron: { name: 'Iron', says: 'Plain and cheap, and any smith can mend it.', lean: {} },
  steel: { name: 'Steel', says: 'Iron with the bad burned out of it. It stays sharp through a long campaign.', lean: { dmg: 1.02, wear: 0.5 } },
  blued: { name: 'Blued Steel', says: 'Thin and springy. It is back for the next blow before they have their guard up.', lean: { dmg: 0.94, cd: 0.86, wear: 0.9 } },
  silver: { name: 'Silver', says: 'Light in the hand, and the dead cannot bear it. It goes blunt sooner.', lean: { stamina: 0.86, undead: 1.15, wear: 1.2 } },
  gold: { name: 'Gold', says: 'Heavy and slow, and soft at the edge, but jewels burn brighter in it.', lean: { dmg: 1.1, cd: 1.08, stamina: 1.08, wear: 1.4, jewels: 1.4 } },
  black: { name: 'Black Iron', says: "What Cedric's smiths forge. A shield is little help against it.", lean: { dmg: 1.03, stamina: 1.12, pierce: 0.4 } },
  star: { name: 'Star Iron', says: 'It fell out of the sky. There is little it does not do well, but it is too hard to cut more than a seat or two into.', lean: { dmg: 1.05, cd: 0.96, stamina: 0.94, wear: 0.8, undead: 1.05, pierce: 0.1, seats: -1 } },
};

export const OF_GRIP: Readonly<Record<Grip, Material>> = {
  plain: { name: 'Plain', says: 'As it comes.', lean: {} },
  leather: { name: 'Leather', says: 'Sure in the hand, so it takes less out of you.', lean: { stamina: 0.94 } },
  ash: { name: 'Ash', says: 'Light and springy, so it is quicker.', lean: { cd: 0.97 } },
  oak: { name: 'Oak', says: 'There is weight behind it.', lean: { dmg: 1.03 } },
};
