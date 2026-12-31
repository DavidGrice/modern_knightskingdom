// Who and what is marked on a map, over the land itself (land.ts). Whoever knows the game says what there is (game/atlas/marks.ts),
// a style how it looks (skins/skin.ts, `MapStyle`), and components/hud/map/ sets it where it belongs.
import type { MarkName } from './marks';

/** what is drawn as a sign of its own: oneself, people, people at arms on one's side, foes, and where one is to go */
export const MAP_SIGNS = ['you', 'folk', 'ally', 'foe', 'goal'] as const;
export type MapSign = (typeof MAP_SIGNS)[number];

/** what the ring round a map tells of that lies past the map's edge: a foe, the side a raid comes from, the goal, home */
export const BEADS = ['foe', 'raid', 'goal', 'home'] as const;
export type Bead = (typeof BEADS)[number];

/** What is nearer to the middle of a round map than this share of its reach is on it; whatever is farther out is past its edge, and
 *  told by the ring if anything tells it. */
export const ON_THE_MAP = 0.96;

/** What has a name on a map that has room for words, what matters most first (each has a hand of its own: the kit's `.ui-name`). */
export const NAMED = ['castle', 'place', 'person', 'land', 'house'] as const;
export interface MapName {
  readonly id: string;
  readonly name: string;
  readonly of: (typeof NAMED)[number];
  readonly x: number;
  readonly z: number;
  /** What it names reaches so far from there, to the east and west and to the north and south (metres): the name stands beside that.
   *  Nought for what is no larger than its pin; left out for a wide stretch of land, in the midst of which the name stands. */
  readonly half?: readonly [number, number];
}

export interface MapMark {
  readonly x: number;
  readonly z: number;
  /** what whoever or whatever is on a pin is called, and how far it reaches if it is larger than that */
  readonly called?: Pick<MapName, 'name' | 'of' | 'half'>;
  /** a sign, or something known by its own mark: a place or somebody of note on a `pin`, or what can be gathered there (`find`).
   *  Left out for what is told by the ring alone. */
  readonly as?: Exclude<MapSign, 'you'> | { readonly pin: MarkName; readonly hostile?: boolean } | { readonly find: MarkName };
  /** past the edge of the map it is told on the ring */
  readonly bead?: Bead;
  /** how plainly it is to be seen, 0 to 1, if not all: somebody only heard of is faint */
  readonly plain?: number;
  /** how strong the mark is that somebody has set on this foe, 0 to 1 (game/markedFoes.ts) */
  readonly marked?: number;
}
