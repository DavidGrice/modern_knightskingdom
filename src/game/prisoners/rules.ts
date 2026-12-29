// Prisoners (types/world.ts's Prisoner): whom one can bind, what they are called and look like, and how many a jail holds. Whom
// the player leads is the one of them who is in no jail yet.
import { memoLast } from '@/lib/memo';
import { captainNo } from '../captains';
import { buildingsIn } from '../byWorld';
import { BUILDABLE_BY_ID, isJail } from '../data/buildables';
import { KIND_FIGURE, KIND_LABEL, type EnemyKind } from '../data/enemies';
import { pronouns } from '../encounters/people';
import { isBuilt, type FigureLook, type PlacedBuilding, type Prisoner } from '../types';

/** Whom one can bind. Not Gilbert, Cedric and Storm, who have stories of their own, nor bare bones, nor a rider: but a captain on
 *  horseback is thrown from the saddle. */
export const BINDABLE: ReadonlySet<EnemyKind> = new Set(['bandit', 'caster', 'shieldedElite', 'siegeCrew', 'royal', 'captain']);

/** how many a jail of this type has room for */
export const placesIn = (type: string): number => BUILDABLE_BY_ID[type]?.jail ?? 0;

/** the homestead's finished jails */
export const jailsOf = memoLast((buildings: PlacedBuilding[]): PlacedBuilding[] => buildingsIn(buildings, null).filter((b) => isJail(b.type) && isBuilt(b)));

export const ledOne = (prisoners: readonly Prisoner[]): Prisoner | null => prisoners.find(({ jail }) => jail === null) ?? null;

/** whether any of these jails has room for one more */
export const hasRoom = (jails: readonly PlacedBuilding[], prisoners: readonly Prisoner[]): boolean =>
  jails.some(({ id, type }) => prisoners.filter(({ jail }) => jail === id).length < placesIn(type));

const NAMES = {
  men: ['Wymond', 'Egbert', 'Fitch', 'Noll', 'Kenelm', 'Mungo', 'Perrin', 'Rafe', 'Hodge', 'Dunstan', 'Crispin', 'Ned'],
  women: ['Clemence', 'Idony', 'Beatrix', 'Oriel', 'Philippa', 'Thea'],
};
/** (the hedge witch is the one woman among those of a kind; a captain is who they are) */
const isWoman = ({ kind, band, captain }: Pick<Prisoner, 'kind' | 'band' | 'captain'>): boolean =>
  (band && captain ? !!captainNo(band, captain)?.woman : kind === 'caster');

/** what somebody turns out to be called who was one of many until now: nobody else who is a prisoner has that name */
export function nameFor(kind: EnemyKind, prisoners: readonly Prisoner[], day: number): string {
  const names = isWoman({ kind, band: null }) ? NAMES.women : NAMES.men, free = names.filter((name) => !prisoners.some((p) => p.name === name));
  return (free.length ? free : names)[(day * 5 + prisoners.length) % (free.length || names.length)];
}

/** how a sentence tells of them for the first time: "Rafe, a Bandit", but "Captain Ulf Longtooth" */
export const toldOf = ({ name, kind, captain }: Prisoner): string => (captain ? name : `${name} the ${KIND_LABEL[kind]}`);
export const wordsFor = (p: Prisoner) => pronouns({ woman: isWoman(p) });

export function lookOf({ kind, name, band, captain }: Prisoner): FigureLook {
  return (band && captain && captainNo(band, captain)?.look) || { ...KIND_FIGURE[kind], name };
}
