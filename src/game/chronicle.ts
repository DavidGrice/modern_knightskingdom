// What has happened in the player's realm: the list in their save (SaveGame.chronicle), oldest first. The store's
// `recordEvent` writes it, the Chronicle shows it, and whoever talks of the news asks here (`newsIn`). How each kind of
// happening is told, by whomever, is in data/happenings.ts.
import type { Happening } from './types';

/** so many are kept; the oldest go */
export const REMEMBERED = 40;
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
export function remember(list: readonly Happening[], happened: Happening): Happening[] {
  const same = goesWith(list, happened);
  if (same) return list.map((h) => (h === same ? { ...h, count: (h.count ?? 1) + (happened.count ?? 1) } : h));
  return [...list, happened].slice(-REMEMBERED);
}

/** what of it is news today, the last first */
export const newsIn = (list: readonly Happening[], today: number): Happening[] => list.filter((h) => today - h.day <= NEWS_FOR).reverse();
