// How things stand, as far as the road goes by it: which meeting may come (picker.ts), and what people say.
import { isOutlawed } from '../war';
import { rankFromTotalLevel, RANKS, totalSkillLevel } from '../data/ranks';
import { worldEnv } from '../env';
import { hideoutPressure } from '../hideouts';
import { roomForOneMore } from '../store/slices/roadSlice';
import { useGameStore } from '../store/gameStore';
import type { Now } from './types';

/** how one greets somebody at this hour; what they are called comes after it */
export const hail = (): string => (worldEnv.night > 0.5 ? 'A late hour to be out' : worldEnv.time < 0.5 ? 'Good morning' : 'Good day');

export function roadNow(st = useGameStore.getState()): Now {
  const rank = rankFromTotalLevel(totalSkillLevel(st.xp), st.completedQuests, st.cedricCaptures);
  return {
    world: st.destination ?? null,
    day: worldEnv.dayCount,
    night: worldEnv.night,
    rain: worldEnv.rain,
    quests: st.completedQuests,
    gold: st.inventory.gold ?? 0,
    goods: st.inventory,
    rank: RANKS.indexOf(rank),
    title: rank.name,
    name: st.character?.name ?? 'stranger',
    outlawed: isOutlawed(st),
    pressure: hideoutPressure(st.hideouts),
    hideouts: st.hideouts,
    room: roomForOneMore(st),
    road: st.road,
  };
}
