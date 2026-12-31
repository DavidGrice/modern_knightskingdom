// Who the pieces of the living chessboard are: thirty-two people of the kingdom, dressed up, and which of them is what. White
// is in the King's colours and black in Cedric's, and each kind of piece is known from afar by what it has on its head, holds
// or sits on, the same on both sides.
import type { FightWeapon } from '../combat/fightClips';
import { originalLook } from '../data/minifigs';
import type { FigureLook } from '../types';
import type { Kind, Side } from './position';

/** how somebody is dressed up */
export interface Dress {
  look: FigureLook;
  arms: { weapon: FightWeapon | 'lance'; shield: boolean };
  /** the horse they sit on (lib/horses.ts) */
  horse?: string;
  /** they stand in a little tower, and carry it with them */
  tower?: true;
}

const KNIGHTLY = 'minifigrichardstrong00', PLUMED = 'minifiggenericgood00', HOODED = 'minifiggenericbad00', QUEENLY = 'minifigqueenleonora00', IN_A_GOWN = 'minifigqueenleonora01';
const NOTHING = { weapon: 'fists', shield: false } as const;

/** Everybody's costume. The queen's hat is as tall as a king's crown is bright; the bishops shoot, the knights ride. */
export const DRESSES: Readonly<Record<Side, Readonly<Record<Kind, Dress>>>> = {
  white: {
    king: { look: originalLook('the white king', 'minifigkingleo00'), arms: { weapon: 'greatsword', shield: false } },
    queen: { look: { name: 'the white queen', headDonor: QUEENLY, bodyDonor: IN_A_GOWN, headgearColor: 150, shirtColor: 26, armColor: 150, hipColor: 26, legColor: 26 }, arms: NOTHING },
    bishop: {
      look: { name: 'a white bishop', headDonor: 'minifigjohnmayne00', bodyDonor: 'minifigjohnmayne00', headgearColor: 26, armColor: 26, hipColor: 38, legColor: 150 },
      arms: { weapon: 'longbow', shield: false },
    },
    knight: { look: { name: 'a white knight', headDonor: KNIGHTLY, bodyDonor: KNIGHTLY, armColor: 26, legColor: 26 }, arms: { weapon: 'lance', shield: true }, horse: 'l7339211' },
    rook: { look: { name: 'a white tower', headDonor: PLUMED, bodyDonor: PLUMED, armColor: 26, legColor: 150 }, arms: NOTHING, tower: true },
    pawn: { look: { name: 'a white pawn', headDonor: PLUMED, bodyDonor: PLUMED, armColor: 26, hipColor: 26, legColor: 150 }, arms: { weapon: 'spear', shield: false } },
  },
  black: {
    king: { look: originalLook('the black king', 'minifigcedricbull00'), arms: { weapon: 'greatsword', shield: false } },
    queen: {
      look: { name: 'the black queen', headDonor: QUEENLY, bodyDonor: IN_A_GOWN, shirtColor: 22, armColor: 38, hipColor: 38, legColor: 38 },
      arms: NOTHING,
    },
    bishop: { look: originalLook('a black bishop', 'minifigweezil00'), arms: { weapon: 'crossbow', shield: false } },
    knight: { look: originalLook('a black knight', 'minifiggilbertbad00'), arms: { weapon: 'lance', shield: true }, horse: 'l7339231' },
    rook: { look: originalLook('a black tower', HOODED), arms: NOTHING, tower: true },
    pawn: { look: { name: 'a black pawn', headDonor: HOODED, bodyDonor: HOODED, armColor: 22, hipColor: 38, legColor: 38 }, arms: { weapon: 'axe', shield: false } },
  },
};

/** What they are called at home, by the square they start from: those of the files a to h, first the back rank and then the
 *  pawns before it. */
const NAMES: Readonly<Record<Side, readonly string[]>> = {
  white: [
    'Big Barnaby', 'Merrick', 'Tall Alwin', 'Rosamund', 'Humphrey', 'Small Alwin', 'Cuthbert', 'Little Barnaby',
    'Noll', 'Hodge', 'Wilkin', 'Drew', 'Jory', 'Ellis', 'Rafe', 'Tibbot',
  ],
  black: [
    'Stout Osric', 'Radulf', 'Crispin', 'Morwenna', 'Leofric', 'Quentin', 'Randal', 'Thin Osric',
    'Hick', 'Clem', 'Simkin', 'Watkin', 'Hal', 'Dobbin', 'Jem', 'Pip',
  ],
};
/** the name of a man of the match ("white e2") */
export function nameOfPiece(who: string): string {
  const [side, square] = who.split(' ') as [Side, string], file = square.charCodeAt(0) - 97, back = square[1] === '1' || square[1] === '8';
  return NAMES[side][file + (back ? 0 : 8)];
}
