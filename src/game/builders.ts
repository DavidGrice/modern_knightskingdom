// What the builders of a place are at: the sites one after another, in the order in which they were laid out, and with none left what
// a siege has left in ruins on the keep or a stronghold. A ruin is raised again for its whole bill, paid as the work on it starts:
// one that the stores cannot pay for just now is left for later, as long as there is anything else to do.
//
// Where they walk (villagerRoutine.ts) and what goes up while they stand there (store/slices/villagerSlice.ts) both go by this.
import { BUILDABLE_BY_ID } from './data/buildables';
import { KEEP_PART_BY_ID } from './data/keep';
import { buildingBase, rebuildCost } from './repair';
import { ruinsOnSites, siteById } from './sites/sites';
import type { GameState } from './store/gameStore';
import { isBuilt, type PlacedBuilding } from './types';

export type BuildersWork = { x: number; z: number } & ({ building: PlacedBuilding } | { site: string; socket: string });

type Game = Pick<GameState, 'buildings' | 'buildingHp' | 'keep' | 'sites' | 'canAfford'>;

const canPay = (st: Game, cost: Parameters<typeof rebuildCost>[0]): boolean => st.canAfford(rebuildCost(cost));

/** What they are at in `world` (null: the homestead), and where that is; null if nothing waits for them. Where all that waits is ruins
 *  that nobody can pay for, it is the first of them: they stand there, and say what they need. */
export function buildersWork(st: Game, world: string | null): BuildersWork | null {
  let first: BuildersWork | null = null;
  for (const b of st.buildings) {
    if (isBuilt(b) || (b.world ?? null) !== world) continue;
    const work = { x: b.x, z: b.z, building: b };
    if (!b.ruin || b.built || canPay(st, BUILDABLE_BY_ID[buildingBase(b, st.buildingHp[b.id])]?.cost ?? {})) return work;
    first ??= work;
  }
  for (const ruin of ruinsOnSites(st, world)) {
    const { parts, built } = siteById(st, ruin.site)!;
    if (built[ruin.socket] || canPay(st, KEEP_PART_BY_ID[parts[ruin.socket]].cost)) return ruin;
    first ??= ruin;
  }
  return first;
}
