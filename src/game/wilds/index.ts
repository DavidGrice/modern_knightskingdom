// The list of the wild places (types.ts).
import type { RealmPlace } from '../realm/plan';
import { FIELD } from './field/plan';
import { MOOR } from './moor/plan';
import type { WildPlace } from './types';

const WILDS: Partial<Record<RealmPlace, WildPlace>> = { 'builders-field': FIELD, 'barrow-moor': MOOR };
export const WILD_PLACES = Object.keys(WILDS) as RealmPlace[];
export const wildPlace = (place: string | null | undefined): WildPlace | undefined => (WILDS as Record<string, WildPlace | undefined>)[place ?? ''];
