// How what one sees over the world while one plays gives way to a smaller window. The fold is worked out here, once, and all
// of it goes by that: which things are there at all is HUD.tsx's to say, where they stand hud.css's.
import { clamp } from '@/lib/math';

/** `wide`: an open window has room between the things at the edges. `close`, the screen of a laptop: it needs the place of
 *  some of them. In the two small ones no more is there than one plays by, and beside an open window nothing but the news:
 *  `low` is a phone held sideways, `tall` one held upright, and each is any window as small. */
export type HudFold = 'wide' | 'close' | 'low' | 'tall';

export interface HudShape {
  fold: HudFold;
  /** `low` or `tall` */
  small: boolean;
  /** how much smaller than they are drawn the portrait, the belt and the banner are (the kit's `--shrink`) */
  shrink: number;
}

/** An open window has its room from this width on. Below `SMALL.across` or `SMALL.up` all is as on a phone. (Everything here
 *  is in rem: larger words fold it as a smaller window does.) */
const WIDE = 97, SMALL = { across: 68, up: 32 };
/** Left of the middle of the lower edge there are the player, a gap and half a belt with everything there is to hang on it:
 *  so much of that shrinks, and so much does not in the style that frames them the widest. */
const SHRINKS = 40.55, STAYS = 10.6;
/** In a small window it is the player and the map that shrink, beside each other at the upper edge: from a tablet, where they
 *  are as large as there is any need, to a phone. */
const TABLET = { across: 60, up: 60, shrink: 0.8 }, PHONE = 0.5;

export function hudShape(across: number, up: number, touch: boolean): HudShape {
  if (touch || across < SMALL.across || up < SMALL.up) {
    const share = Math.min(across / TABLET.across, up / TABLET.up);
    return { fold: across < up ? 'tall' : 'low', small: true, shrink: clamp(share, PHONE, TABLET.shrink) };
  }
  return { fold: across < WIDE ? 'close' : 'wide', small: false, shrink: Math.min(1, (across / 2 - STAYS) / SHRINKS) };
}
