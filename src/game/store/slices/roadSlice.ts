// The store's road slice: whom the player has met on the open road, what the road remembers of them (SaveGame.road), and
// the traveler who comes to live with them. What happens there, and when, is game/encounters/.
import { audio } from '@/lib/audio';
import { bedsAtHome } from '../../beds';
import { homeVillagers, MAX_VILLAGERS } from '../../data/villagers';
import { worldEnv } from '../../env';
import type { Villager } from '../../types';
import { arriveByRoad } from '../../villagerMobs';
import { seq } from '../storeCounters';
import type { GameState } from '../gameStore';
import type { SliceCreator } from './types';

export interface RoadSlice {
  /** they have met whoever this meeting is with: `peaceful` or not */
  roadMet: (meeting: string, peaceful: boolean) => void;
  /** something they did is remembered, with a day: today's, if no other is said; null: it is forgotten */
  roadNote: (note: string, day?: number | null) => void;
  /** a traveler comes to live at the homestead, walking in from (x, z). Whether there was room: a bed of their own, and a
   *  place on the roster. `as`: what the Chronicle has of it */
  takeInTraveler: (name: string, look: Villager['look'], from: { x: number; z: number }, as?: 'newcomer' | 'wonOver') => boolean;
}

/** whether the homestead has a bed for one more, and room for them */
export function roomForOneMore(st: Pick<GameState, 'villagers' | 'buildings'>): boolean {
  const folk = homeVillagers(st.villagers).length;
  return folk < MAX_VILLAGERS && bedsAtHome(st.buildings) > folk;
}

export const createRoadSlice: SliceCreator<RoadSlice> = (set, get) => ({
  roadMet: (meeting, peaceful) => {
    const { road } = get();
    const times = (road.met[meeting]?.times ?? 0) + 1;
    set({
      road: { ...road, met: { ...road.met, [meeting]: { times, day: worldEnv.dayCount } }, calm: peaceful ? road.calm + 1 : 0 },
      dirty: true,
    });
  },

  roadNote: (note, day = worldEnv.dayCount) => {
    const { road } = get();
    const { [note]: _, ...others } = road.notes;
    set({ road: { ...road, notes: day === null ? others : { ...others, [note]: day } }, dirty: true });
  },

  takeInTraveler: (name, look, from, as = 'newcomer') => {
    const st = get();
    if (!roomForOneMore(st)) return false;
    const villager: Villager = { id: `v${seq.villager++}`, name, job: 'idle', look };
    arriveByRoad(villager.id, from.x, from.z);
    set({ villagers: [...st.villagers, villager], dirty: true });
    st.recordEvent(as, name);
    audio.playOnDemand('greeting_villager', 0.5);
    st.notify(`${name} has come to live at your homestead. Give them a job in the roster ({roster}).`, true, 'people');
    return true;
  },
});
