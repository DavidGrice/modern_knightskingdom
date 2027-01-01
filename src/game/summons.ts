// The King's summons: whoever gets a new rank or a title is called before him and stands at his castle at once. Nobody is called away
// from a fight that is lost by leaving it: whoever beat Cedric in the last battle was made a Marshal for it on the spot, and had lost the
// battle by that. The King waits until such a fight is over.
import { majorEventOn, type MajorEvent } from './majorEvents';
import { onSessionReset } from './store/sessionHooks';

/** the fights that are lost by whoever leaves them */
const HELD_ON_THE_SPOT: ReadonlySet<MajorEvent> = new Set<MajorEvent>(['assault', 'siege', 'castleSiege', 'lastBattle']);
/** how often it is looked whether it is over (ms) */
export const LOOKS_EVERY = 250;

/** what the King will do then: one for a rank (the last one reached), and one for a title */
const waiting = new Map<'rank' | 'title', () => void>();
let looks: ReturnType<typeof setInterval> | null = null;

function forget(): void {
  waiting.clear();
  if (looks) clearInterval(looks);
  looks = null;
}
onSessionReset(forget);

const isHeld = (): boolean => { const on = majorEventOn(); return !!on && HELD_ON_THE_SPOT.has(on); };

/** whether the King waits for the player */
export const isSummoned = (): boolean => waiting.size > 0;

/** Has `go` happen as soon as the player can leave: at once, if they are in no such fight. */
export function summon(what: 'rank' | 'title', go: () => void): void {
  if (!isHeld()) return go();
  waiting.set(what, go);
  looks ??= setInterval(() => {
    if (isHeld()) return;
    const all = [...waiting.values()];
    forget();
    for (const one of all) one();
  }, LOOKS_EVERY);
}
