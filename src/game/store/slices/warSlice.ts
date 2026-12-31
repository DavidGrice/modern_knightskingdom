// The store's slice of the war between King Leo and Cedric (game/war.ts): what moves the places, and what is told of it.
import { worldEnv } from '../../env';
import { onDayRollover } from '../../dayRollover';
import { errandById } from '../../data/npcs';
import { nameOfPlace } from '../../garrisons';
import type { WarDeed } from '../../types';
import { ridersOn, sideOf, sway, type Side } from '../../war';
import { sharedActions } from './shared';
import type { SliceCreator } from './types';

export interface WarSlice {
  /** Something has happened that people in a place will not forget: it moves them toward a house, or (`own`) away from both; with
   *  no house named, toward the player's side. */
  swayPlace: (world: string, deed: WarDeed, to?: Side) => void;
  /** The errand in hand cannot be done any more: it is forgotten, and whoever gave it has none of the war's again for a while. */
  missErrand: (words: string) => void;
  /** the player has looked at how the realm stands (the story asks for it once) */
  lookAtRealm: () => void;
}

export const createWarSlice: SliceCreator<WarSlice> = (set, get) => {
  const { bumpQuestCounters, settleHeld } = sharedActions(set, get);
  onDayRollover((day) => {
    const st = get(), riders = st.character && ridersOn(st, day);
    if (riders) st.swayPlace(riders.world, 'riders', riders.to);
    if (st.character) settleHeld();
    const errand = st.sideQuest && errandById(st.sideQuest.npcId, st.sideQuest.questId);
    if (errand?.until !== undefined && errand.until < day) st.missErrand(`You are too late for an errand: "${errand.label}".`);
  });

  return {
    missErrand: (words) => {
      const st = get(), errand = st.sideQuest;
      if (!errand) return;
      set({ sideQuest: null, war: { ...st.war, helped: { ...st.war.helped, [errand.npcId]: worldEnv.dayCount } }, dirty: true });
      st.notify(words, true, 'hours');
    },

    lookAtRealm: () => bumpQuestCounters('event', 'realm', 1),

    swayPlace: (world, deed, to) => {
      const st = get(), it = sway(st, world, to ?? sideOf(st), deed, worldEnv.dayCount);
      if (!it) return;
      set({ war: it.war, dirty: true });
      settleHeld();
      if (!it.turned || deed === 'fell') return; // (that it has fallen is told already)
      const kind = it.turned === 'won' ? 'placeWon' : 'placeLost';
      st.recordEvent(kind, nameOfPlace(world));
      st.sendRaven({ kind, world });
    },
  };
};
