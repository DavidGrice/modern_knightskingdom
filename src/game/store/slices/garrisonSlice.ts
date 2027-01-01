// The store's slice of what goes on where the player is not: the ravens, the guards who keep watch in the settlements, and what a
// new day brings those (game/garrisons.ts).
import { audio } from '@/lib/audio';
import { worldEnv } from '../../env';
import { onDayRollover } from '../../dayRollover';
import { KEPT, RAVENS, ravenWords } from '../../data/ravens';
import { defenderState } from '../../defenders';
import { garrisonMost, garrisonOf, isFree, nameOfPlace } from '../../garrisons';
import type { NewDay } from '../../garrisonDays';
import { HELP_COSTS, helpFor } from '../../ravenTower';
import { stabledHorses } from '../../riding';
import type { Raven } from '../../types';
import type { SliceCreator } from './types';

/** what a guard learns from a raid that he has helped to beat back without the player */
const LEARNS = 15;

export interface GarrisonSlice {
  /** A raven brings word of something: it can be read again in the lore. `quiet`: the player is told in another way already. */
  sendRaven: (raven: Omit<Raven, 'day' | 'read'>, quiet?: boolean) => void;
  /** the player has all the ravens before them */
  readRavens: () => void;
  /** a raven flies from its tower to fetch help for a settlement that is surrounded (game/ravenTower.ts) */
  sendForHelp: (world: string) => void;
  /** a guard goes to keep watch in a settlement, or (null) comes home */
  postGuard: (villagerId: string, world: string | null) => void;
  /** a day has turned: the caravans that have arrived meanwhile are told of */
  tellOfCaravans: () => void;
  /** ...and what it has brought the settlements is so (garrisonDays.ts) */
  settlementsTurn: (it: NewDay) => void;
}

export const createGarrisonSlice: SliceCreator<GarrisonSlice> = (set, get) => {
  onDayRollover(() => { if (get().character) get().tellOfCaravans(); });

  return {
    sendRaven: (raven, quiet) => {
      const st = get(), one: Raven = { ...raven, day: worldEnv.dayCount }, words = ravenWords(one);
      set({ ravens: [...st.ravens, one].slice(-KEPT), dirty: true });
      if (quiet || !words) return;
      audio.play('falcon', 0.35);
      st.notify(`A raven brings word: ${words}`, !RAVENS[raven.kind].grave, 'raven');
    },

    readRavens: () => {
      const { ravens } = get();
      if (ravens.some(({ read }) => !read)) set({ ravens: ravens.map((r) => (r.read ? r : { ...r, read: true })), dirty: true });
    },

    sendForHelp: (world) => {
      const st = get(), day = worldEnv.dayCount;
      if (helpFor(st, day)?.world !== world || helpFor(st, day)?.not) return;
      st.addItems({ gold: -HELP_COSTS });
      set({ landmarks: { ...get().landmarks, raven: { day, to: world } }, dirty: true });
      audio.play('falcon', 0.6);
      st.notify(`The raven flies for help. Riders will be at ${nameOfPlace(world)} before tomorrow's dawn.`, true, 'raven');
    },

    postGuard: (villagerId, world) => {
      const st = get(), who = st.villagers.find(({ id }) => id === villagerId);
      if (!who || who.job !== 'defender' || (who.garrison ?? null) === world) return;
      if (world && !isFree(st.settlements[world])) return st.notify(`Nobody gets into ${nameOfPlace(world)} as long as the raiders are there. Go there and drive them off.`);
      if (who.garrison && !isFree(st.settlements[who.garrison])) return st.notify(`${who.name} cannot get out of ${nameOfPlace(who.garrison)} as long as the raiders are there.`);
      if (world && garrisonOf(st.villagers, world).length >= garrisonMost(world, st.settlements[world])) return st.notify(`${garrisonMost(world, st.settlements[world])} guards keep watch at ${nameOfPlace(world)} already. There is no room for more.`);
      // (he leaves his post at home, and his horse, to the others)
      const { garrison: _, ...rest } = who;
      delete stabledHorses.assigned[villagerId];
      delete defenderState[villagerId];
      set({ villagers: st.villagers.map((v) => (v === who ? { ...rest, ...(world ? { garrison: world, stationId: null } : {}) } : v)), dirty: true });
      st.notify(world ? `${who.name} keeps watch at ${nameOfPlace(world)} now.` : `${who.name} is home again and keeps watch here.`, true, 'flag');
      st.settleStory();
    },

    tellOfCaravans: () => {
      const st = get(), now = Date.now();
      for (const [route, run] of Object.entries(st.caravans)) {
        if (run.told || now - run.departedAt < run.etaMs) continue;
        set({ caravans: { ...get().caravans, [route]: { ...run, told: true } }, dirty: true });
        st.sendRaven({ kind: 'caravan', world: run.to });
      }
    },

    settlementsTurn: (it) => {
      const st = get();
      set({ settlements: it.settlements, villagers: it.villagers, dirty: true });
      for (const world of it.held) {
        st.recordEvent('settlementWon', nameOfPlace(world));
        st.swayPlace(world, 'held');
        for (const { id } of garrisonOf(it.villagers, world)) st.gainDefenderXp(id, LEARNS);
      }
      for (const world of it.fallen) {
        st.recordEvent('settlementFallen', nameOfPlace(world));
        st.breakTown(world);
        st.swayPlace(world, 'fell', it.settlements[world]?.lost?.house ?? 'own');
      }
      for (const raven of it.ravens) st.sendRaven(raven);
    },
  };
};
