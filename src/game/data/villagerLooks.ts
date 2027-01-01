// How the folk of the homestead and the settlements look.
//
// It is told by who they are, their id and their name, so nothing of it has to be saved. Only what the player has changed
// of it is (`Villager.look`), and lies over it.
import { hashId } from '@/lib/rng';
import type { FigureLook, Villager } from '../types';
import { PALETTE_SWATCHES, type Gender } from './minifigs';

type Look = Omit<FigureLook, 'name'>;

/** What the player can dress a villager in (hud/LooksWindow.tsx): faces and crests of the original's people, which come
 *  in pairs so that a face and a dress go together. Nobody wears one of these of himself. */
export const VILLAGER_LOOKS: { headDonor: string; bodyDonor: string; gender: Gender }[] = [
  { headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00', gender: 'male' },
  { headDonor: 'minifiggenericbad00', bodyDonor: 'minifiggenericbad00', gender: 'male' },
  { headDonor: 'minifigjohnmayne00', bodyDonor: 'minifigjohnmayne00', gender: 'male' },
  { headDonor: 'minifigweezil00', bodyDonor: 'minifigweezil00', gender: 'male' },
  { headDonor: 'minifigrichardstrong00', bodyDonor: 'minifigrichardstrong00', gender: 'male' },
  { headDonor: 'minifigqueenleonora00', bodyDonor: 'minifigqueenleonora00', gender: 'female' },
  { headDonor: 'minifigprincessstorm00', bodyDonor: 'minifigprincessstorm00', gender: 'female' },
];

// ---- what they wear of themselves: plain cloth, straw, wool and linen, on the original's figures ----

/** a hat or a hood, the head it sits on, and the colours it comes in */
interface Headgear { headDonor: string; bareHead?: boolean; colours: readonly number[] }

const STRAW = [62, 63, 230], HOODS = [206, 55, 73, 75, 23], HAIR = [75, 73, 231];
const VEILS = [61, 53, 219, 33], LINEN = [150, 34, 230], KERCHIEFS = [23, 206, 73, 53];

/** Shirt and trousers go on the body of one figure, whose head nobody here has beside it, and the gown is the Queen's second
 *  one: so no villager wears a pair of VILLAGER_LOOKS before he has been given it. */
const IN_TROUSERS = 'minifiggilbertbad00', IN_A_GOWN = 'minifigqueenleonora01';

const MEN: readonly Headgear[] = [
  { headDonor: 'minifigjohnmayne00', colours: STRAW },
  { headDonor: 'minifiggenericbad00', colours: HOODS }, // down to the shoulders
  { headDonor: 'minifigrichardstrong00', colours: STRAW },
  { headDonor: 'minifiggenericgood00', bareHead: true, colours: HAIR },
  { headDonor: 'minifigweezil00', colours: HOODS }, // close, and pointed
];
const WOMEN: readonly Headgear[] = [
  { headDonor: 'minifigqueenleonora00', colours: VEILS },
  { headDonor: 'minifigprincessstorm00', bareHead: true, colours: LINEN }, // a coif, tied under the chin...
  { headDonor: 'minifigprincessstorm00', bareHead: true, colours: KERCHIEFS }, // ...or one for Sundays
];

const SHIRTS: readonly (readonly [shirt: number, belt: number, trousers: number])[] = [
  [205, 73, 73], [227, 73, 75], [54, 72, 75], [44, 72, 46], [223, 75, 74], [229, 72, 205], [34, 73, 72], [72, 75, 74],
];
const GOWNS: readonly number[] = [205, 50, 223, 44, 54, 72, 55];

/** bare, as everybody's in the original */
const HANDS = 18;
const inShirt = ([shirt, belt, trousers]: (typeof SHIRTS)[number]) => (
  { bodyDonor: IN_TROUSERS, shirtColor: shirt, armColor: shirt, handColor: HANDS, hipColor: belt, legColor: trousers }
);
/** (a gown has no legs: it hangs from the hips) */
const inGown = (dress: number) => (
  { bodyDonor: IN_A_GOWN, shirtColor: dress, armColor: dress, handColor: HANDS, hipColor: dress, legColor: dress }
);

/** those of their names that are a woman's (data/villagers.ts, data/settlements.ts) */
export const NAMES_OF_WOMEN: ReadonlySet<string> = new Set(['Beda', 'Edda', 'Hilda', 'Wynn', 'Ida', 'Sigrun', 'Brenna', 'Petra', 'Berta', 'Dunna', 'Freda', 'Judith', 'Mildred', 'Tetta', 'Elfrida',
  'Aldith', 'Cateline', 'Denise', 'Ebba', 'Emeline', 'Felise', 'Gilda', 'Lettice', 'Lora', 'Muriel', 'Nesta', 'Olive', 'Yvette', 'Estrild', 'Ingrith',
  'Amice', 'Averil', 'Dowsabel', 'Eadgyth', 'Godiva', 'Golda', 'Hesper', 'Idonea', 'Isolda', 'Kinna', 'Maude', 'Milburga']);

/** those whom one knows from the first day: Alric under his straw hat, and Beda with flour on her veil */
const KNOWN: Readonly<Record<string, Look>> = {
  farmer_alric: { headDonor: MEN[0].headDonor, headgearColor: 62, ...inShirt(SHIRTS[0]) },
  miller_beda: { headDonor: WOMEN[0].headDonor, headgearColor: 33, ...inGown(54) },
};

/** What somebody of the folk wears whom nobody has dressed. Those who come one after the other have numbers that follow
 *  each other, so what each number picks here differs from the last. */
export function folkLook({ id, name }: Pick<Villager, 'id' | 'name'>): Look {
  if (KNOWN[id]) return KNOWN[id];
  const n = hashId(id), pick = <T>(from: readonly T[]): T => from[n % from.length];
  const woman = NAMES_OF_WOMEN.has(name), { colours, ...on } = pick(woman ? WOMEN : MEN);
  return { ...on, headgearColor: pick(colours), ...(woman ? inGown(pick(GOWNS)) : inShirt(pick(SHIRTS))) };
}

/** What they wore until the folk had clothes of their own (December 2026). Whoever was given a face and a dress by hand has
 *  only those saved, and the colours of his arms and legs were these: he keeps them. */
function formerLook(id: string): Look {
  const n = hashId(id), swatch = (k: number) => PALETTE_SWATCHES[k % PALETTE_SWATCHES.length];
  const { headDonor, bodyDonor } = VILLAGER_LOOKS[n % VILLAGER_LOOKS.length];
  return { headDonor, bodyDonor, armColor: swatch(n), handColor: HANDS, legColor: swatch(n + 7), hipColor: swatch(n + 11) };
}

/** How a villager looks: as one of the folk, with whatever the player has changed of it. */
export function villagerConfig({ id, name, look }: Villager): FigureLook {
  const dressed = look?.headDonor !== undefined || look?.bodyDonor !== undefined;
  return { name, ...(dressed ? formerLook(id) : folkLook({ id, name })), ...look };
}
