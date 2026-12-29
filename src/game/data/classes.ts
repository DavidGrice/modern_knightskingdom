// What somebody grew up with, picked when they are made (components/stacks/create). It hands out nothing: everybody sets out with
// empty hands. It gives them two small things for life: they learn their own trade a tenth faster (`signature`; the Wanderer has
// none), and one gift that is worked into that trade itself (`passiveLabel`, `passiveDesc`). Each gift is smaller than what
// the guild of that trade gives, and smaller than its first talent: a head start, not a way round either. What the gifts are
// worth in numbers: CALLING_FX in effects.ts.
//
// (The Page is `squire` in saves: Squire is a rank one earns, so nobody is called that from the start.)
import type { SkillId } from '../types';

interface ClassDef {
  id: string;
  name: string;
  desc: string;
  signature: SkillId | null;
  passiveLabel: string;
  passiveDesc: string;
}

export const CLASSES: ClassDef[] = [
  { id: 'wanderer', name: 'Wanderer', signature: null,
    desc: 'You have no trade yet. You are free to go wherever you like.',
    passiveLabel: 'Fair Dealer',
    passiveDesc: 'You get slightly better prices than others, whether you buy or sell.' },
  { id: 'woodsman', name: 'Woodsman', signature: 'woodcutting',
    desc: 'You grew up in the pine woods. All you need now is an axe.',
    passiveLabel: 'Forest-Raised',
    passiveDesc: 'Trees give you an extra log a little more often.' },
  { id: 'quarryman', name: 'Quarryman', signature: 'mining',
    desc: 'You know how to break stone. All you need now is a pickaxe.',
    passiveLabel: 'Stone-Bred',
    passiveDesc: 'You find ore in ordinary boulders a little more often.' },
  { id: 'angler', name: 'Angler', signature: 'fishing',
    desc: 'You are patient, and you know a good fishing spot when you see one.',
    passiveLabel: 'River Instinct',
    passiveDesc: 'You have a little more time to pull in a fish when it bites.' },
  { id: 'farmhand', name: 'Farmhand', signature: 'farming',
    desc: 'You have worked in the fields since you were a child.',
    passiveLabel: 'Green-Fingered',
    passiveDesc: 'Your crops grow a little faster.' },
  { id: 'artisan', name: 'Artisan', signature: 'building',
    desc: 'You are good at building, and your walls stand straight.',
    passiveLabel: "Builder's Eye",
    passiveDesc: 'Every swing of your hammer on a building site counts a little more.' },
  { id: 'prentice', name: "Smith's Prentice", signature: 'smithing',
    desc: 'You have worked at a forge before, but you have no tools of your own yet.',
    passiveLabel: 'Forge-Scarred',
    passiveDesc: 'Your tools wear out a little more slowly.' },
  { id: 'squire', name: 'Page', signature: 'combat',
    desc: 'You serve a knight, and you dream of a sword of your own.',
    passiveLabel: 'Battle-Ready',
    passiveDesc: 'Your swings cost a little less stamina.' },
];

export const CLASS_BY_ID: Record<string, ClassDef> = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

/** Whether `skill` is the trade of this calling: every place that has a gift worked into it asks this. */
export function callingSignature(classId: string | undefined, skill: SkillId): boolean {
  return CLASS_BY_ID[classId ?? '']?.signature === skill;
}
