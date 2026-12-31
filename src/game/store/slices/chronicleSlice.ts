// The store's chronicle slice: what happens in the realm is written down here, with its day (SaveGame.chronicle).
import { keepsOf, remember } from '../../chronicle';
import { worldEnv } from '../../env';
import type { HappeningKind } from '../../types';
import { sharedActions } from './shared';
import type { SliceCreator } from './types';

export interface ChronicleSlice {
  /** Something has happened that will be told: one call where it is settled. `name` is who did it, what fell or where it
   *  was, as it stands within a sentence ("the Reed Wolves"), and `count` how many pieces fell. */
  recordEvent: (kind: HappeningKind, name?: string, count?: number) => void;
}

export const createChronicleSlice: SliceCreator<ChronicleSlice> = (set, get) => {
  const { bumpQuestCounters } = sharedActions(set, get);
  return {
    recordEvent: (kind, name, count) => {
      const { chronicle, buildings } = get();
      set({ chronicle: remember(chronicle, { kind, day: worldEnv.dayCount, name, count }, keepsOf(chronicle, buildings)), dirty: true });
      bumpQuestCounters('event', name ? `${kind}:${name}` : kind, 1);
    },
  };
};
