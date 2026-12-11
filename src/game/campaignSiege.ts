'use client';
// G-13 · what moves at Challenge Ground IV while Richard's Challenge IV runs there: Cedric's attack tower, which the
// player brings down with the engines he mans, and Richard's soldiers marching up the road at the catapult's shot.
//
// The ground's bake is one static mesh (FEATURE_PLAN.md, "Facts this plan rests on"), and the tower it holds — the
// original's own, oc6096-1, the Siege Ram Tower at Cedric's side by the arrival, some 75 m tall at the bake's scale —
// can neither move nor break, any more than its three soldiers can march. So both are the challenge's own: the
// catalogue's oc6096-1 at its playable size, rolling to and fro on a short straight stretch of the road
// (CampaignScript.tower), and a file of soldier figures walking a path (CampaignScript.column), scripted, no AI.
//
// A leaf like carts.ts (no store import): ChallengeRunner.tsx's CampaignSiege raises, rolls and draws them; a
// cannonball or a catapult's stone strikes the tower (siege.ts); the runner reads it brought down (game/campaign.ts).
// The tower is a raider prop as the raiders' ram is (raiderProps.ts): hit points, and a wreck that tips over and lies
// there a while — with a bomb aboard that ticks as it rolls (snd067) and goes off as it falls.
import { BUILDABLE_BY_ID } from './data/buildables';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import type { CampaignColumn, CampaignTower } from './data/campaign';
import { damageRaiderProp } from './raiderProps';
import { exposeDebug } from '@/lib/debugHooks';

export const towerState = {
  active: false,
  /** the ground it stands at */
  ground: null as string | null,
  /** where it stands (world metres; `y` the ground under it, which the drawing writes) and which way its battering head
   *  points — up its path, toward the castle, whichever way it is rolling (a look yaw: 0 is -z) */
  x: 0,
  y: 0,
  z: 0,
  heading: 0,
  hp: 0,
  wrecked: false,
  wreckT: 0,
  /** metres from its path's start, and which way it rolls (1: toward the path's end) */
  along: 0,
  dir: 1 as 1 | -1,
  /** metres rolled in all, handed to RiggedProp (its wheels would turn by it; none of this model's is named as
   *  RiggedProp's wheels are yet) */
  travel: 0,
};
/** no tower: what clearTower leaves */
const TOWER_GONE = { ...towerState };

/** its path's two ends in world metres, at the ground's origin */
function pathOf(ground: string, spec: CampaignTower) {
  const { origin } = WORLD_DESTINATION_BY_ID[ground];
  const ax = origin.x + spec.from.x, az = origin.z + spec.from.z;
  const dx = spec.to.x - spec.from.x, dz = spec.to.z - spec.from.z;
  const len = Math.hypot(dx, dz);
  return { ax, az, ux: dx / len, uz: dz / len, len };
}

function place(ground: string, spec: CampaignTower) {
  const p = pathOf(ground, spec);
  towerState.x = p.ax + p.ux * towerState.along;
  towerState.z = p.az + p.uz * towerState.along;
  towerState.heading = Math.atan2(-p.ux, -p.uz);
}

/** the tower stood at its path's start at the ground, whole, rolling toward the path's end */
export function raiseTower(ground: string, spec: CampaignTower): void {
  Object.assign(towerState, { active: true, ground, hp: spec.hp, wrecked: false, wreckT: 0, along: 0, dir: 1 });
  place(ground, spec);
}

/** taken away, all of it (its challenge no longer running there) — and at a session's start (store/sessionReset.ts):
 *  a tower brought down in the last one, kept, was never raised again, and a later save's step waiting on it passed
 *  at once */
export function clearTower(): void {
  Object.assign(towerState, TOWER_GONE);
}

/** One frame of the tower rolling: `dt` seconds on along its path, turned back at either end — so it is ever on its
 *  path. Nothing while it lies wrecked. */
export function rollTower(spec: CampaignTower, dt: number): void {
  if (!towerState.active || towerState.wrecked || !towerState.ground) return;
  const { len } = pathOf(towerState.ground, spec);
  let along = towerState.along + spec.speed * dt * towerState.dir;
  if (along >= len) { along = 2 * len - along; towerState.dir = -1; }
  if (along <= 0) { along = -along; towerState.dir = 1; }
  towerState.travel += spec.speed * dt;
  towerState.along = Math.min(len, Math.max(0, along));
  place(towerState.ground, spec);
}

/** the tower's box: half its length along the way it rolls (the piece rolls along its own width, the long side its
 *  battering head is on), half its width across, its height — the catalogue's size */
function boxOf(type: string) {
  const [w, h, d] = BUILDABLE_BY_ID[type].size;
  return { along: w / 2, across: d / 2, h };
}

/** whether (x, y, z) in `world` is within `reach` metres of the standing tower's box */
export function towerStruck(type: string, x: number, y: number, z: number, world: string | null, reach: number): boolean {
  if (!towerState.active || towerState.wrecked || world !== towerState.ground) return false;
  const box = boxOf(type);
  const dx = x - towerState.x, dz = z - towerState.z;
  const fx = -Math.sin(towerState.heading), fz = -Math.cos(towerState.heading);
  return Math.abs(dx * fx + dz * fz) <= box.along + reach && Math.abs(dx * fz - dz * fx) <= box.across + reach
    && y >= towerState.y - reach && y <= towerState.y + box.h + reach;
}

/** A blow (`amount` hit points) at (x, y, z) in `world`, if within `reach` of the tower: 'down' if it brought the tower
 *  down, 'hit' if it struck and the tower stands, null if it missed. */
export function strikeTower(type: string, x: number, y: number, z: number, world: string | null, reach: number, amount: number): 'down' | 'hit' | null {
  if (!towerStruck(type, x, y, z, world, reach)) return null;
  return damageRaiderProp(towerState, amount) ? 'down' : 'hit';
}

/** Where each soldier of a column is `t` seconds after it set off (world metres at the ground's origin), which way he
 *  faces (a look yaw), and whether he is still walking: the leader walks from the column's `from` to its `to`, and each
 *  behind him the same way `spacing` behind the one before, so they halt together in file, the leader at `to`. */
export function columnAt(ground: string, col: CampaignColumn, t: number): { x: number; z: number; yaw: number; walking: boolean }[] {
  const { origin } = WORLD_DESTINATION_BY_ID[ground];
  const dx = col.to.x - col.from.x, dz = col.to.z - col.from.z;
  const len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  const yaw = Math.atan2(-ux, -uz);
  return Array.from({ length: col.count }, (_, i) => {
    const walked = Math.min(len, col.speed * t);
    const at = walked - i * col.spacing;
    return { x: origin.x + col.from.x + ux * at, z: origin.z + col.from.z + uz * at, yaw, walking: walked < len };
  });
}

/** the column's clock: seconds marched since it set off this visit, -1 while it is not out */
export const columnState = { marched: -1 };

/** One frame of the column's clock, `dt` seconds on — the game's frames (CampaignSiege.tsx runs none while paused), so
 *  a pause holds the march as it holds the tower; set off at 0 the frame it is first out. */
export function marchColumn(out: boolean, dt: number): void {
  columnState.marched = !out ? -1 : columnState.marched < 0 ? 0 : columnState.marched + dt;
}

// test hook (window.__kktower): the tower as it stands
exposeDebug('__kktower', towerState);
