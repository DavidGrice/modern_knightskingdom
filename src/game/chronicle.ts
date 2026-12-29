// What has happened in the player's realm: the list in their save (SaveGame.chronicle), oldest first. The store's
// `recordEvent` writes it, the Chronicle shows it, and whoever talks of the news asks here (`newsIn`). How each kind of
// happening is told, by whomever, is in data/happenings.ts.
import type { Happening } from './types';

/** so many are kept; the oldest go */
export const REMEMBERED = 40;
/** what is older than this is no news any more (days) */
const NEWS_FOR = 3;

/** ...with one more. Pieces that fall one after the other on the same day fall together, or forty of them would be all there
 *  is to read after a dragon. */
export function remember(list: readonly Happening[], happened: Happening): Happening[] {
  const last = list.at(-1);
  if (last && last.kind === 'fell' && happened.kind === 'fell' && last.day === happened.day) {
    return [...list.slice(0, -1), { ...last, count: (last.count ?? 1) + (happened.count ?? 1) }];
  }
  return [...list, happened].slice(-REMEMBERED);
}

/** what of it is news today, the last first */
export const newsIn = (list: readonly Happening[], today: number): Happening[] => list.filter((h) => today - h.day <= NEWS_FOR).reverse();
