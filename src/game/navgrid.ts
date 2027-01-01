'use client';
// Navigation grid + A*, so nothing walks through a wall any more.
//
// Enemies and villagers both used to steer straight at their target and let
// the collision solver shove them sideways, which reads as walking through
// masonry whenever the shove happened to clear the far side. They now route
// around structures and, crucially, THROUGH real openings.
//
// The grid is derived from the very list the player is stopped by
// (game/solids.ts) rather than from a second, hand-maintained one. That is
// the whole point: a hole in the geometry is automatically a hole in the
// navmesh, so a breached wall, an archway or an open gate is walkable
// without anyone remembering to say so.
import { exposeDebug } from '@/lib/debugHooks';
import { findPath, getNavGrid, navBlocked, navReachable, rebuildNav } from './nav/registry';
import { hasLineOfSight } from './nav/lineOfSight';
import { applyLocalAvoidance, navSteer, setLiveAgents } from './nav/steering';

// CLN-14 · this file is now a barrel: the grid itself (obstacles, heights, A*) is nav/grid.ts, the per-region grid
// registry nav/registry.ts, what stands in the way of a shot or a look nav/lineOfSight.ts, and steering + local avoidance
// nav/steering.ts. Everything this module ever exported is re-exported below, so no importer changed.
export { NavGrid, SLIM, WALK_HIGH, WALK_LOW } from './nav/grid';
export { findPath, findPathIn, getNavGrid, getNavGridOrNull, navBlocked, navLand, navMade, navOpen, navOwnReachable, navReachable, navReachableIn, navRegion, navShutAway, rebuildNav, HOME_NAV_CELLS } from './nav/registry';
export { firstInTheWay, GROUND_LOS_Y, hasLineOfSight, inSight } from './nav/lineOfSight';
export { headFor, navSteer, setLiveAgents, steerRound, straightTo } from './nav/steering';
export type { NavAgent } from './nav/steering';

exposeDebug('__kknav', {
  findPath, navBlocked, navReachable, rebuildNav, getNavGrid, navSteer, hasLineOfSight,
  heightAt: (region: string | null, x: number, z: number) => getNavGrid(region).heightAt(x, z),
  // Wave 42 (A7) — exposed for the same reason every other debug handle in
  // this project is: a smoke test needs a way to drive avoidance without a
  // full running AgentManager to check the math in isolation.
  setLiveAgents, applyLocalAvoidance,
});
