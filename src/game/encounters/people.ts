// Who they are: how strangers on the road look and what they are called. A face and a dress of the original's plain people,
// never one of those whom everybody knows by them, the King's or the Bull's, in colours that suit whoever it is.
import { hashId, mulberry32, pickWith } from '@/lib/rng';
import type { FigureLook } from '../types';

type Rnd = () => number;
type Woman = boolean;

/** the bodies of the original's figures, by what is painted on them */
const BODY = {
  jerkin: 'minifiggilbertbad00', doublet: 'minifigprincessstorm00', chain: 'minifigjohnmayne00', gown: 'minifigqueenleonora00',
  bull: 'minifiggenericbad00', horns: 'minifigweezil00',
};
/** ...and their heads, each with its hat, for none of them goes bareheaded */
const HEAD = {
  brim: 'minifigjohnmayne00', brimToo: 'minifigrichardstrong00', hood: 'minifiggenericbad00', feather: 'minifiggenericgood00',
  eyepatch: 'minifiggilbertbad00', stubble: 'minifigweezil00', pointed: 'minifigqueenleonora00', plumes: 'minifigprincessstorm00',
};

const NAMES = {
  man: ['Hob', 'Wat', 'Diggory', 'Odo', 'Piers', 'Hamo', 'Jankin', 'Rolf', 'Baldwin', 'Colin', 'Gib', 'Ansel', 'Lambert', 'Tobias'],
  woman: ['Maud', 'Aelis', 'Rohese', 'Tilda', 'Ysolt', 'Gunnora', 'Merewen', 'Sunniva', 'Avice', 'Emmot', 'Joan', 'Petronel'],
};

/** what they wear: the colours of arms, hips and legs together (data/colours.ts names them) */
const GARB: Record<'plain' | 'bright' | 'dark' | 'pilgrim', readonly (readonly [arms: number, hips: number, legs: number])[]> = {
  /** wool and leather, as anybody on foot */
  plain: [[73, 72, 40], [31, 75, 44], [44, 72, 73], [226, 73, 75], [52, 75, 40], [60, 72, 44], [48, 75, 34], [22, 73, 40]],
  /** somebody whose trade is to be looked at: a peddler, a minstrel */
  bright: [[22, 77, 26], [82, 76, 30], [118, 22, 60], [78, 38, 30]],
  /** who would rather not be */
  dark: [[38, 73, 37], [37, 75, 38], [75, 38, 37], [31, 38, 75]],
  /** all of undyed cloth */
  pilgrim: [[34, 226, 34], [44, 226, 44], [226, 72, 226]],
};
export type Garb = keyof typeof GARB;
/** broad brims, hoods and leather for plain folk; feathers, a doublet or a chain of office for a trade that is looked at */
const DRESS: Record<Garb, { men: readonly string[]; women: readonly string[]; bodies: readonly string[] }> = {
  plain: { men: [HEAD.brim, HEAD.brimToo, HEAD.hood], women: [HEAD.pointed, HEAD.pointed, HEAD.plumes], bodies: [BODY.jerkin] },
  bright: { men: [HEAD.feather, HEAD.brim], women: [HEAD.plumes, HEAD.pointed], bodies: [BODY.doublet, BODY.chain] },
  dark: { men: [HEAD.eyepatch, HEAD.stubble, HEAD.hood], women: [HEAD.plumes], bodies: [BODY.bull, BODY.horns] },
  pilgrim: { men: [HEAD.brim, HEAD.brimToo], women: [HEAD.pointed], bodies: [BODY.jerkin] },
};

export interface Somebody { name: string; woman: Woman; look: FigureLook }

/** A stranger, dressed so; `woman` says which, or a coin does. `known`: whose names are taken */
export function somebody(rnd: Rnd, garb: Garb = 'plain', woman: Woman = rnd() < 0.5, known: readonly string[] = []): Somebody {
  const names = woman ? NAMES.woman : NAMES.man, free = names.filter((n) => !known.includes(n));
  const name = pickWith(rnd, free.length ? free : names);
  const [armColor, hipColor, legColor] = pickWith(rnd, GARB[garb]);
  const { men, women, bodies } = DRESS[garb], headDonor = pickWith(rnd, woman ? women : men);
  const bodyDonor = headDonor === HEAD.pointed && rnd() < 0.6 ? BODY.gown : pickWith(rnd, bodies);
  return { name, woman, look: { name, headDonor, bodyDonor, armColor, handColor: 18, hipColor, legColor } };
}

/** how somebody looks who is called so and always there: the same on every day (keepers/) */
export const lookOf = (name: string, garb: Garb, woman: Woman): FigureLook => ({ ...somebody(mulberry32(hashId(name)), garb, woman).look, name });

/** An outlaw: an eyepatch, a stubbled chin or a fierce look, over dark leather. */
export const outlaw = (rnd: Rnd, woman: Woman = rnd() < 0.4): Somebody => somebody(rnd, 'dark', woman);

/** the words for somebody when their name is not said again */
export const pronouns = ({ woman }: Pick<Somebody, 'woman'>) => (woman
  ? { they: 'she', them: 'her', their: 'her', They: 'She', Their: 'Her' }
  : { they: 'he', them: 'him', their: 'his', They: 'He', Their: 'His' });

/** the pilgrim who never finds the way, in undyed cloth and a broad hat */
export const ANSEL: FigureLook = {
  name: 'Brother Ansel', headDonor: HEAD.brimToo, bodyDonor: BODY.jerkin, armColor: 226, handColor: 18, hipColor: 226, legColor: 226,
};

/** The Magpie, the highwaywoman whom one meets more than once: black and white, as her bird is */
export const MAGPIE: FigureLook = {
  name: 'the Magpie', headDonor: HEAD.plumes, bodyDonor: BODY.doublet,
  armColor: 38, handColor: 32, hipColor: 38, legColor: 32,
};
