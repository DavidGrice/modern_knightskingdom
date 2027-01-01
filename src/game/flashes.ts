// What flashes up for a moment: the mouth of a cannon, powder that goes off, a spell that breaks on what it meets. Whoever has
// something go off says so here (`flash`), and components/world/Flashes.tsx shows it.
//
// There are few of them at once, whatever goes on, for each lights a great deal of land. And they never follow each other fast: more
// than three flashes in a second can bring on a seizure in somebody with photosensitive epilepsy. So one that comes too soon after
// another is there as fire, and lights the land hardly at all. (Whoever has asked for less movement gets them all dimmer and without
// a start: `sudden` in lib/shining.ts.)
import { gameClock } from './clock';
import { onSessionReset } from './store/sessionHooks';

/** the fire at a cannon's mouth, a shot full of powder that bursts, a charge of it, and a spell */
export type FlashKind = 'muzzle' | 'burst' | 'charge' | 'spell';

/** how long the light of each is there (seconds) */
export const LASTS: Readonly<Record<FlashKind, number>> = { muzzle: 0.2, burst: 0.35, charge: 0.7, spell: 0.25 };
/** ...and all that is to be seen of it: the smoke of a charge drifts away over it */
export const SEEN: Readonly<Record<FlashKind, number>> = { muzzle: 0.3, burst: 0.7, charge: 4, spell: 0.25 };

export interface Flash {
  readonly kind: FlashKind;
  readonly x: number; readonly y: number; readonly z: number;
  /** the world it is in (null: home) */
  readonly world: string | null;
  /** when it went off (ms of play) */
  readonly at: number;
  /** how bright it is: 1, or DIM if it came too soon after another */
  readonly strength: number;
}

/** how many there are of a kind at the most: with one more, the oldest is gone */
export const MOST_FLASHES = 2;
/** the time from one bright one to the next, at the least (ms of play), and how much is left of those between them */
const APART = 400, DIM = 0.12;

let flashes: Flash[] = [], bright = -Infinity;

/** Whether something may light the land up brightly now, 0 to 1: all of it, or hardly any if another has just done so. Whoever asks has
 *  done it by that. (For what is no flash of these: lightning.) */
export function mayFlash(): number {
  const at = gameClock.now(), strength = at - bright < APART ? DIM : 1;
  if (strength === 1) bright = at;
  return strength;
}

/** Something goes off at a spot in `world`. Nobody sees it who is in another. */
export function flash(kind: FlashKind, { x, y, z }: { x: number; y: number; z: number }, world: string | null): void {
  const at = gameClock.now(), strength = mayFlash();
  const same = flashes.filter((one) => one.kind === kind).slice(1 - MOST_FLASHES);
  flashes = [...flashes.filter((one) => one.kind !== kind), ...same, { kind, x, y, z, world, at, strength }];
}

/** seconds since it went off */
export const since = ({ at }: Flash): number => (gameClock.now() - at) / 1000;

/** how much of its light there is, 0 to 1: all of it at once, and then less and less */
export function flashLight(one: Flash): number {
  const left = 1 - since(one) / LASTS[one.kind];
  return left > 0 ? one.strength * left * left : 0;
}

/** those of a kind that there still is something to be seen of in `world`, the oldest first */
export const flashesIn = (world: string | null, kind: FlashKind): Flash[] => flashes.filter((one) => one.kind === kind && one.world === world && since(one) < SEEN[kind]);

onSessionReset(() => { flashes = []; bright = -Infinity; });
