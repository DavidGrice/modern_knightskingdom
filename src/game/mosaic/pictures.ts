// The pictures one fills with loose stones: twenty by twenty places, each asking for one color. Every color of a picture is a
// part of it by its own (the mane, the gate); a finished picture gives its emblem, a plate that fits every skill.
import type { SkillId } from '../types';

export const PICTURE_SIZE = 20;
/** how many stones a whole picture takes */
export const PICTURE_STONES = PICTURE_SIZE * PICTURE_SIZE;

/** whose stones a letter of the art below asks for: green, purple, black, blue, white, red, gold */
const LETTERS: Readonly<Record<string, SkillId>> = {
  v: 'woodcutting', p: 'mining', k: 'smithing', a: 'fishing', w: 'building', r: 'combat', o: 'farming',
};

const ART = {
  lion: [
    'rrrrrrrrrraaaaaaaaaa',
    'rrrrrwrrrwwaaawaaaaa',
    'rrrrrwwrwwwwawwaaaaa',
    'rrrrrwwwwwwwwwwaaaaa',
    'rrrrkworwwwwaowkaaaa',
    'rrkkkwwwwwwwwwwkkkaa',
    'rkkokkkkkkkkkkkkokka',
    'rkoookkooooookkoooka',
    'rkkookooooooookookka',
    'kkkkooooooooooookkkk',
    'kkkookkooooookkookkk',
    'kkkooowkooookwoookkk',
    'kkkooooooooooooookkk',
    'rkkkoooookkoooookkka',
    'kkkkoowwkkkkwwookkkk',
    'rkkkkowwwkkwwwokkkka',
    'rrkkkkwkkwwkkwkkkkaa',
    'rkkkkkokkkkkkokkkkka',
    'rrrkkkkooooookkkkaaa',
    'rrrrrkkkkkkkkkkaaaaa',
  ],
  keep: [
    'ooooaaaaaaaaaaaaaaaa',
    'ooooakrraaaaakrraaaa',
    'oooaakrraaaaakrraaaa',
    'ooaaakaaaaaaakaaaaaa',
    'aaaaarraaaaaarraaaaa',
    'aaaarrrraaaarrrraaaa',
    'apaawwwwaaaawwwwaaaa',
    'appawwwwaaaawwwwaapa',
    'pppawkkwwaawwkkwappp',
    'ppppwkkwwwwwwkkwpppp',
    'ppppwwwwwwwwwwwwpppp',
    'ppppwwwwwwwwwwwwpppp',
    'ppppwwwwwkkwwwwwpppp',
    'ppppwwwwwkkwwwwwpppp',
    'ppvvwwwwwkkwwwwwvvpp',
    'vvvvwwwwwkkwwwwwvvvv',
    'vvvvvvvvvkkvvvvvvvvv',
    'vvvvvvvvvoovvvvvvvvv',
    'vvvvvvvvvooovvvvvvvv',
    'vvvvvvvvvvooovvvvvvv',
  ],
  dragon: [
    'pppppppppppppppppppp',
    'ppwppppppppppppppopp',
    'pppwwpppppppppppoopp',
    'ppppwwvvpppppppppopp',
    'pppvvvvvvvpppppppppp',
    'ppvvvvvokvvvpppppppp',
    'pvvkvvvoovvvvvvppppp',
    'vvvvvvvvvvvvvvkvpppp',
    'vkvvvkvvvvvvvvvvvppr',
    'vvvvvvvvvwvwvwvwpprr',
    'vvkvvvvkrrrrrrrrrrro',
    'vvvvvvvrrrooooooooor',
    'vkvvvkvvwrwrwrrrrrro',
    'vvvvvvvvvvvvvvvpprrr',
    'vvvkvvvvvvvvvvpppprp',
    'pvvvvvkvvvpppppppppp',
    'pvkvvvvvvppppppppppp',
    'vvvvvkvvvppppppppppp',
    'vvkvvvvvvvpppppppppp',
    'vvvvvkvvvvvppppppppp',
  ],
  bull: [
    'rrrrrrrrrrrrrrrrrrrr',
    'rwrrrrrrrrrrrrrrrrwr',
    'rwwrrrrrrrrrrrrrrwwr',
    'rwwwrrkrrrrrrkrrwwwr',
    'rrwwwkkkkkkkkkkwwwrr',
    'rrrwwkkkkkkkkkkwwrrr',
    'rkkkkkkkkkkkkkkkkkkr',
    'kkkkkkkkkwwkkkkkkkkk',
    'rkkkkokkkwwkkkokkkkr',
    'rrrkkkokkwwkkokkkrrr',
    'rrrkkkkkkwwkkkkkkrrr',
    'rrrrkkkkkwwkkkkkrrrr',
    'rrrrkkkkwwwwkkkkrrrr',
    'rrrrkkwwwwwwwwkkrrrr',
    'rrrrkwwwwwwwwwwkrrrr',
    'rrrrkwkkwwwwkkwkrrrr',
    'ppprkwwwoooowwwkrppp',
    'pppprkwwowwowwkrpppp',
    'ppppprkkooookkrppppp',
    'pppppprrkkkkrrpppppp',
  ],
  salmon: [
    'aaaaaaaaaaaaaaaaoooa',
    'aaaaaaaaaaaaaaaooooo',
    'aaaaaaaakkaaaaaooooo',
    'aaaaaaakkkkaaaaaoooa',
    'aaaaakkkkkkkkaaaaaaa',
    'aaakkkkrrrrkkkkaaaaa',
    'aakkkrrrkrrrrkkkaaaa',
    'akkwwrrrrrrkrrrkkaaa',
    'kkwkwwrrrrrrrrkrrkaa',
    'kwwwwwrrrrwwrrrrrkka',
    'wwwwwwwwwwaawwrrrrka',
    'akkwwwwwaaaaaawwrrkk',
    'wwwwwwaaakaaaaaawrkk',
    'awwwwaaaaaaaaaaakkkk',
    'vaaaaaaaaaaaaaakkkkk',
    'vvvaaaaaaaaaaakkkakk',
    'vvvvaaaaaaaaaakkaakk',
    'wwaaawwaaaawwwaaawww',
    'aawwwaawwwwaaawwwaaa',
    'aaaaaaaaaaaaaaaaaaaa',
  ],
} satisfies Record<string, readonly string[]>;
export type PictureId = keyof typeof ART;

export interface Picture {
  id: PictureId;
  name: string;
  short: string;
  /** the skill whose stone each place asks for, row by row */
  places: readonly SkillId[];
  /** its parts, and what each is called: one for every color in it */
  parts: Readonly<Partial<Record<SkillId, string>>>;
}

const picture = (id: PictureId, name: string, short: string, parts: Picture['parts']): Picture => (
  { id, name, short, parts, places: ART[id].join('').split('').map((letter) => LETTERS[letter]) }
);

export const PICTURES: Readonly<Record<PictureId, Picture>> = {
  lion: picture('lion', "King Leo's Lion", 'Lion', { farming: 'The face', smithing: 'The mane', building: 'The crown', combat: 'The red half', fishing: 'The blue half' }),
  keep: picture('keep', 'The Keep on the Hill', 'Keep', { building: 'The walls', smithing: 'The gate', combat: 'Roofs and flags', woodcutting: 'The hill', farming: 'Sun and road', mining: 'The mountains', fishing: 'The sky' }),
  dragon: picture('dragon', 'The Dragon', 'Dragon', { woodcutting: 'The dragon', combat: 'The fire', farming: 'Embers, eye and moon', building: 'Horns and teeth', smithing: 'The scales', mining: 'The night' }),
  bull: picture('bull', "Cedric's Bull", 'Bull', { smithing: 'The bull', combat: 'The field', building: 'Horns and blaze', farming: 'Eyes and ring', mining: 'The dusk' }),
  salmon: picture('salmon', 'The Great Salmon', 'Salmon', { fishing: 'Sky and river', smithing: 'Back and tail', building: 'Belly and waves', combat: 'The flank', farming: 'The sun', woodcutting: 'The bank' }),
};
export const PICTURE_IDS = Object.keys(PICTURES) as PictureId[];

/** the places of a picture that ask for a skill's stones */
export const placesFor = ({ places }: Picture, skill: SkillId): number[] => places.flatMap((of, i) => (of === skill ? [i] : []));

/** Which places of a picture have their stone, as it is kept in a save: a hundred hexadecimal digits, a bit a place, the
 *  first place the highest bit of the first digit; '' for a picture not begun. */
export type Poured = string;

export function pouredFrom(laid: ReadonlySet<number>): Poured {
  if (!laid.size) return '';
  return Array.from({ length: PICTURE_STONES / 4 }, (_, digit) => (
    [0, 1, 2, 3].reduce((bits, i) => bits * 2 + (laid.has(digit * 4 + i) ? 1 : 0), 0).toString(16)
  )).join('');
}

/** (Whatever else a save holds in its place, too much or too little of it, reads as stones that are not there.) */
export function pouredIn(poured: Poured | undefined): Set<number> {
  const laid = new Set<number>();
  for (let digit = 0; digit < Math.min(poured?.length ?? 0, PICTURE_STONES / 4); digit++) {
    const bits = parseInt(poured![digit], 16) || 0;
    for (let i = 0; i < 4; i++) if (bits & (8 >> i)) laid.add(digit * 4 + i);
  }
  return laid;
}
