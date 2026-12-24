// Minifig donors: extracted OBJ models whose object names carry body-part labels.
// Heads (faces) and torso decals are picked per donor; limbs are recolored via the
// global runtime palette (the "glit0NN" materials index that palette — FORMAT_SPEC §7).
//
// The face/crest picker below is cosmetic only — picking "King Leo"'s face or
// crest doesn't grant any rank; Peasant→Paladin is entirely a function of
// skill XP + quests (see data/ranks.ts) and never reads headDonor/bodyDonor.
// Some crests are earned rather than free: see data/crestUnlocks.ts for the
// account-level (localStorage) unlock rules tied to Deeds and crypt clears.
import type { FigureLook } from '../types';

export type Gender = 'male' | 'female';

interface FaceOption {
  id: string;        // donor id (also used as the assembled headDonor)
  label: string;      // anonymous style name — no title/rank implied
  gender: Gender;
  thumb: string;       // /assets/creator/faces/{id}.png
}

interface CrestOption {
  id: string;        // donor id (also used as the assembled bodyDonor)
  label: string;
  gender: Gender;
  thumb: string;       // /assets/creator/crests/{id}.png
}

// Extracted face/crest decals (scripts/prepare-assets.mjs), one flat texture
// per donor — see that script's texForObject for how the source .obj/.mtl
// map to these specific sprite files. Labels here describe the *design*
// (beard style, expression…), not the donor's in-game identity/rank.
const CREST_BASE = '/assets/creator/crests/';
const FACE_BASE = '/assets/creator/faces/';

export const FACE_OPTIONS: FaceOption[] = [
  { id: 'minifigrichardstrong00', label: 'Square-Jawed', gender: 'male', thumb: `${FACE_BASE}minifigrichardstrong00.png` },
  { id: 'minifigjohnmayne00', label: 'Red Moustache', gender: 'male', thumb: `${FACE_BASE}minifigjohnmayne00.png` },
  { id: 'minifigkingleo00', label: 'Grey Beard', gender: 'male', thumb: `${FACE_BASE}minifigkingleo00.png` },
  { id: 'minifigcedricbull00', label: 'Black Mane', gender: 'male', thumb: `${FACE_BASE}minifigcedricbull00.png` },
  { id: 'minifiggilbertbad00', label: 'Eyepatch', gender: 'male', thumb: `${FACE_BASE}minifiggilbertbad00.png` },
  { id: 'minifigweezil00', label: 'Stubbled', gender: 'male', thumb: `${FACE_BASE}minifigweezil00.png` },
  { id: 'minifigqueenleonora00', label: 'Warm Smile', gender: 'female', thumb: `${FACE_BASE}minifigqueenleonora00.png` },
  { id: 'minifigprincessstorm00', label: 'Fierce', gender: 'female', thumb: `${FACE_BASE}minifigprincessstorm00.png` },
];

/** Where a donor's face picture actually lives.
 *
 *  The cropped `/assets/creator/faces/` sprites only exist for the eight
 *  donors the CREATOR offers (FACE_OPTIONS above) — prepare-assets.mjs never
 *  cut one for `minifiggenericgood00`/`minifiggenericbad00`, and never will:
 *  they aren't creator faces, they're the two generic villager bodies. Any UI
 *  that draws a face for an ARBITRARY donor (the roster's villager appearance
 *  editor, whose pool is VILLAGER_LOOKS and therefore includes both generics)
 *  must ask here rather than string-building the creator path, which 404s on
 *  every render for those two. The fallback is the donor's full-figure
 *  catalogue thumbnail under /assets/minifigs — a file that exists for every
 *  donor in the extraction. */
export function faceThumbFor(donorId: string): string {
  const face = FACE_OPTIONS.find((f) => f.id === donorId);
  return face ? face.thumb : `/assets/minifigs/${donorId}.png`;
}

export const CREST_OPTIONS: CrestOption[] = [
  { id: 'minifigrichardstrong00', label: 'Iron Breastplate', gender: 'male', thumb: `${CREST_BASE}minifigrichardstrong00.png` },
  { id: 'minifigjohnmayne00', label: "Quartermaster's Sash", gender: 'male', thumb: `${CREST_BASE}minifigjohnmayne00.png` },
  { id: 'minifigkingleo00', label: 'Rampant Lion', gender: 'male', thumb: `${CREST_BASE}minifigkingleo00.png` },
  { id: 'minifigcedricbull00', label: 'Bull Sigil', gender: 'male', thumb: `${CREST_BASE}minifigcedricbull00.png` },
  { id: 'minifiggilbertbad00', label: 'Green Collar', gender: 'male', thumb: `${CREST_BASE}minifiggilbertbad00.png` },
  { id: 'minifigweezil00', label: 'Horned Sigil', gender: 'male', thumb: `${CREST_BASE}minifigweezil00.png` },
  { id: 'minifigqueenleonora00', label: 'Blue Gown', gender: 'female', thumb: `${CREST_BASE}minifigqueenleonora00.png` },
  { id: 'minifigprincessstorm00', label: 'Storm Sigil', gender: 'female', thumb: `${CREST_BASE}minifigprincessstorm00.png` },
];

/** The look of one of the original's minifigures, just as the original has it. */
export const originalLook = (name: string, figure: string): FigureLook => ({ name, headDonor: figure, bodyDonor: figure });

/** The colours anybody may pick, by their numbers in the original's palette (/assets/palette.json). It keeps four shades of
 *  each together, from light to dark: 16 to 19 are its yellows, 20 to 23 its reds, and so on. */
export const PALETTE_SWATCHES: number[] = [
  18, 19,                          // yellows (18 is the skin of its people)
  20, 21, 22, 23,                  // reds (its people wear 22)
  24, 25, 26, 27,                  // blues (26)
  28, 29, 30, 31,                  // greens
  32, 33, 34, 35,                  // whites and pale greys
  36, 37, 38,                      // blacks (38)
  150,                             // a white
  40, 44, 48, 52, 56, 60, 64, 68,  // grey, grey-brown, teal, old rose, pink, sand, lime, lavender
];

