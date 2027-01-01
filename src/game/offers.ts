// What a place offers whoever comes to it: its ground, to claim it for the kingdom, and then, at a challenge ground, its trial; and
// the fire at home a feast (feast/feast.ts).
// One offer at a time. The HUD names it beside its key (components/hud/Offer.tsx); held for a moment, that key takes it up
// (hotkeys.ts, and for a pad components/fps/GamepadMenuController.tsx), or on a touch screen a tap on the words.
//
// Both were buttons in the middle of the view before, which nobody could press who was playing: the pointer is locked then.
import type { MarkName } from '@/lib/marks';
import { inSentence } from '@/lib/words';
import { assaultState } from './assault';
import { battle } from './battleGoal';
import { castleSiegeAt } from './castleState';
import { HIDEOUT_AT, hideoutSpot, SITE_HALF } from './data/hideouts';
import { isOwnPlace, WORLD_DESTINATION_BY_ID } from './data/worlds';
import { feastOffer } from './feast/feast';
import { getMountedRegion, sampleTemplateGroundY, visitedValley } from './ground';
import { inPlay } from './inPlay';
import { playerState } from './playerState';
import { siegeState } from './siegeCamp';
import { roomFor, topUnder, within } from './solidGeometry';
import { solidsIn, standingSolids } from './solids';
import { useGameStore, type GameState } from './store/gameStore';
import { joustNow } from './tilt/now';
import { TRIALS, startTrial, trialOf, trialRunning } from './trials';

export interface Offer {
  mark: MarkName;
  words: string;
  /** what comes of taking it up, in smaller words */
  more: string;
  accept: () => void;
}

/** grounds that are nobody's to claim: the Crypt is another at every visit, the arena is no place to build, and the gardens are
 *  the Queen's */
const isNobodys = (at: string): boolean => at === 'dungeon' || at === 'arena' || isOwnPlace(at);

/** Whether people could live where the player stands: down in the valley. One may walk all over the mountains round it, but
 *  neither settlers nor those who come to rob them find a way up there, and a plot would not stay there (claims.ts). A
 *  challenge ground has no valley, and will do anywhere. But nowhere is it to be on, in or under what stands there already: the
 *  plot of whoever claimed the hall of a castle would lie on the grass beneath it. Nor on the ground of an outlaw band, where
 *  their walls stand or will. */
const couldLiveHere = (at: string): boolean => {
  const { x, z } = playerState;
  const outlaws = HIDEOUT_AT[at] && hideoutSpot(HIDEOUT_AT[at]);
  if (outlaws && Math.max(Math.abs(x - outlaws.x), Math.abs(z - outlaws.z)) < SITE_HALF) return false;
  return (visitedValley(at)?.holds(x, z) ?? true) && topUnder(solidsIn(at), x, z, 0, Infinity) === -Infinity;
};

/** whether somebody on horseback has room at a spot of `at` (metres): a marker or a ring of a trial stands there, or one rides that way */
const RIDER = { r: 1.2, low: 0.3, high: 2.6 };
const isFreeAt = (at: string, x: number, z: number): boolean => roomFor(within(solidsIn(at), x, z, 2 * RIDER.r), standingSolids(at), x, z, RIDER);

/** whether they are at a fight for this place: at the siege of a stronghold, of the castle, in an assault or in the field */
const isFoughtFor = (at: string): boolean => !!castleSiegeAt(at) || !!battle.now || siegeState.on?.destination === at || assaultState.on?.world === at;

/** what is offered to the player where they are, or null */
export function offerOf(st: Pick<GameState, 'destination' | 'claimedWorlds' | 'claimWorld' | 'notify' | 'buildings' | 'chronicle' | 'inventory' | 'interior' | 'ceremony'>): Offer | null {
  const at = st.destination;
  if (joustNow() || st.ceremony) return null; // (nothing else may come of a key pressed in the lists, or before the King)
  if (!at) return feastOffer(st);
  if (isNobodys(at) || isFoughtFor(at)) return null; // (nor does anybody lay out a plot in the middle of a battle)
  if (!st.claimedWorlds[at]) {
    // (its ground comes some frames after the player does: a plot laid out before that would lie at the wrong height)
    return getMountedRegion() !== at || !couldLiveHere(at) ? null : {
      mark: 'flag',
      // (the plot is laid out round the player, wherever they are when they claim it)
      words: `Claim ${inSentence(WORLD_DESTINATION_BY_ID[at]?.name ?? 'this land')}`,
      more: 'You get a plot to build on, right where you stand',
      accept: () => st.claimWorld(at, playerState.x, playerState.z, sampleTemplateGroundY(playerState.x, playerState.z)),
    };
  }
  const trial = trialOf(at);
  if (!trial || trialRunning(at)) return null;
  const { mark, words, more } = TRIALS[trial];
  return {
    mark, words, more,
    accept: () => {
      const word = startTrial(at, (x, z) => isFreeAt(at, x, z));
      if (word) st.notify(word, true);
    },
  };
}

/** How long the key is held. A claim cannot be given back and a trial runs against the clock at once: neither is to come of a
 *  slip of the finger, or of B pressed once too often on the way out of a window. */
export const HOLD_MS = 600;
let since: number | null = null;
let ripe: ReturnType<typeof setTimeout> | undefined;

/** what is offered, while the player may take it up */
function offered(): Offer | null {
  const st = useGameStore.getState();
  return inPlay(st) ? offerOf(st) : null;
}

/** The key of offers goes down. Held long enough it takes up what is offered now, and nothing that has come in its place since */
export function holdOffer(): void {
  letOfferGo();
  const words = offered()?.words;
  if (!words) return;
  since = performance.now();
  ripe = setTimeout(() => {
    letOfferGo();
    const now = offered();
    if (now?.words === words) now.accept();
  }, HOLD_MS);
}

/** ...and comes up again, or the window is left */
export function letOfferGo(): void {
  clearTimeout(ripe);
  since = null;
}

/** how far the hold has come, from 0 to 1 (0 while the key is not down) */
export const offerHeld = (): number => (since === null ? 0 : Math.min(1, (performance.now() - since) / HOLD_MS));
