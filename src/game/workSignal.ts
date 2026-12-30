import { exposeDebug } from '@/lib/debugHooks';

// PHASE_2_NAVIGATION_AND_GATHERING.md §4 (phase 5, iteration 5.8a) — the AI's
// real presence, published for tickVillagers to trust instead of its own
// hand-rolled proximity heuristic. A standalone leaf module (no store
// import), per the carts.ts/difficulty.ts pattern — src/ai/actions/gather.ts
// and haul.ts (the writers) and store/slices/villagerSlice.ts's villagerAtWork() (the reader)
// can both depend on it without a circular import either direction.
//
// `active` is deliberately narrower than "this agent currently has a work
// Activity running" — it's only true once the agent has actually ARRIVED
// (align/perform phase), never during travel. villagerAtWork()'s existing
// heuristic requires real proximity, not just "assigned"; a workSignal that
// went active the instant travel began would be a strictly WEAKER presence
// check than the one it's replacing, not an equivalent one.
interface WorkSignal {
  active: boolean;
  targetId: string | null;
  /** the kind of thing they work at (a tree, a farm bed, the stores), or 'sleep', or SHELTER, SUPPER, TAVERN or FEAST */
  kind: string | null;
}

/** The signal of whoever runs from the rain or waits for its end under a roof (ai/actions/takeShelter.ts). A shower costs
 *  nobody their wages: the trip that pays them goes on by its timer meanwhile (villagerSlice.ts's tickVillagers). */
export const SHELTER = 'shelter';

/** ...and of whoever comes to supper (ai/actions/eatSupper.ts), after the hours they are paid for; its `targetId` is the place
 *  they have there, the seat at a table or the fire (game/tables.ts) */
export const SUPPER = 'supper';
/** ...and of whoever spends the evening in the tavern (ai/actions/goToTavern.ts), which is its `targetId` */
export const TAVERN = 'tavern';
/** ...and of whoever is at a feast (ai/actions/goToFeast.ts), which costs them no wages either */
export const FEAST = 'feast';
/** whether somebody is about something for which nobody takes their wages from them */
export const isPaidMeanwhile = (id: string): boolean => [SHELTER, FEAST].includes(workSignals[id]?.kind ?? '');

/** what the Roster says of whoever has a signal of a kind that is no work */
const NOT_AT_WORK: Record<string, string> = { sleep: 'resting', [SHELTER]: 'out of the rain', [SUPPER]: 'at supper', [TAVERN]: 'at the tavern', [FEAST]: 'at the feast' };
/** What somebody is about just now, in the Roster's words, or null if the AI has nothing for them. */
export function aboutNow(agentId: string): string | null {
  const signal = workSignals[agentId];
  return signal?.active ? NOT_AT_WORK[signal.kind ?? ''] ?? 'at work' : null;
}

export const workSignals: Record<string, WorkSignal> = {};

export function setWorkSignal(agentId: string, signal: WorkSignal): void {
  workSignals[agentId] = signal;
}

export function clearWorkSignal(agentId: string): void {
  delete workSignals[agentId];
}

/** Wired into newGame/loadFromSave alongside targetRegistry.clear() — same
 *  reasoning: a stale entry surviving a reset could, if an agent id were
 *  ever reused, mark a brand-new agent as "at work" on its very first tick. */
export function clearAllWorkSignals(): void {
  for (const k of Object.keys(workSignals)) delete workSignals[k];
}

exposeDebug('__kkwork', { workSignals, setWorkSignal, clearWorkSignal, clearAllWorkSignals });
