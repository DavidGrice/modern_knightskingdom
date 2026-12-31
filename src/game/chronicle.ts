// What has happened in the player's realm: the list in their save (SaveGame.chronicle), oldest first. The store's
// `recordEvent` writes it, the Chronicle shows it, and whoever talks of the news asks here (`newsIn`). How each kind of
// happening is told, by whomever, is in data/happenings.ts.
import { standsIn } from './standing';
import type { Happening, PlacedBuilding } from './types';

/** so many are kept, and so many where somebody writes them down in a house for it at home; the oldest go */
export const REMEMBERED = 40, WRITTEN_DOWN = 200;
/** (what was written down while there was such a house is not forgotten without one) */
export const keepsOf = (list: readonly Happening[], buildings: readonly PlacedBuilding[]): number => (
  standsIn(buildings, 'scribes_house') ? WRITTEN_DOWN : Math.min(WRITTEN_DOWN, Math.max(REMEMBERED, list.length))
);
/** what is older than this is no news any more (days) */
const NEWS_FOR = 3;

/** Which entry of the same day what happens again goes with, if any. Pieces that fall one after the other fall together, or forty
 *  of them would be all there is to read after a dragon. And the jousts won against the same man are one entry, whomever else the
 *  player rode against in between. */
const goesWith = (list: readonly Happening[], { kind, day, name }: Happening): Happening | undefined => (
  kind === 'fell' ? list.slice(-1).find((h) => h.kind === kind && h.day === day)
    : kind === 'joust' ? list.find((h) => h.kind === kind && h.day === day && h.name === name) : undefined
);

/** ...with one more */
export function remember(list: readonly Happening[], happened: Happening, most = REMEMBERED): Happening[] {
  const same = goesWith(list, happened);
  if (same) return list.map((h) => (h === same ? { ...h, count: (h.count ?? 1) + (happened.count ?? 1) } : h));
  return [...list, happened].slice(-most);
}

/** what of it is news today, the last first */
export const newsIn = (list: readonly Happening[], today: number): Happening[] => list.filter((h) => today - h.day <= NEWS_FOR).reverse();
