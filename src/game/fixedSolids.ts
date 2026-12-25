// The walls the world puts up itself, as solids for the code that asks what stops a walker — and what else stands in
// the world: the village's huts and the signpost, the trees and the rocks. Each list is asked for by region (null:
// the homestead), which is the key a world's own solids are found under.
//
// Everything a player builds is a PlacedBuilding in the store, and three readers turn those into obstacles with
// collisionBoxesFor: the player's own collision at home (game/playerPhysics/collide.ts), the navigation grid (nav/grid.ts's
// rebuild) and line of sight (nav/lineOfSight.ts). The merchant's camp is not built by the player — its five pieces of
// castle wall are a table, MERCHANT_CAMP_WALLS (data/trade.ts), drawn by MerchantCamp.tsx — and none of the three
// read it, so the walls stopped nobody: a player walked straight through any of them, the grid had none of their
// cells, and an arrow flew through (ROADMAP.md, "Bugfix: the walls of the merchant's camp stopped nobody").
//
// Here they are made into PlacedBuilding-shaped entries those readers can take next to the store's own list — never
// INTO it, where they would be saved, demolished, sieged, counted and offered for interaction like the player's own
// (the Crypt's walls are made the same way: nav/registry.ts's dungeonWallBuildings).
//
// A placed piece's mesh is drawn shifted by its solid offset and its collision boxes are re-centred by the same
// amount (Buildings.tsx, collision.ts); the camp draws each piece at the table's point, unshifted. So each entry
// stands at the table's point PLUS the solid offset, which puts the boxes back on the stone that is drawn. The offset
// is known only once the voxel shapes have loaded (collisionShapes.ts, which fetches them as soon as the title
// screen's code loads): until then the entries stand at the table's points and collisionBoxesFor answers with its
// fallback boxes, centred there — for these pieces, cores short of each piece's ends, which leaves the camp's seams
// open, and as much as 1.24 m off the stone's faces — and a fresh list is made on each call, so that what remembers a
// list by its identity (the grid, line of sight) takes the real boxes as soon as they come. Once the file has been
// read the list is made once and kept — also when it has no shape for a piece or could not be fetched, which leave
// the fallback boxes for good: a list made afresh on every call would have line of sight remake every building's
// boxes on every query.
//
// The huts and the signpost are no placed piece and stand turned, so they are turned boxes (drawnSolids), read by the
// same three; the trees and rocks are circles (standingSolids) that walkers steer round (nav/steering.ts's
// steerRound) and the grid does not hold — stamped there they would send the gatherers of half the trees and of all
// but one rock to a cell 1.9 to 3.3 m from it, and leave that one rock out of reach (ROADMAP.md, "Bugfix: the
// village's huts and the signpost stopped nobody"). The merchant's wide way keeps clear of both (nav/wideSolids.ts).
//
// Wave 69 (G-02) · and the Grand Keep's finished pieces. They are no placed piece either (they live in st.keep, the home
// keep's socket site), and the three readers skipped them, so a finished keep stopped nobody: the player walked through
// its walls, the raiders' ways ran through them, an arrow flew through. Now each piece standing on a socket — a wall
// run, a corner, a gatehouse shut — is a turned box on its socket's footprint (sites/sites.ts's siteSocketWorld), drawn
// with the huts (drawnSolids), so the player, the grid and line of sight take it as they take a hut; the raiders, who
// no grid stops, are put back out of it themselves (enemyAi/movement.ts). Left open, each a way in: a bare socket, a
// piece still going up, a ruin (a breach, OD-01), the way through a gatehouse standing open, between its two towers, and
// the bailey's hall, which stands in the middle of the ring and walls nothing in.
//
// G-15b · and every other socket site's — an outlaw band's stronghold at its destination — under that destination's
// region, by the same rule: what the player is stopped by there (collide.ts's destination branch), the walkers' grid
// there, line of sight there, and the enemies there (movement.ts's stopAtKeepWalls) all take its finished sections as
// they take the keep's at home, and a ruined section is a breach in it too.
//
// And what stands about in a room (data/interiors.ts), which only the player walks in: roomSolids.
import { quarterTurnOf } from '@/lib/math';
import { heightOf, knownSolidOffsetRotated } from './data/buildables';
import { GATEWAY } from './data/builds';
import { CEDRICS_TOWER, footOf, sizeOf, type SetDown } from './data/dressing';
import { INTERIORS, pocketFor } from './data/interiors';
import { MERCHANT_CAMP_WALLS } from './data/trade';
import {
  CEDRIC_CAMP, CEDRIC_GROUND, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD, SIGNPOST, SIGNPOST_HALF, SIGNPOST_TOP, VILLAGE_HUT_HALF,
  VILLAGE_HUT_HEIGHT, VILLAGE_HUTS,
} from './data/world';
import { KEEP_PART_BY_ID, type KeepState } from './data/keep';
import { siteGate, siteSocketWorld, siteSockets, siteStands, sitesIn, type SocketSite } from './sites/sites';
import { useGameStore, type GameState } from './store/gameStore';
import type { PlacedBuilding } from './types';

/** A turned rectangle standing `top` metres tall: its centre, half its sides along its own x and z, turned by `yaw` as
 *  three.js turns an object about +Y (its own +x lies along (cos yaw, -sin yaw) in the world). `walk`: its top is a wall
 *  walk, which someone up to playerPhysics/floor.ts's WALKWAY_STEP below it steps onto (a keep piece's). */
export type SolidBox = { kind: 'box'; x: number; z: number; hx: number; hz: number; yaw: number; top: number; walk?: boolean };
/** a circle about (x, z) of radius r, from the ground up */
export type SolidCircle = { kind: 'circle'; x: number; z: number; r: number };
/** either: what the merchant's wide way keeps clear of (nav/wideSolids.ts) */
export type WorldSolid = SolidBox | SolidCircle;

const NONE: PlacedBuilding[] = [];
let known: PlacedBuilding[] | null = null;

/** The fixed solids standing in `region` (null: the homestead) — today the merchant camp's walls, at home only. */
export function fixedSolids(region: string | null): PlacedBuilding[] {
  if (region !== null) return NONE;
  if (known) return known;
  let allKnown = true;
  const list = MERCHANT_CAMP_WALLS.map((w, i): PlacedBuilding => {
    const rot = quarterTurnOf(w.yaw);
    const off = knownSolidOffsetRotated(w.model, rot);
    if (!off) allKnown = false;
    const [ox, oz] = off ?? [0, 0];
    return { id: `merchant-camp-wall-${i}`, type: w.model, x: w.x + ox, z: w.z + oz, y: 0, rot, world: null };
  });
  if (allKnown) known = list;
  return list;
}

/** What is set down about a spot whose ground is `y` high, each as a box from the ground up. */
function boxesOf(things: readonly SetDown[], at: { x: number; y: number; z: number }): SolidBox[] {
  return things.map(({ what, x, y = 0, z, yaw = 0 }) => {
    const [w, d] = footOf(what);
    return { kind: 'box', x: at.x + x, z: at.z + z, hx: w / 2, hz: d / 2, yaw, top: at.y + y + sizeOf(what)[1] };
  });
}

const NO_BOXES: SolidBox[] = [];
const HOME: SolidBox[] = [
  ...VILLAGE_HUTS.map((h): SolidBox => ({
    kind: 'box', x: h.x, z: h.z, hx: VILLAGE_HUT_HALF, hz: VILLAGE_HUT_HALF, yaw: h.yaw, top: VILLAGE_HUT_HEIGHT,
  })),
  { kind: 'box', x: SIGNPOST.x, z: SIGNPOST.z, hx: SIGNPOST_HALF.x, hz: SIGNPOST_HALF.z, yaw: 0, top: SIGNPOST_TOP },
];
const CEDRICS = boxesOf([CEDRICS_TOWER], { ...CEDRIC_CAMP, y: CEDRIC_GROUND });

/** what of it stands in `region` whatever is built there: at home the huts and the signpost, before the Rival Castle the
 *  siege tower in Cedric's camp, once there is a camp (CedricCamp.tsx) */
function alwaysThere(region: string | null): SolidBox[] {
  if (region === null) return HOME;
  return region === CEDRIC_WORLD && useGameStore.getState().completedQuests.includes(CEDRIC_REVEAL_QUEST) ? CEDRICS : NO_BOXES;
}

let room: { of: PlacedBuilding; list: SolidBox[] } | null = null;
/** what stands about in the room the player is in, if they are in one */
export function roomSolids({ interior, buildings }: Pick<GameState, 'interior' | 'buildings'>): SolidBox[] {
  const of = interior && buildings.find((b) => b.id === interior);
  if (!of) return NO_BOXES;
  if (room?.of !== of) room = { of, list: boxesOf(INTERIORS[of.type]?.furniture ?? [], { ...pocketFor(of.type, of.id), y: 0 }) };
  return room.list;
}

/** each region's site pieces as last made (keepSolids), and the keep and sites they were made from */
const keptSites = new Map<string | null, { keep: KeepState | null; sites: SocketSite[]; list: SolidBox[] }>();

/** G-02 · the socket sites' pieces standing in `region` (null: home, where the keep is; G-15b · at a destination, a
 *  band's stronghold), as the boxes they stand on: every finished piece on a wall or corner socket, and of a gatehouse
 *  standing open its two towers, each as tall as its wall walk (or, with none, itself) above the site's ground. Looked
 *  at again whenever the keep's or the sites' record changes, and the same list while its boxes are the same, so that
 *  what keeps something made from it (the grid and its regions, line of sight, the merchant's wide mask) makes it again
 *  only when a piece is finished, ruined or rebuilt, the gatehouse opened or shut, the foundation moved — G-03: not at
 *  every blow of a siege or hammer stroke on a piece going up, which change the record and no box, and re-stamped the
 *  home grid each time (ROADMAP.md, "the walls' path and grid work is unbounded per frame"). */
export function keepSolids(region: string | null): SolidBox[] {
  const { keep, sites } = useGameStore.getState();
  const kept = keptSites.get(region);
  if (kept && kept.keep === keep && kept.sites === sites) return kept.list;
  const list: SolidBox[] = [];
  for (const site of sitesIn({ keep, sites }, region)) {
    for (const sock of siteSockets(site)) {
      if (sock.kind === 'centre' || !siteStands(site, sock.id)) continue;
      const part = KEEP_PART_BY_ID[site.parts[sock.id]];
      if (!part) continue;
      const { x, z, along, across, yaw } = siteSocketWorld(site, sock.id)!;
      const piece: SolidBox = {
        kind: 'box', x, z, hx: along, hz: across, yaw,
        top: (site.y ?? 0) + (part.walkway ?? heightOf(part.piece)), ...(part.walkway ? { walk: true } : {}),
      };
      if (siteGate(site, sock.id) === 'open') {
        const hx = (along - GATEWAY / 2) / 2, off = along - hx;
        list.push(...[-off, off].map((u) => ({ ...piece, x: x + u * Math.cos(yaw), z: z - u * Math.sin(yaw), hx })));
      } else list.push(piece);
    }
  }
  const was = kept?.list ?? NO_BOXES;
  const next = !list.length ? NO_BOXES : sameBoxes(was, list) ? was : list;
  keptSites.set(region, { keep, sites, list: next });
  return next;
}

/** whether two lists hold the same boxes, in the same order */
function sameBoxes(a: SolidBox[], b: SolidBox[]): boolean {
  if (a.length !== b.length) return false;
  for (let k = 0; k < a.length; k++) {
    const p = a[k], q = b[k];
    if (p.x !== q.x || p.z !== q.z || p.hx !== q.hx || p.hz !== q.hz || p.yaw !== q.yaw || p.top !== q.top || p.walk !== q.walk) return false;
  }
  return true;
}

const keptDrawn = new Map<string | null, { drawn: SolidBox[]; keep: SolidBox[]; list: SolidBox[] }>();

/** What the world draws in `region` that is no placed piece, as the boxes it stands on — at home the village's two
 *  huts and the signpost (data/world.ts) and the keep's pieces standing (keepSolids); G-15b · at a destination, the
 *  pieces of a band's stronghold standing there (keepSolids). The same list while the sites' pieces are. */
export function drawnSolids(region: string | null): SolidBox[] {
  const drawn = alwaysThere(region);
  const keep = keepSolids(region);
  if (keep === NO_BOXES) return drawn;
  if (drawn === NO_BOXES) return keep;
  const kept = keptDrawn.get(region);
  if (kept && kept.drawn === drawn && kept.keep === keep) return kept.list;
  const list = [...drawn, ...keep];
  keptDrawn.set(region, { drawn, keep, list });
  return list;
}

/** (x, z) put back out of a turned box grown by `r`, along its own nearer side — or null when it is not inside it */
export function pushOutOfBox(s: SolidBox, x: number, z: number, r: number): { x: number; z: number } | null {
  const cos = Math.cos(s.yaw);
  const sin = Math.sin(s.yaw);
  const dx = x - s.x;
  const dz = z - s.z;
  // its own frame: +x along (cos, -sin), +z along (sin, cos)
  let u = dx * cos - dz * sin;
  let v = dx * sin + dz * cos;
  const hx = s.hx + r;
  const hz = s.hz + r;
  if (Math.abs(u) >= hx || Math.abs(v) >= hz) return null;
  if (hx - Math.abs(u) < hz - Math.abs(v)) u = Math.sign(u || 1) * hx;
  else v = Math.sign(v || 1) * hz;
  return { x: s.x + u * cos + v * sin, z: s.z - u * sin + v * cos };
}

const NO_CIRCLES: SolidCircle[] = [];
let kept: { nodes: unknown; list: SolidCircle[] } | null = null;

/** The trees and rocks standing in `region` now, each a circle of the radius the player is stopped at
 *  (game/playerPhysics/collide.ts: 0.55 × its scale a tree, 1.1 × its scale a rock) — at home; nowhere else, any. The
 *  same list while what it holds is the same — the store makes its nodes afresh at every swing at a tree or a rock,
 *  and at every herb picked, which change nothing here — so that what keeps something made from it makes it again
 *  only when the trees and rocks standing at home change: one felled or grown back, a plot of them planted or
 *  watered, or the nodes seeded afresh (a deed bought, a game started or loaded). */
export function standingSolids(region: string | null): SolidCircle[] {
  if (region !== null) return NO_CIRCLES;
  const nodes = useGameStore.getState().nodes;
  if (kept && kept.nodes === nodes) return kept.list;
  const list: SolidCircle[] = [];
  for (const n of nodes) {
    if (n.world || n.respawnAt !== null || (n.kind !== 'tree' && n.kind !== 'rock')) continue;
    list.push({ kind: 'circle', x: n.x, z: n.z, r: (n.kind === 'tree' ? 0.55 : 1.1) * n.scale });
  }
  kept = { nodes, list: kept && sameCircles(kept.list, list) ? kept.list : list };
  return kept.list;
}

/** whether two lists hold the same circles, in the same order */
function sameCircles(a: SolidCircle[], b: SolidCircle[]): boolean {
  if (a.length !== b.length) return false;
  for (let k = 0; k < a.length; k++) {
    const p = a[k], q = b[k];
    if (p.x !== q.x || p.z !== q.z || p.r !== q.r) return false;
  }
  return true;
}
