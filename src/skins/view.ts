// How the front door folds in windows of every shape: where the emblem stands, how large the cover is painted, and whether
// the menu stands beside the emblem or under it. Asked by the cover's painters, the knight before it and the screens' own
// stylesheet (as CSS variables and `data-fold`), so that the three always agree.
import type { CoverView } from './skin';

/**
 * wide  the menu on a page at the left, the emblem beside it
 * tall  the name above the emblem, the menu under it: a phone held upright, or very large words
 * low   the name over the emblem at the left, the menu at the right: a phone held sideways
 */
export type Fold = 'wide' | 'tall' | 'low';

export interface DoorShape {
  fold: Fold;
  /** pixels a unit of the cover */
  unit: number;
  view: CoverView;
  /** down to where one sees the knight (units from the top): the window's edge, or the menu's */
  foot: number;
  /** how far down the words over the name begin in a tall fold (pixels) */
  over: number;
}

/** the emblem, half as wide with its rim (units) */
export const EMBLEM = 352;
/** the page at the left, and the least of it where there is no room for its margins; how high a window has to be for the
 *  name and the menu under it; in a tall fold the room over the name, what the name takes, and its menu (all in rem) */
const PAGE = 41.25, SNUG = 33, HIGH = 42;
const OVER = 1.375, NAME = 9.125, MENU = 27;
/** what is round a cover's edge (stitches, a vine) reaches no further in than this, of the breadth of a tall window */
const RIM = .055;
/** the smallest a window may count as (pixels): one that is not laid out yet has no size at all */
const LEAST = 200;

/** `width` and `height` of the window, its `rem`, and how far down a `notch` reaches into it, all in pixels. */
export function doorShape(width: number, height: number, rem: number, notch = 0): DoorShape {
  const across = Math.max(width, LEAST), up = Math.max(height, LEAST);
  const fit = (fold: Fold, unit: number, x: number, y: number, page = 0, foot = up, over = 0): DoorShape =>
    ({ fold, unit, foot: foot / unit, over, view: { w: across / unit, h: up / unit, cx: x / unit, cy: y / unit, page: page / unit } });

  // the emblem 450 units from the right edge, as on a sheet of 1600 x 900, and in the middle of what is beside the page in a
  // very wide window; the page may lie over a little of its rim
  const unit = Math.min(across / 1600, up / 900), page = PAGE * rem;
  const x = Math.min(across - 450 * unit, page + (across - page) * .521), room = x - EMBLEM * .85 * unit;
  if (SNUG * rem <= room && HIGH * rem <= up) return fit('wide', unit, x, up / 2 - 50 * unit, Math.min(page, room));

  if (across > up) return fit('low', up / 900, across * .27, up * .585);

  // what is left between the name and the menu, or a good part of the height if that is more: the emblem stands clear of the
  // name, and the menu may lie over a little of its rim
  const over = Math.max(OVER * rem, across * RIM, notch), head = over + NAME * rem;
  const between = Math.max(up - head - MENU * rem, up * .26);
  const small = Math.min(across / 830, between / (EMBLEM * 1.85));
  return fit('tall', small, across / 2, head + Math.max(EMBLEM * small, between / 2), 0, head + between, over);
}
