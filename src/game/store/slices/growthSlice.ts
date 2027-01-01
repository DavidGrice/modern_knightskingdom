// The store's slice of how the settlements grow (data/phases.ts, game/growing.ts): what the player brings for it, the building sites, and
// that it has grown.
import { audio } from '@/lib/audio';
import { capital, inSentence } from '@/lib/words';
import { GONE, grows, PHASES, tourneyOn } from '../../data/phases';
import { WORLD_DESTINATION_BY_ID } from '../../data/worlds';
import { onDayRollover } from '../../dayRollover';
import { worldEnv } from '../../env';
import { isFree } from '../../garrisons';
import { isBuilt, type ItemId, type PlacedBuilding } from '../../types';
import { withoutBuildings } from '../../buildingRecords';
import { seq } from '../storeCounters';
import type { SliceCreator } from './types';

/** a piece to be built, and how high the ground is there */
type Lot = Pick<PlacedBuilding, 'type' | 'x' | 'z' | 'rot'> & { y: number };

export interface GrowthSlice {
  /** the player pays for the next phase of a settlement (whether it can grow says game/growing.ts's canGrow, asked before) */
  growSettlement: (world: string) => void;
  /** What is built for its phases up to `tier` is set out: a camp stands at once, all else as building sites. Told once for each phase. */
  setOutTown: (world: string, lots: readonly Lot[], tier: number) => void;
  /** Whether all that a settlement was building stands (or was taken away) is looked at: it has grown then. */
  hasItGrown: (world: string) => void;
  /** raiders have taken it: some of its walls of stone are breached... */
  breakTown: (world: string) => void;
  /** ...and once it is the player's again these are building sites, finished as all others of the place are */
  mendTown: (world: string) => void;
}

/** the walls that can be broken, and how: into one of the original's that is breached, and one in ruins, by turns */
const BREAKS: ReadonlySet<string> = new Set(['mc005', 'mc006', 'mc008']), BROKEN = ['mc009', 'mc010'], SO_MANY = 4;

const nameOf = (world: string) => inSentence(WORLD_DESTINATION_BY_ID[world]?.name ?? 'the settlement');

export const createGrowthSlice: SliceCreator<GrowthSlice> = (set, get) => {
  // whatever is not finished by midnight goes up overnight, wherever the player is, unless raiders are there
  onDayRollover((day) => {
    const st = get();
    if (!st.character) return;
    for (const [world, s] of Object.entries(st.settlements)) {
      if (!isFree(s)) continue;
      if (tourneyOn(world, s, day)) {
        st.recordEvent('tourney', nameOf(world));
        if (world !== st.destination) st.sendRaven({ kind: 'tourney', world });
      }
      // (what raiders had broken is mended with the rest)
      const sites = new Set([...(s.growing && day > s.growing.day ? s.growing.sites ?? [] : []), ...Object.keys(s.broken ?? {})]);
      if (!sites.size) continue;
      if (s.broken) {
        get().mendTown(world);
        const { broken: _, ...whole } = get().settlements[world];
        set({ settlements: { ...get().settlements, [world]: whole } });
      }
      set({ buildings: get().buildings.map((b) => (sites.has(b.id) && !isBuilt(b) ? { ...b, built: 1 } : b)), dirty: true });
      get().hasItGrown(world);
    }
  });

  return {
    growSettlement: (world) => {
      const st = get(), s = st.settlements[world], to = (s?.growthTier ?? 0) + 1, phase = PHASES[to];
      if (!s || !phase || s.growing || !isFree(s) || !grows(world) || !st.canAfford(phase.needs.goods)) return;
      st.addItems(Object.fromEntries(Object.entries(phase.needs.goods).map(([id, n]) => [id, -n!])) as Partial<Record<ItemId, number>>);
      set({ settlements: { ...get().settlements, [world]: { ...s, growing: { to, day: worldEnv.dayCount } } }, dirty: true });
      audio.play('brick_link', 0.8);
      st.notify(`They begin to build. By tomorrow ${nameOf(world)} is ${phase.name}. You can help with your hammer.`, true, 'hammer');
    },

    setOutTown: (world, lots, tier) => {
      const st = get(), s = st.settlements[world];
      if (!s) return;
      const sites = lots.map((lot): PlacedBuilding => ({ id: `b${seq.build++}`, ...lot, built: tier ? 0 : 1, world, gift: true }));
      const goes = Object.entries(GONE).flatMap(([at, types]) => (Number(at) <= tier && Number(at) > (s.laid ?? -1) ? types : []));
      const old = st.buildings.filter((b) => b.world === world && b.gift && goes.includes(b.type)).map(({ id }) => id);
      const growing = tier && sites.length ? { to: s.growing?.to ?? tier, day: s.growing?.day ?? worldEnv.dayCount, sites: sites.map(({ id }) => id) } : s.growing && { ...s.growing, sites: [] };
      const { growing: _, ...rest } = s;
      set({
        ...withoutBuildings(st, old),
        settlements: { ...st.settlements, [world]: { ...rest, laid: tier, ...(growing && { growing }) } },
        dirty: true,
      });
      set({ buildings: [...get().buildings, ...sites] });
      get().hasItGrown(world);
    },

    breakTown: (world) => {
      const st = get(), s = st.settlements[world], walls = st.buildings.filter((b) => b.world === world && b.gift && isBuilt(b) && BREAKS.has(b.type));
      if (!s || !walls.length) return;
      // (not side by side: one out of every so many)
      const every = Math.max(1, Math.floor(walls.length / SO_MANY)), broken = Object.fromEntries(walls.filter((_, i) => i % every === 0).slice(0, SO_MANY).map(({ id, type }) => [id, type]));
      const turns = Object.keys(broken);
      set({
        buildings: st.buildings.map((b) => (broken[b.id] ? { ...b, type: BROKEN[turns.indexOf(b.id) % BROKEN.length] } : b)),
        settlements: { ...st.settlements, [world]: { ...s, broken: { ...broken, ...s.broken } } }, dirty: true,
      });
    },

    mendTown: (world) => {
      const { buildings, settlements } = get(), broken = settlements[world]?.broken;
      if (broken) set({ buildings: buildings.map((b) => (broken[b.id] && BROKEN.includes(b.type) ? { ...b, type: broken[b.id], built: 0.4 } : b)), dirty: true });
    },

    hasItGrown: (world) => {
      const st = get(), s = st.settlements[world], { sites, to = 0 } = s?.growing ?? {};
      if (!s || !sites) return;
      const its = new Set(sites);
      if (st.buildings.some((b) => its.has(b.id) && !isBuilt(b))) return;
      const { growing: _, ...rest } = s, name = nameOf(world);
      set({ settlements: { ...st.settlements, [world]: { ...rest, growthTier: Math.max(s.growthTier ?? 0, to), fetched: s.fetched ?? worldEnv.dayCount } }, dirty: true });
      st.recordEvent('grown', name, to);
      st.addXp('building', 40 * to);
      audio.play('treasure', 0.8);
      if (st.destination === world) st.notify(`${capital(name)} is ${PHASES[to].name} now!`, true, 'keep');
      else st.sendRaven({ kind: 'grown', world, name: PHASES[to].name });
    },
  };
};
