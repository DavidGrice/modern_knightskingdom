// The list of the wild places (types.ts).
import type { RealmPlace } from '../realm/plan';
import { COAST } from './coast/plan';
import { HARBOR } from './harbor/plan';
import { FIELD } from './field/plan';
import { ISLE } from './isle/plan';
import { MOOR } from './moor/plan';
import { WOOD_PLACE } from './wood/plan';
import type { WildPlace } from './types';

const WILDS: Partial<Record<RealmPlace, WildPlace>> = { 'builders-field': FIELD, 'barrow-moor': MOOR, 'hollow-wood': WOOD_PLACE, 'amber-coast': COAST, 'lantern-harbor': HARBOR, 'ember-isle': ISLE };
export const WILD_PLACES = Object.keys(WILDS) as RealmPlace[];
export const wildPlace = (place: string | null | undefined): WildPlace | undefined => (WILDS as Record<string, WildPlace | undefined>)[place ?? ''];
