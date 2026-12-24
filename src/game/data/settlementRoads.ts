// The ways people keep to at a settlement: from where a traveller arrives to whoever sells the deed there, and to the
// guild's hall. The walking grid (nav/grid.ts) likes them better than the open field, as it does the road at home
// (data/road.ts), and nothing else knows of them.
import { TEMPLATE_ARRIVAL_SPAWN } from './worlds';
import { GUILD_BY_WORLD } from './guilds';
import { NPC_BY_ID } from './npcs';
import { ROAD_HALF_WIDTH } from './road';
import { SETTLEMENTS } from './settlements';

interface Point { x: number; z: number }
interface Segment { x0: number; z0: number; x1: number; z1: number }

const seg = (a: Point, b: Point): Segment => ({ x0: a.x, z0: a.z, x1: b.x, z1: b.z });

function buildPaths(): Record<string, Segment[]> {
  const built: Record<string, Segment[]> = {};
  for (const [destId, site] of Object.entries(SETTLEMENTS)) {
    const from = TEMPLATE_ARRIVAL_SPAWN[destId];
    built[destId] = [seg(from, NPC_BY_ID[site.giver]), seg(from, GUILD_BY_WORLD[destId].hall)];
  }
  return built;
}

// built lazily (not at module scope) so this file's own import of
// worlds.ts/guilds.ts/npcs.ts never forces their evaluation order relative
// to whatever else imports this module first.
let cache: Record<string, Segment[]> | null = null;
const paths = (): Record<string, Segment[]> => cache ?? (cache = buildPaths());

/** Does this destination region have any authored road/path at all? Lets
 *  navgrid.ts's region-null gate generalize to "no data for this region"
 *  instead of "any non-home region" without importing this file's shape. */
export function hasSettlementRoad(region: string): boolean {
  return region in paths();
}

/** True within ROAD_HALF_WIDTH of one of this settlement's path segments —
 *  the same printed-carriageway-width convention road.ts's own onRoad()
 *  uses at home. */
export function onSettlementRoad(region: string, x: number, z: number): boolean {
  const segs = paths()[region];
  if (!segs) return false;
  for (const s of segs) {
    const dx = s.x1 - s.x0, dz = s.z1 - s.z0;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / len2)) : 0;
    if (Math.hypot(x - (s.x0 + t * dx), z - (s.z0 + t * dz)) <= ROAD_HALF_WIDTH) return true;
  }
  return false;
}
