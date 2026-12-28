// The game's clock: milliseconds of PLAY. It stands still while the game is paused and while the tab is out of sight,
// and no frame is worth more to it than MAX_STEP_S — so what is timed by it (a raid to beat back in 100 s, a bow's
// draw, a parry's window, a guard's 45 s on the ground) runs at the pace of the play it belongs to. By the browser's
// clocks, which never stop, a battle was won by pausing it until its time was up, and a race lost the same way.
//
// Whatever is meant to go on without the player, or is written into the save, is told by Date.now() instead: taxes,
// caravans, the market, a settlement's income and the days between its raids, felled trees, the autosave. A moment by
// THIS clock means nothing in the next session.
//
// A leaf: it imports nothing of the game, so all of it may import this. WorldTicker (components/world/WorldTicker.tsx)
// advances it, first thing in every frame, so that everything in a frame reads the same moment.
import { exposeDebug } from '@/lib/debugHooks';

/** The longest a frame can be worth to the world, s. Under 20 frames a second the world slows down, rather than take
 *  steps long enough to walk through a wall; a tab come back to goes on from where it was left. */
export const MAX_STEP_S = 0.05;

/** ms of play. It does not start at 0, so that a moment never set — `attackAt: 0`, say — is long past, not just now. */
let played = 60_000;

export const gameClock = {
  /** this frame's moment, ms of play */
  now: (): number => played,
  /** `dt` s more played */
  advance(dt: number): void { played += dt * 1000; },
};
exposeDebug('__kkclock', gameClock);

/** how many seconds of play are left until a moment by this clock, as one counts them down: 0 once it has come */
export const secondsUntil = (moment: number): number => Math.max(0, Math.ceil((moment - played) / 1000));
