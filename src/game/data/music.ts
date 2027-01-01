// The game's music: eight pieces, each for a place or a moment. Which one plays when says game/music/score.ts, and lib/music.ts
// plays it. The original has no music, so none of it is the original's.
//
// Which files they are played from stands beside those, in public/music/pieces.json, so that another recording takes no change
// of the code: `{ "home": [{ "file": "home.mp3" }] }`. A piece that is not in it is not there yet: nothing is asked for and
// nothing plays. With more than one take, they take turns.

export type PieceId = 'title' | 'home' | 'night' | 'road' | 'battle' | 'hall' | 'feast' | 'dark';

export interface Take {
  /** its file in public/music */
  file: string;
  /** how loud it is beside the others, if it was recorded louder or softer than they are: 1 is as it is */
  level?: number;
}

export interface Piece {
  name: string;
  /** it begins anew as it ends. The others play once, and then there is quiet for a while (lib/music.ts). */
  again?: true;
  /** It is what one comes in to: it does not wait for the quiet after the last piece to be over. */
  atOnce?: true;
  /** seconds in which it comes in, if not as softly as the others */
  comes?: number;
}

export const PIECES: Record<PieceId, Piece> = {
  title: { name: 'The gates open', again: true, atOnce: true },
  home: { name: 'Home' },
  night: { name: 'Night watch' },
  road: { name: 'The open road' },
  battle: { name: 'To arms', again: true, atOnce: true, comes: 0.6 },
  hall: { name: 'The great hall', atOnce: true },
  feast: { name: 'Feast day', atOnce: true },
  dark: { name: 'The dark below', atOnce: true },
};

export type Takes = Readonly<Partial<Record<PieceId, readonly Take[]>>>;

const MUSIC = '/music/';
export const TAKES_URL = `${MUSIC}pieces.json`;
export const musicUrl = (file: string): string => `${MUSIC}${file}`;

/** what such a file says, without whatever it should not: a slip in it costs a piece and not the game */
export function readTakes(said: unknown): Takes {
  const all = Object.entries(said && typeof said === 'object' ? said : {}).map(([piece, takes]) => [
    piece,
    (Array.isArray(takes) ? takes as Partial<Take>[] : []).filter((take) => typeof take?.file === 'string' && /^[\w-]+\.(mp3|ogg|m4a)$/.test(take.file))
      .map(({ file, level }) => ({ file: file!, ...(typeof level === 'number' && level > 0 && level <= 2 && { level }) })),
  ] as const);
  return Object.fromEntries(all.filter(([piece, takes]) => piece in PIECES && takes.length));
}
