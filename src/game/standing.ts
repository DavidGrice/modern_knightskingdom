// Whether a building of some kind stands finished in a world: for those that do something for a whole place just by being there.
import { memoLast } from '@/lib/memo';
import { isBuilt, type PlacedBuilding } from './types';

const kinds = memoLast((buildings: readonly PlacedBuilding[]): ReadonlySet<string> => (
  new Set(buildings.flatMap((b) => (isBuilt(b) ? [`${b.type} ${b.world ?? ''}`] : [])))
));
/** `world`: null is home */
export const standsIn = (buildings: readonly PlacedBuilding[], type: string, world: string | null = null): boolean => (
  kinds(buildings).has(`${type} ${world ?? ''}`)
);
