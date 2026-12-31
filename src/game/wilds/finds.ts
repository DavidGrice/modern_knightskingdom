// What lies hidden in the wild places, and is found again some days after it was taken (SaveGame.places.taken): each has a name of its
// own in the save, and what it holds goes by the day, so that nobody can choose it by coming back.
import { hashId, mulberry32 } from '@/lib/rng';
import type { ContestId, ItemId, PlacesMemory } from '../types';

export type Goods = Partial<Record<ItemId, number>>;
type Taken = Pick<PlacesMemory, 'taken'>;

/** whether something is there that comes back after so many days */
export const isThere = (key: string, days: number, { taken }: Taken, today: number): boolean => today - (taken[key] ?? -Infinity) >= days;
/** one of these, by the day that it was last taken on */
export const heldBy = <T>(key: string, { taken }: Taken, of: readonly T[]): T => of[Math.floor(mulberry32(hashId(`${key} after day ${taken[key] ?? 'none'}`))() * of.length)];
/** ...and under what name it is kept on which day they last won a contest's prize */
export const prizeKey = (id: ContestId): string => `contest ${id}`;
