// Prisoners (types/world.ts's Prisoner): whom one can bind, what they are called and look like, and how many a jail holds. Whom
// the player leads is the one of them who is in no jail yet.
import { memoLast } from '@/lib/memo';
import { captainNo } from '../captains';
import { buildingsIn } from '../byWorld';
import { BUILDABLE_BY_ID, isJail } from '../data/buildables';
import { JAILS } from '../data/jails';
import { KIND_FIGURE, KIND_LABEL, type EnemyKind } from '../data/enemies';
import { pronouns } from '../encounters/people';
import { isBuilt, type FigureLook, type PlacedBuilding, type Prisoner } from '../types';

/** Whom one can bind. Not Gilbert, Cedric and Storm, who have stories of their own, nor bare bones, nor a rider: but a captain on
 *  horseback is thrown from the saddle. */
export const BINDABLE: ReadonlySet<EnemyKind> = new Set(['bandit', 'caster', 'shieldedElite', 'siegeCrew', 'royal', 'captain']);

/** how many a jail of this type has room for, and how many can be crammed into it */
export const placesIn = (type: string): number => BUILDABLE_BY_ID[type]?.jail ?? 0;
export const mostIn = (type: string): number => JAILS[type]?.seen.length ?? 0;

/** the homestead's finished jails */
export const jailsOf = memoLast((buildings: PlacedBuilding[]): PlacedBuilding[] => buildingsIn(buildings, null).filter((b) => isJail(b.type) && isBuilt(b)));

export const ledOne = (prisoners: readonly Prisoner[]): Prisoner | null => prisoners.find(({ jail }) => jail === null) ?? null;

/** who is locked up in this jail */
export const heldIn = ({ id }: Pick<PlacedBuilding, 'id'>, prisoners: readonly Prisoner[]): Prisoner[] => prisoners.filter(({ jail }) => jail === id);
/** how many more are in there than it has room for: they may break out one night (breakout.ts) */
export const tooMany = (jail: Pick<PlacedBuilding, 'id' | 'type'>, prisoners: readonly Prisoner[]): number =>
  Math.max(0, heldIn(jail, prisoners).length - placesIn(jail.type));

/** whether one more goes into this jail at all */
export const takesOneMore = (jail: Pick<PlacedBuilding, 'id' | 'type'>, prisoners: readonly Prisoner[]): boolean =>
  heldIn(jail, prisoners).length < mostIn(jail.type);

const IN_WORDS = ['nobody', 'one', 'two', 'three', 'four', 'five'];
/** what whoever locks up one more should know, if they will be too many; nothing otherwise */
export function warningOf(jail: Pick<PlacedBuilding, 'id' | 'type'>, held: number): string {
  const places = placesIn(jail.type);
  return held > places ? ` It holds ${IN_WORDS[places] ?? places}. One night they may break out.` : '';
}

const NAMES = {
  men: ['Wymond', 'Egbert', 'Fitch', 'Noll', 'Kenelm', 'Mungo', 'Alard', 'Rafe', 'Hodge', 'Jocelin', 'Crispin', 'Ned'],
  women: ['Clemence', 'Idony', 'Beatrix', 'Oriel', 'Philippa', 'Thea'],
};
/** (the hedge witch is the one woman among those of a kind; a captain is who they are) */
const isWoman = ({ kind, band, captain }: Pick<Prisoner, 'kind' | 'band' | 'captain'>): boolean =>
  (band && captain ? !!captainNo(band, captain)?.woman : kind === 'caster');

/** what somebody turns out to be called who was one of many until now: none of the names that are `known` already, for they may come
 *  to live with whoever has them */
export function nameFor(kind: EnemyKind, known: readonly string[], day: number): string {
  const names = isWoman({ kind, band: null }) ? NAMES.women : NAMES.men, free = names.filter((name) => !known.includes(name));
  return (free.length ? free : names)[(day * 5 + known.length) % (free.length || names.length)];
}

/** how a sentence tells of them for the first time: "Rafe, a Bandit", but "Captain Ulf Longtooth" */
export const toldOf = ({ name, kind, captain }: Prisoner): string => (captain ? name : `${name} the ${KIND_LABEL[kind]}`);
export const wordsFor = (p: Prisoner) => pronouns({ woman: isWoman(p) });

export function lookOf({ kind, name, band, captain }: Prisoner): FigureLook {
  return (band && captain && captainNo(band, captain)?.look) || { ...KIND_FIGURE[kind], name };
}
