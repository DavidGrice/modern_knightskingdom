// What a new knight looks like: before anything has been picked, as a man or a woman, and as chance will have it.
import { PAINTS, type Limbs } from '@/game/data/colours';
import { crestLocked } from '@/game/data/crestUnlocks';
import { CREST_OPTIONS, FACE_OPTIONS, type Gender } from '@/game/data/minifigs';
import type { CharacterConfig } from '@/game/types';
import { pick } from '@/lib/rng';

export const facesOf = (gender: Gender) => FACE_OPTIONS.filter((face) => face.gender === gender);
export const crestsOf = (gender: Gender) => CREST_OPTIONS.filter((crest) => crest.gender === gender);
const openCrestsOf = (gender: Gender) => crestsOf(gender).filter(({ id }) => !crestLocked(id));

export const genderOf = ({ headDonor }: Pick<CharacterConfig, 'headDonor'>): Gender =>
  FACE_OPTIONS.find(({ id }) => id === headDonor)!.gender;

/** the first face and crest there are for a man or a woman */
export const asGender = (gender: Gender) => ({ headDonor: facesOf(gender)[0].id, bodyDonor: openCrestsOf(gender)[0].id });

/** bare yellow hands, and the blue, black and grey of the first of them all */
export const firstLook = (): CharacterConfig => ({
  name: '', ...asGender('male'), armColor: 26, handColor: 18, legColor: 38, hipColor: 34, classId: 'wanderer',
});

/** Colours by chance, two of them to a knight, so that they go together; their hands may be bare. */
export function anyColours(): Limbs {
  const [upper, lower] = [pick(PAINTS), pick(PAINTS)];
  return { armColor: upper, handColor: pick([18, 18, upper, lower]), hipColor: pick([lower, lower, upper, 38]), legColor: lower };
}

/** Any face and any crest of theirs, in any colours. */
export const anyLook = (gender: Gender) => ({ headDonor: pick(facesOf(gender)).id, bodyDonor: pick(openCrestsOf(gender)).id, ...anyColours() });
