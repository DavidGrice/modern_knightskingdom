// The store's slice of the war between King Leo and Cedric (game/war.ts): what moves the places, and what is told of it.
import { worldEnv } from '../../env';
import { onDayRollover } from '../../dayRollover';
import { audio } from '@/lib/audio';
import { ENDINGS, ENDS_AS } from '../../data/endings';
import { LEANS } from '../../data/war';
import { CEDRIC_WORLD } from '../../data/world';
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
  /** The Rival Castle is the player's: one of their settlements from now on, with its land at `plot`. */
  takeCastle: (plot: { x: number; y: number; z: number }) => void;
  /** The last battle is won for that side, and with it the war. */
  endWar: (as: Side) => void;
  /** the player has read what has become of the realm */
  readEpilogue: () => void;
  /** something that the story asks to be so may be so now (war.ts's HELD) */
  settleStory: () => void;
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

    takeCastle: ({ x, y, z }) => {
      const st = get(), day = worldEnv.dayCount, now = Date.now();
      if (st.war.castle !== undefined) return;
      st.claimWorld(CEDRIC_WORLD, x, z, y);
      set({
        war: { ...get().war, castle: day },
        // (it earns what a settlement does that has grown three times)
        settlements: { ...st.settlements, [CEDRIC_WORLD]: { since: now, lastCollectedAt: now, raidedOn: day, growthTier: 3 } },
        dirty: true,
      });
      st.addItems({ gold: 250 }, 'grant');
      st.addXp('combat', 200);
      st.recordEvent('castleTaken');
      audio.play('treasure', 1);
      st.notify('The Rival Castle is yours! It pays you gold from now on, like a settlement, and you can send guards there. +250 gold.', true, 'keep');
      // (his own men got him out while the player was busy here: he is needed for the last battle)
      if (st.defeatedCedric && st.alliance !== 'cedric') st.freeCedric();
      settleHeld();
    },

    endWar: (as) => {
      const st = get(), day = worldEnv.dayCount;
      if (st.war.ending) return;
      if (as !== 'cedric' && !st.defeatedCedric) st.markCedricDefeated();
      const lean = as === 'leo' ? 100 : as === 'cedric' ? -100 : 0;
      set({ war: { ...get().war, leans: Object.fromEntries(Object.keys(LEANS).map((world) => [world, lean])), ending: { as: ENDS_AS[as], day } }, dirty: true });
      st.addItems({ gold: 500 }, 'grant');
      st.addXp('combat', 300);
      st.recordEvent('warWon');
      settleHeld();
      if (as === 'leo') return st.bestowTitle(ENDINGS.crown.title, 'The war is over, and King Leo thanks you before the whole realm');
      audio.play('horn', 1);
      audio.play('treasure', 1);
      st.notify(`The war is over! You are now the ${ENDINGS[ENDS_AS[as]].title}!`, true, 'crown');
    },

    readEpilogue: () => {
      const { war } = get();
      if (war.ending) set({ war: { ...war, ending: { ...war.ending, told: true } }, dirty: true });
    },

    settleStory: settleHeld,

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
