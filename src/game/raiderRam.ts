'use client';

import { exposeDebug } from '@/lib/debugHooks';
import { ownToWorld } from '@/lib/math';
import { standsAt } from './data/buildables';
import { halvesOf } from './data/fronts';
import { roadEntry, roadEntryOut } from './data/road';
import { HOME_X, HOME_Z } from './data/villagers';
import { findPath, getNavGrid, navLand, navReachable, HOME_NAV_CELLS } from './navgrid';
import { ramMeets, type RamsPlace } from './ramming';
import { KEEP_SITE_ID, siteById, siteGate, siteSocketOutside, siteSocketWorld, siteSockets } from './sites/sites';
import type { GameState } from './store/gameStore';
import { isBuilt, isDoorLike, isHomeBuilding, standsOpen } from './types';

// A raider-pushed battering ram: the AI-driven counterpart to the player's
// own pushable cart (see game/carts.ts's cartState, siege.ts's ramCheck).
// Spawned occasionally at the start of a raid, it trundles toward the
// gate that bars the raiders' way (or the homestead's center if none
// does) and rams whatever is before it — realizing Phase 4's raid description
// ("gates, walls and towers become functional defense") for the attacking
// side too, not just the player's own siege tools.
//
// It can be STOPPED: the ram carries its own HP and takes melee and ranged
// damage like anything else, so a defended homestead can break the thing
// before it reaches the gate instead of only watching it arrive. Taking a
// blow and lying wrecked are what it shares with the siege ladder
// (game/raiderProps.ts; what it is worth broken is combat/structures.ts).
//
// G-03 · it comes by the road (ramSpawn), as the raiders do, and rolls a way
// round what stands (rollRaiderRam) — it used to start on a 34 m ring round
// home and drive straight at its gate, through the village, the trees and the
// keep's own walls.
const RAM_MAX_HP = 30;
/** roughly a slow determined trudge, matching the player's own push pace */
const RAM_SPEED = 1.3;
/** G-03 · how far back along the road beyond roadEntry() the ram comes rolling up from */
const RAM_ROAD_BACK = 8;
/** the ram is the Battering Cart over again: how far its axes are ahead of its middle, and how close to that a swing or a
 *  shaft has to come to count as a hit (metres) */
export const RAM_AXES = halvesOf('warcart').along;
export const RAM_RADIUS = 1.5;
/** G-03 · how far from a gate's face the ram's way ends (metres): far enough to come round to it with its axes clear of the
 *  stone. From there it rolls on straight at the gate */
const RAM_STAND = RAM_AXES + 0.3;
/** how far from a gate, before it and behind it, one looks where it leads (metres): no farther than the room behind a door is
 *  deep */
const DOORSTEP = 1;
/** G-03 · how often (seconds) the ram works its way out again */
const RAM_REPLAN = 1;

export const raiderRamState = {
  active: false,
  x: 0,
  z: 0,
  /** which way its axes point */
  yaw: 0,
  hp: RAM_MAX_HP,
  /** metres rolled, so the wheels the rig lab labelled actually turn */
  travel: 0,
  /** set when HP runs out — the wreck sits a moment before despawning */
  wrecked: false,
  wreckT: 0,
  /** G-03 · its way (a wide walker's, nav/grid.ts), the corner it rolls for, when to work it out again, and what it was
   *  worked out to — the gate's id, or '' for home's middle */
  route: [] as { x: number; z: number }[],
  routeI: 0,
  routeT: 0,
  routeFor: '',
};

export function resetRaiderRam(x: number, z: number) {
  raiderRamState.active = true;
  raiderRamState.x = x;
  raiderRamState.z = z;
  raiderRamState.hp = RAM_MAX_HP;
  raiderRamState.travel = 0;
  raiderRamState.wrecked = false;
  raiderRamState.wreckT = 0;
  raiderRamState.route = [];
  raiderRamState.routeI = 0;
  raiderRamState.routeT = 0;
}

/** G-03 · where a raid's ram comes from: back along the road past roadEntry(), on the open cell nearest it — the way
 *  the raiders themselves come (it rolled in from a 34 m ring round home, wherever the dice put it) */
export function ramSpawn(): { x: number; z: number } {
  const entry = roadEntry();
  const out = roadEntryOut();
  const x = entry.x + out.x * RAM_ROAD_BACK, z = entry.z + out.z * RAM_ROAD_BACK;
  return getNavGrid(null).nearestWalkable(x, z) ?? { x, z };
}

/** the front half of it, for whatever that is run into (ramming.ts) */
export const raidersRam = ({ x, z, yaw } = raiderRamState): RamsPlace => ({ x, z, yaw, long: RAM_AXES });

type Homestead = Pick<GameState, 'buildings' | 'gateOpen' | 'keep' | 'sites'>;
interface Spot { readonly x: number; readonly z: number }
/** a gate or a door that stands shut at home (the castle's gatehouse by its socket, `keep:<socket>`), and the spots that are
 *  so far (metres) from its two faces */
interface Shut extends Spot { readonly id: string; readonly faces: (gap: number) => readonly [Spot, Spot] }

/** All of them that somebody could go through. (A window is none.) */
function shutAtHome({ buildings, gateOpen, keep }: Homestead): Shut[] {
  const castle = siteById({ keep, sites: [] }, KEEP_SITE_ID);
  return [
    ...buildings.filter((b) => isDoorLike(b.type) && b.type !== 'window' && isHomeBuilding(b) && isBuilt(b) && !standsOpen(b, gateOpen)).map((b): Shut => {
      const at = standsAt(b), half = halvesOf(b.type).along * at.scale;
      return { id: b.id, x: at.x, z: at.z, faces: (gap) => [ownToWorld(at, 0, half + gap), ownToWorld(at, 0, -half - gap)] };
    }),
    ...(castle ? siteSockets(castle).filter(({ id }) => siteGate(castle, id) === 'shut').map(({ id }): Shut => {
      const { x, z } = siteSocketWorld(castle, id)!;
      return { id: `keep:${id}`, x, z, faces: (gap) => [siteSocketOutside(castle, id, gap)!, siteSocketOutside(castle, id, gap, true)!] };
    }) : []),
  ];
}

/** The gate that the ram makes for, and the ground before it from where it rolls at it: one that bars the way from where the
 *  ram can get to into something, and of those the one that shuts off the most ground: a courtyard's before a shed's. (Of two
 *  into the same courtyard, the nearer.) None, if every way is open, or there is no gate in the wall. */
export function raiderRamGate(st: Homestead): { id: string; x: number; z: number; stand: Spot } | undefined {
  const { x, z } = raiderRamState, isOutside = (at: Spot) => navReachable(x, z, at.x, at.z);
  let best: ReturnType<typeof raiderRamGate>, most = -1, near = Infinity;
  for (const gate of shutAtHome(st)) {
    const steps = gate.faces(DOORSTEP), out = steps.findIndex(isOutside);
    if (out < 0 || isOutside(steps[1 - out])) continue;
    const land = navLand(steps[1 - out].x, steps[1 - out].z), far = Math.hypot(gate.x - x, gate.z - z);
    if (land < most || (land === most && far >= near)) continue;
    best = { id: gate.id, x: gate.x, z: gate.z, stand: gate.faces(RAM_STAND)[out] };
    most = land;
    near = far;
  }
  return best;
}

/** G-03 · the ram's roll for this frame: along its way — worked out every RAM_REPLAN seconds, and as soon as what it
 *  makes for changes — to the ground before the gate it makes for (raiderRamGate), then straight on at the gate; with none
 *  in its way, to home's middle. Its way is a wide walker's (findPath's `wide`: two metres and more clear of a wall, round
 *  the trees and rocks), so it neither grinds along the village's huts and the keep's walls nor rams a wall it passes;
 *  searched to the end when the grid has one (navReachable), and with none, straight on. It rolls through no wall: it stands
 *  before whatever it is run into, for as long as that stands. Null when it stands, or has arrived; else which way it
 *  goes (a yaw). */
export function rollRaiderRam(st: Homestead, dt: number): number | null {
  const r = raiderRamState;
  const gate = raiderRamGate(st);
  r.routeT -= dt;
  const there = r.route.length > 0 && r.routeI === r.route.length; // (with a way worked out again it would turn back)
  if ((r.routeT <= 0 && !there) || r.routeFor !== (gate?.id ?? '')) {
    r.routeT = RAM_REPLAN;
    r.routeFor = gate?.id ?? '';
    const to = gate?.stand ?? { x: HOME_X, z: HOME_Z };
    const way = navReachable(r.x, r.z, to.x, to.z) && findPath(r.x, r.z, to.x, to.z, HOME_NAV_CELLS, true);
    r.route = way ? [...way.slice(0, -1), to] : []; // (the last of a way is the middle of the cell that `to` is in)
    r.routeI = 0;
  }
  // corners are cut a little, but not the last, or it would come at the gate from one side
  const near = (at: Spot, i: number) => Math.hypot(at.x - r.x, at.z - r.z) < (i < r.route.length - 1 ? 1.1 : 0.35);
  while (r.routeI < r.route.length && near(r.route[r.routeI], r.routeI)) r.routeI++;
  const at = r.route[r.routeI] ?? gate ?? { x: HOME_X, z: HOME_Z };
  const dx = at.x - r.x, dz = at.z - r.z, d = Math.hypot(dx, dz);
  if (d <= 0.3) return null;
  r.yaw = Math.atan2(-dx, -dz);
  if (ramMeets(st, null, raidersRam())) return null;
  const step = RAM_SPEED * dt;
  r.x += (dx / d) * step;
  r.z += (dz / d) * step;
  r.travel += step;
  return r.yaw;
}

exposeDebug('__kkRam', raiderRamState);
