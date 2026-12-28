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
    desc: 'No trade and no ties: an open road, and whatever you can make of it.',
    passiveLabel: 'Fair Dealer',
    passiveDesc: 'A shade sharper at haggling than most, buying or selling, wherever the road takes you.' },
  { id: 'woodsman', name: 'Woodsman', signature: 'woodcutting',
    desc: 'Raised among the pines. The axe will sing for you once you find one.',
    passiveLabel: 'Forest-Raised',
    passiveDesc: 'Trees give up an extra log a little more often, even bare-handed.' },
  { id: 'quarryman', name: 'Quarryman', signature: 'mining',
    desc: 'Stone answers your hammer arm, once you have a hammer.',
    passiveLabel: 'Stone-Bred',
    passiveDesc: 'An eye for ore: ordinary boulders give up a little more of it to you.' },
  { id: 'angler', name: 'Angler', signature: 'fishing',
    desc: 'Patient as still water. You know a good fishing spot when you find one.',
    passiveLabel: 'River Instinct',
    passiveDesc: 'A touch more time to strike once a fish takes the line.' },
  { id: 'farmhand', name: 'Farmhand', signature: 'farming',
    desc: 'Soil under the nails since childhood. The land will answer for you.',
    passiveLabel: 'Green-Fingered',
    passiveDesc: 'Crops you tend come in a little sooner.' },
  { id: 'artisan', name: 'Artisan', signature: 'building',
    desc: 'You have an eye for a straight wall, and yours will rise truer than most.',
    passiveLabel: 'Builder’s Eye',
    passiveDesc: 'Every hammer swing at a construction site counts for a little extra.' },
  { id: 'prentice', name: 'Smith’s Prentice', signature: 'smithing',
    desc: 'Scarred by the forge already, even without tools of your own yet.',
    passiveLabel: 'Forge-Scarred',
    passiveDesc: 'Tools wear a little slower in your hands, workbench or no.' },
  { id: 'squire', name: 'Page', signature: 'combat',
    desc: 'Sworn to service, and dreaming of the sword you don’t have yet.',
    passiveLabel: 'Battle-Ready',
    passiveDesc: 'Your swings cost a touch less stamina, armed or not.' },
];

export const CLASS_BY_ID: Record<string, ClassDef> = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

/** Whether `skill` is the trade of this calling: every place that has a gift worked into it asks this. */
export function callingSignature(classId: string | undefined, skill: SkillId): boolean {
  return CLASS_BY_ID[classId ?? '']?.signature === skill;
}
