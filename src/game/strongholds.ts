// G-15b · what stands at an outlaw band's hideout, and who keeps it, by the band's strength (game/hideouts.ts):
//
// - scattered (0, or burnt out: G-16a's burntOut leaves it 0) — the cold ring of its fire, and nobody (burnt out, its
//   charred camp about the ring: game/hideoutAssault.ts);
// - 1 and 2 — its camp: the fire lit, tents and gear (components/world/HideoutCamp.tsx), a sentry a strength by the fire;
// - from 3 — its stronghold, a socket site (sites/sites.ts) in `st.sites` laid out to data/stronghold.ts's plan round its
//   camp and turned to face the arrival: at 3 bastions and low walls with the gate's gap open, from 4 turrets,
//   crenellated runs and the gatehouse, shut; its two sentries stand before the gate, and from 4 crossbowmen are posted
//   on its wall-walks — two at 4, either side of the gate, four at 5 (data/stronghold.ts's crossbowPosts).
//
// The stronghold is the band's work, not the player's: raised by the band's growth alone (fortifiedSites, as each day
// turns: store/slices/hideoutSlice.ts's turnHideouts), never offered to him to raise, work, repair or open (the
// interaction finds only the home keep's sockets) — no materials, no XP, no refund. It is saved with the other sites
// because G-16b batters it through damageSitePart. A band beaten back below 3 leaves its walls standing (its men are
// fewer, not its stones): they stand empty of crossbowmen below 4 and of sentries at 0. While the band is 3 or more,
// each dawn its walls stand as its strength calls for — raised to the fortress at 4, and mended: a breach battered in
// them is closed and the gate shut again. A save from before the strongholds gains a band's at its next dawn.
//
// Pure: data in, data out — the store keeps the sites, the directors (directors/campGuards.ts) spawn the men.
import { HIDEOUTS, hideoutSpot, type HideoutSite } from './data/hideouts';
import { TEMPLATE_ARRIVAL_SPAWN } from './data/worlds';
import { KEEP_PART_BY_ID } from './data/keep';
import {
  CRENEL_WALK_Y, FORTRESS_STRENGTH, STRONGHOLD_GATE, STRONGHOLD_STRENGTH, crossbowPosts, strongholdParts,
} from './data/stronghold';
import { siteSocketOutside, siteSocketWorld, siteStands, type SocketSite } from './sites/sites';
import { hideoutOf } from './hideouts';
import type { Hideout } from './types';

/** The quarter turn that faces a band's stronghold — its gate side, its plan's +z — to the side its destination's
 *  arrival lies on: the way a traveller comes to it. */
export function strongholdRot(site: HideoutSite): number {
  const at = hideoutSpot(site);
  const from = TEMPLATE_ARRIVAL_SPAWN[site.destination] ?? at;
  const quarter = Math.round(Math.atan2(from.x - at.x, from.z - at.z) / (Math.PI / 2));
  return (((quarter % 4) + 4) % 4) * (Math.PI / 2);
}

/** G-16a · a point of a band's camp's plan (data/hideouts.ts's CAMP_FIRE, CAMP_PARTS) in the world: turned as the camp is
 *  drawn (HideoutCamp.tsx's group), about the hideout's middle */
export function campPoint(site: HideoutSite, [lx, lz]: readonly [number, number]): { x: number; z: number } {
  const at = hideoutSpot(site), rot = strongholdRot(site);
  return { x: at.x + lx * Math.cos(rot) + lz * Math.sin(rot), z: at.z - lx * Math.sin(rot) + lz * Math.cos(rot) };
}

/** where a band's stronghold stands: round its hideout's middle, on the ground there */
const placeOf = (site: HideoutSite) => ({ ...hideoutSpot(site), y: site.groundY, rot: strongholdRot(site) });

/** a band's stronghold as it stands raised to `level` (3 and up): every piece whole and finished, its gate shut */
export function strongholdSite(site: HideoutSite, level: number): SocketSite {
  const parts = strongholdParts(level);
  return {
    id: site.id, world: site.destination, layout: 'stronghold', ...placeOf(site),
    parts, built: Object.fromEntries(Object.keys(parts).map((s) => [s, 1])),
    ...(parts[STRONGHOLD_GATE] ? { gateOpen: { [STRONGHOLD_GATE]: false } } : {}),
  };
}

/** The sites of a save, each band's stronghold where its hideout lies now: that is written down in data/hideouts.ts, and may
 *  have been moved since. Its walls stay as they were, whole or battered. */
export function strongholdsInPlace(sites: SocketSite[]): SocketSite[] {
  return sites.map((s) => {
    const site = HIDEOUTS.find((h) => h.id === s.id);
    return site ? { ...s, ...placeOf(site) } : s;
  });
}

/** what a stronghold already stands at: 4 with its gatehouse up, else 3 — and 0 for no stronghold */
function levelOf(site: SocketSite | undefined): number {
  return !site ? 0 : site.parts[STRONGHOLD_GATE] ? FORTRESS_STRENGTH : STRONGHOLD_STRENGTH;
}

/** whether two records of a site stand alike: the same place, pieces, work, hurts, ruins and gate */
function standsAlike(a: SocketSite, b: SocketSite): boolean {
  const of = (s: SocketSite) => JSON.stringify([s.x, s.z, s.y, s.rot ?? 0, s.layout, s.parts, s.built, s.hp ?? {}, s.ruined ?? {}, s.gateOpen ?? {}]);
  return of(a) === of(b);
}

/** The sites as a day dawns on the bands: each band of 3 or more with its stronghold standing as its strength — or the
 *  stronghold it has already raised, if that is more — calls for (strongholdSite); one below 3 with what it has, or
 *  nothing. The same list back when nothing changes. G-16b · a band `held` (by its destination) is left as it stands: the
 *  one the player besieges, or storms where he is — its battering mended at a dawn mid-siege, the breach was closed and
 *  he walled in his own storm. */
export function fortifiedSites(sites: SocketSite[], hideouts: readonly Hideout[], held: readonly (string | null)[] = []): SocketSite[] {
  let next = sites;
  for (const site of HIDEOUTS) {
    const strength = hideoutOf(hideouts, site.destination)?.strength ?? 0;
    if (strength < STRONGHOLD_STRENGTH || held.includes(site.destination)) continue;
    const i = next.findIndex((s) => s.id === site.id);
    const want = strongholdSite(site, Math.max(strength, levelOf(next[i])));
    if (i >= 0 && standsAlike(next[i], want)) continue;
    next = i >= 0 ? next.map((s, k) => (k === i ? want : s)) : [...next, want];
  }
  return next;
}

/** how many sentries keep a band's camp, or its stronghold's gate: one a strength, two at most — none when scattered */
export const sentriesAt = (strength: number): number => Math.max(0, Math.min(2, strength));

/** Where a band's sentries stand: either side of its fire, or — its stronghold standing — 4 m out before the gate, along
 *  its face. */
export function sentrySpots(site: HideoutSite, stronghold: SocketSite | null): { x: number; z: number }[] {
  const rot = stronghold?.rot ?? strongholdRot(site);
  const at = stronghold ? siteSocketOutside(stronghold, STRONGHOLD_GATE, 4)! : hideoutSpot(site);
  // along the gate's face: the plan's +x, turned
  const ax = Math.cos(rot), az = -Math.sin(rot);
  return [{ x: at.x + ax * 2.5, z: at.z + az * 2.5 }, { x: at.x - ax * 2.5, z: at.z - az * 2.5 }];
}

/** A band's crossbowmen's posts at `strength`, on its stronghold: each a crenellated run standing whole, where he
 *  stands — its middle, on its walk as it is drawn (CRENEL_WALK_Y), behind the crenel there — and the way he faces
 *  there, straight out over the parapet: the piece's own facing (a piece's yaw faces it out, as an enemy's faces him
 *  the way he looks). None with no stronghold. */
export function crossbowmenPosts(
  stronghold: SocketSite | null, strength: number,
): { socket: string; x: number; z: number; y: number; yaw: number }[] {
  if (!stronghold) return [];
  return crossbowPosts(strength).flatMap((socket) => {
    if (!KEEP_PART_BY_ID[stronghold.parts[socket] ?? '']?.walkway || !siteStands(stronghold, socket)) return [];
    const at = siteSocketWorld(stronghold, socket)!;
    return [{ socket, x: at.x, z: at.z, y: (stronghold.y ?? 0) + CRENEL_WALK_Y, yaw: at.yaw }];
  });
}
