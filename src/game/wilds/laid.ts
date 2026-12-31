// What stands in a wild place (types.ts), for all who want it: worked out once, when somebody first asks, for it takes a moment.
import { memoEach } from '@/lib/memo';
import type { RealmPlace } from '../realm/plan';
import { wildPlace } from '.';
import { wildY } from './land';

export const bricksOf = memoEach((place: RealmPlace) => wildPlace(place)!.bricks((x, z) => wildY(place, x, z)));
export const landmarksOf = memoEach((place: RealmPlace) => wildPlace(place)!.landmarks?.() ?? []);
export const giantsOf = memoEach((place: RealmPlace) => wildPlace(place)!.giants?.((x, z) => wildY(place, x, z)) ?? []);
export const treesOf = memoEach((place: RealmPlace) => {
  const { tall, low } = wildPlace(place)!.trees?.() ?? { tall: [], low: [] }, y = (x: number, z: number) => wildY(place, x, z) - 0.1;
  return { tall: tall.map((tree) => ({ ...tree, y: y(tree.x, tree.z) })), low: low.map((tree) => ({ ...tree, y: y(tree.x, tree.z) })) };
});
export const dressingOf = memoEach((place: RealmPlace) => wildPlace(place)!.dressing?.() ?? []);
