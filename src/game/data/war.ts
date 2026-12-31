// The war between King Leo and Cedric the Bull, in words and numbers: which places are fought over, whose each is at the beginning,
// what moves them and by how much, and how that is told. The rules are game/war.ts's.
import type { MarkName } from '@/lib/marks';
import type { WarDeed } from '../types';

/** The places at stake, and how far each leans at the beginning: 100 is all King Leo's, -100 all Cedric's. */
export const LEANS: Readonly<Record<string, number>> = {
  'template-01': 85, 'template-02': 50, 'template-03': -15, 'template-04': -40, 'template-05': -85, 'template-06': 40, 'template-07': 10, 'template-08': -5,
};
/** ...and the two that are their lords' own, which nothing but the end of the war takes from them */
export const SEATS: Readonly<Record<string, 'leo' | 'cedric'>> = { 'template-01': 'leo', 'template-05': 'cedric' };

/** Whoever beats Cedric's siege of the homestead loosens his hold on the place nearest to his castle. */
export const CEDRIC_BLEEDS_AT = 'template-04';

/** From so far on a place is held by the house it leans to. */
export const HOLDS_FROM = 25;
/** how far each deed moves a place */
export const MOVES: Readonly<Record<WarDeed, number>> = {
  camp: 25, captain: 10, held: 10, fell: 20, freed: 20, errand: 14, prisoner: 8, cedricBeaten: 15, riders: 6, castle: 0,
};
/** what somebody would say if one asked why */
export const DEEDS: Readonly<Record<WarDeed, string>> = {
  camp: 'You burned down the camp of the outlaws there.',
  captain: 'The outlaws there lost their captain.',
  held: 'Your guards held the place against raiders.',
  fell: 'Raiders took your settlement there.',
  freed: 'You drove the raiders away from your settlement there.',
  errand: 'You did an errand for somebody there.',
  prisoner: 'You handed over a prisoner, and people heard of it.',
  cedricBeaten: 'Cedric laid siege to your homestead and was beaten.',
  riders: 'Riders came there and talked to the people.',
  castle: 'You took the castle.',
};

/** what is told of a place by who holds it */
export const HELD_BY = { you: 'Yours', leo: "King Leo's", cedric: "Cedric's", nobody: "Nobody's" } as const;
export type Holder = keyof typeof HELD_BY;
/** ...and the mark of that */
export const HOLDS_MARK = { you: 'flag', leo: 'crown', cedric: 'bull', nobody: 'people' } as const satisfies Record<Holder, MarkName>;
/** ...and in a sentence */
export const HOLDS_WITH: Readonly<Record<Holder, string>> = {
  you: 'Your settlement stands there.', leo: 'The people there hold with King Leo.', cedric: 'The people there hold with Cedric.', nobody: 'The people there hold with neither King Leo nor Cedric.',
};
