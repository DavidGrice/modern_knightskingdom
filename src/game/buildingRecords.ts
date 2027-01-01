// What the game keeps of a placed building outside its own entry in `buildings`: the hit points it has left, whether its
// gate stands open, what grows in its bed, and the defender posted on it. All of it is filed under the building's id —
// and a load hands ids out again from the highest one saved (sessionSlice.ts), so what a building left behind when it
// went became the next one's: a new wall stood battered, a new gate shut, a new plot half grown, a new tower guarded.
//
// So a building goes by `withoutBuildings`, and everything filed under it goes too. One picked up to be moved has not
// gone: it keeps its records, and has them where it is set down.
import type { PlacedBuilding, Villager } from './types';
import { stationAt } from './data/stations';
import { MERCHANT_CAMP_STATION } from './data/trade';

export interface BuildingRecords {
  buildings: PlacedBuilding[];
  buildingHp: Record<string, number>;
  gateOpen: Record<string, boolean>;
  plots: Record<string, number>;
  villagers: Villager[];
}

/** the building a defender is posted on — not a socket of the keep (`keep:<socket>`), nor the merchant's camp */
function postOf(v: Villager): string | null {
  return v.stationId && !v.stationId.startsWith('keep:') && v.stationId !== MERCHANT_CAMP_STATION ? stationAt(v.stationId).building : null;
}

/** `record` less its entries for the buildings `gone`; the record itself when it has none, so nothing reading it wakes */
function without<T>(record: Record<string, T>, gone: (id: string) => boolean): Record<string, T> {
  const kept = Object.entries(record).filter(([id]) => !gone(id));
  return kept.length === Object.keys(record).length ? record : Object.fromEntries(kept);
}

function forget(st: BuildingRecords, gone: (id: string) => boolean): Omit<BuildingRecords, 'buildings'> {
  const relieved = (v: Villager) => {
    const post = postOf(v);
    return post !== null && gone(post);
  };
  return {
    buildingHp: without(st.buildingHp, gone),
    gateOpen: without(st.gateOpen, gone),
    plots: without(st.plots, gone),
    villagers: st.villagers.some(relieved)
      ? st.villagers.map((v) => (relieved(v) ? { ...v, stationId: null } : v))
      : st.villagers,
  };
}

/** the state patch that takes the buildings `gone` out of the game, with everything filed under them: a defender posted
 *  on one goes back to patrolling */
export function withoutBuildings(st: BuildingRecords, gone: Iterable<string>): BuildingRecords {
  const ids = new Set(gone);
  return { buildings: st.buildings.filter((b) => !ids.has(b.id)), ...forget(st, (id) => ids.has(id)) };
}

/** The records of a loaded game, less any of a building it does not have. A save written before buildings took theirs
 *  with them can hold some. */
export function withoutOrphans(st: BuildingRecords): Omit<BuildingRecords, 'buildings'> {
  const ids = new Set(st.buildings.map((b) => b.id));
  return forget(st, (id) => !ids.has(id));
}
