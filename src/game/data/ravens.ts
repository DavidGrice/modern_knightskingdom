// What a raven can bring word of, and how: each kind a row here, its name in RavenKind (types/world.ts), and one `sendRaven` where
// it happens. A raven comes from where the player is not, so it says where that is, and what there is to do about it, if anything.
import type { MarkName } from '@/lib/marks';
import { capital, counted, inSentence } from '@/lib/words';
import type { Raven, RavenKind } from '../types';
import { WORLD_DESTINATION_BY_ID } from './worlds';

/** so many of them are kept, the last ones */
export const KEPT = 30;

const at = ({ world }: Raven) => inSentence(WORLD_DESTINATION_BY_ID[world ?? '']?.name ?? 'your settlement');
const who = ({ name = 'raiders' }: Raven) => capital(name);

interface Told { mark: MarkName; words: (raven: Raven) => string; /** it is bad news, or a warning */ grave?: true }

export const RAVENS: Readonly<Record<RavenKind, Told>> = {
  settler: { mark: 'people', words: (r) => `${capital(r.name ?? 'somebody')} has come to live at ${at(r)}. Give them a job in the roster.` },
  caravan: { mark: 'cart', words: (r) => `Your caravan to ${at(r)} has arrived. You can collect its gold there, or where it came from.` },
  held: { mark: 'shield', words: (r) => `${who(r)} attacked ${at(r)}, and your guards there beat them back.` },
  pressed: { mark: 'shield', words: (r) => `${who(r)} attacked ${at(r)}. Your guards there beat them back, but some of them are wounded.` },
  besieged: { mark: 'warn', grave: true, words: (r) => `${who(r)} have surrounded your settlement at ${at(r)}. It pays you nothing until you go there and drive them off. If nobody does in ${counted(r.days ?? 2, 'day')}, it is lost.` },
  coming: { mark: 'eye', grave: true, words: (r) => `${who(r)} mean to attack your settlement at ${at(r)} tomorrow. Send guards there while there is time, or strengthen those who keep watch there.` },
  relieved: { mark: 'flag', words: (r) => `The riders you sent for have come to ${at(r)} and have driven ${r.name ?? 'the raiders'} off. Your settlement is free.` },
  tourney: { mark: 'flag', words: (r) => `There is a tournament at ${at(r)} today, and the town is full of guests. It pays you twice as much as on other days.` },
  grown: { mark: 'keep', words: (r) => `They have finished building at ${at(r)}. It is ${r.name ?? 'a larger place'} now.` },
  lastDay: { mark: 'warn', grave: true, words: (r) => `Your settlement at ${at(r)} cannot hold out much longer. If nobody comes before midnight, it is lost.` },
  fallen: { mark: 'warn', grave: true, words: (r) => `${who(r)} have taken your settlement at ${at(r)}. Your guards have come home. Go there and take it back.` },
  placeWon: { mark: 'flag', words: (r) => `The people at ${at(r)} hold with your side now.` },
  placeLost: { mark: 'warn', grave: true, words: (r) => `The people at ${at(r)} do not hold with your side any more.` },
  outlawsGrow: { mark: 'eye', grave: true, words: (r) => `Outlaws are gathering near ${at(r)}. They grow stronger as long as you leave them alone.` },
  outlawsRam: { mark: 'warn', grave: true, words: (r) => `${who(r)} at ${at(r)} have grown so strong that they can bring a ram to your gate.` },
};

/** What a raven says; nothing for one from a newer game than this. */
export const ravenWords = (raven: Raven): string | null => RAVENS[raven.kind]?.words(raven) ?? null;
/** how many of them the player has not read yet */
export const unread = (ravens: readonly Raven[]): number => ravens.filter((r) => !r.read && RAVENS[r.kind]).length;
