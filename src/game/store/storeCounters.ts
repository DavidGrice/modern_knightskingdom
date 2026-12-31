// CLN-07 · the module state the store's actions share across its slices, moved out of gameStore.ts (where each was a
// module-level `let`) so that every slice can reach it: the id counters, and the build view's undo stack and carried
// keep. Not store state: nothing renders from them, and a set() for an id bump would wake every subscriber.
//
// CLN-04 · session-scoped module state. beginSession() (slices/sessionSlice.ts) resets
// `placeHistory` and `carriedKeepExtra` on every session start. The id counters are
// recomputed from the save on a LOAD only and deliberately keep counting across a new
// game (see beginSession).
import type { KeepState } from '../data/keep';

/** the next id of each kind: a notification's, a placed building's (`b…`), a villager's (`v…`), a captured
 *  blueprint's (`bp…`) and a dug waterway's (`w…`) */
export const seq = {
  notif: 1,
  build: 1,
  villager: 1,
  blueprint: 1,
  /** Wave 12 · dug-waterway ids, carried past a loaded save exactly like the
   *  three above. Two live features sharing an id would give React two identical
   *  keys and give `fillWater` two candidates to remove — cheap to prevent, not
   *  cheap to debug. */
  water: 1,
};

/** F-08b · every set() that marks the save dirty, counted (gameStore.ts's createGameStore): markSaved clears the flag
 *  only if none has come since the save it is told of was taken. Never reset — only compared. */
export const saveEdits = { count: 0 };

export const buildUndo: {
  /** buildings placed this session, newest last (undo stack). Wave 9 widened
   *  each entry from one id to a GROUP of ids so a row-fill drag — which lays a
   *  dozen wall segments in a single gesture — undoes as the one action it felt
   *  like. Ordinary single placements push a one-element group; a blueprint's
   *  stamp is one group too, as large as it may be. */
  placeHistory: string[][];
  /** J51 · the keep's own parts/built/hp while its foundation is being carried
   *  (movingBuilding only has room for a plain PlacedBuilding's own fields) —
   *  set by pickupKeep, consumed by cancelMove/finishMove, always null
   *  otherwise. Ephemeral like movingBuilding itself: never persisted as it
   *  is — a save taken mid-carry rebuilds the keep from it (persistence.ts's
   *  buildSave). */
  carriedKeepExtra: CarriedKeepExtra | null;
  /** what came down when the piece in the player's hands was picked up from under it: by id, how high it stood. Like the
   *  keep's parts it is only for as long as the piece is carried, and for a save that is taken meanwhile. */
  cameDown: Record<string, number>;
} = { placeHistory: [], carriedKeepExtra: null, cameDown: {} };

/** the part of a KeepState its foundation cannot hold — all of it but where it stands, ruins and gates included (see
 *  buildUndo.carriedKeepExtra; pickupKeep, keepSlice.ts) */
export type CarriedKeepExtra = Omit<KeepState, 'x' | 'z' | 'y' | 'hp'> & { hp: Record<string, number> };
