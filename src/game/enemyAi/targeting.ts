// CLN-13 · what an enemy has to fight, looked for every frame in this order (step.ts's chain then takes the first that
// holds): the player, a finished piece of the keep it is up against, the nearest sworn guard, Tam, the nearest
// villager who chose to fight, and — for a crossbow — which of them it has a clear shot at; up on a wall-walk, the
// guard posted to the same one. And (wave 69) for a raider with no way to his mark inside the keep's walls, the piece
// of them he makes for instead (siegeWay) — G-03: or out of them, or behind the player's own walls and gates. G-06 · a
// thief's mark is the homestead's nearest store (storeFor), ahead of every other — he comes to strip it, not to fight —
// and behind only a piece he has to batter through to it, as any raider's mark is.
import type { EnemyData } from '@/game/combat';
import type { GameState } from '@/game/store/gameStore';
import {
  findPath, getNavGrid, inSight, navBlocked, navReachable, navRegion, navShutAway, HOME_NAV_CELLS, SLIM, WALK_HIGH, WALK_LOW,
} from '@/game/navgrid';
import { memoEach, memoFor } from '@/lib/memo';
import { ownToWorld, worldToOwn } from '@/lib/math';
import { KEEP_PART_BY_ID } from '@/game/data/keep';
import { BUILDABLE_BY_ID, standsAt } from '@/game/data/buildables';
import { shapeOf } from '@/game/data/shapes';
import { isBuilt, isDoorLike, isHomeBuilding, standsOpen, type PlacedBuilding } from '@/game/types';
import { guardsHome, HOME_X, HOME_Z } from '@/game/data/villagers';
import { barredAt, roomFor, within } from '@/game/solidGeometry';
import { solidsBy, solidsIn } from '@/game/solids';
import { nearestStore } from '@/game/storage';
import { isRampart } from '@/game/walls';
import {
  KEEP_SITE_ID, siteById, siteGate, siteSocketGap, siteSocketOutside, siteSocketWorld, siteSockets, siteStands,
} from '@/game/sites/sites';
import { allyState, type Ally } from '@/game/allies';
import { defenderState, guardAt, type DefenderState } from '@/game/defenders';
import { onGround } from '@/game/ground';
import { villagerCombatState } from '@/game/villagerCombat';
import { companionCombatState } from '@/game/companion';
import { COMPANION_ID } from '@/game/data/companion';
import { villagerMobs } from '@/game/villagerMobs';
import { peekCombatState } from '@/ai/actions/combatState';
import { agentManager } from '@/ai/core/AgentManager';
import { aimFor } from '@/game/combat/sightline';
import { feetOf } from '@/game/hitbox';
import { RANGED_RANGE } from './engage';
import { ROOM, type Mob, type Route } from './frame';
import { sought } from './sought';

/** how far from a spot the player is, or the door of the house they are in (sought.ts) */
export function distToPlayer(x: number, z: number) {
  const at = sought();
  return Math.hypot(at.x - x, at.z - z);
}

/** a piece within reach: its socket — a piece of the keep — or (G-03) its building's id, one of the player's own walls
 *  or gates; where it stands, and what it is called */
export interface KeepPiece { socketId?: string; buildingId?: string; x: number; z: number; name: string }
/** a guard found: his record (null: none), his villager id, and how far off he is (Infinity: none) */
export interface GuardFound { target: DefenderState | null; id: string; d: number }
/** which one an enemy goes for — markFor's pick (a crossbow's after its sightlines are weighed); G-06 · 'store', a
 *  thief's */
export type Mark = 'def' | 'companion' | 'villager' | 'player' | 'store';
/** G-06 · a store a thief makes for: where it stands, and how far off its footprint (or, with no store, home's middle)
 *  he is */
export interface StoreFound { x: number; z: number; d: number }

/** G-02 · how near the ground a keep piece covers a raider comes to batter it: up against it — he is put back out 0.5 m
 *  from its face (frame.ts's holdBack), and a siege way brings him to SIEGE_STAND from it — but not walking
 *  past it on a way round, which the grid keeps a metre and more off */
const KEEP_REACH = 0.8;
/** G-02 · how far from a keep piece's face a raider with no way in makes for, to batter it */
const SIEGE_STAND = 0.6;
/** G-02 · how many pieces a raider with no way to his mark tries a way to, each time he works out a route: the keep's
 *  shut gatehouse, then (G-03) a shut gate of the player's, then the nearest */
export const SIEGE_RETARGETS = 2;
/** G-03 · how far out from a face of one of the player's pieces the grid is asked whose side it is: past the cells it
 *  blocks round the piece (AGENT_RADIUS, and the cell that reaches) */
const SIDE_PROBE = 1.6;

/** G-03 · one of the player's own pieces a raider shut out batters: a wall (walls.ts's isRampart — tall enough to seal)
 *  or a gate standing shut, finished, at home — never a gate standing open, which is the way through (G-07: the pieces
 *  a lost raid's resolver ruins, directors/raidSettle.ts) */
export function batterable(st: Pick<GameState, 'gateOpen'>, b: PlacedBuilding): boolean {
  return isHomeBuilding(b) && isBuilt(b) && isRampart(b.type) && !standsOpen(b, st.gateOpen);
}

/** whether a piece that he batters still stands */
export function stillStands(st: Pick<GameState, 'buildings' | 'keep' | 'sites'>, { buildingId, socketId }: KeepPiece): boolean {
  if (buildingId) return st.buildings.some((b) => b.id === buildingId && isBuilt(b));
  const site = siteById(st, KEEP_SITE_ID);
  return !!site && !!socketId && siteStands(site, socketId);
}

/** The ground a piece takes up where people walk (the walkers' grid's own band), along its own sides and as large as it
 *  is: of a castle wall its stone, not the walk that hangs out over it. Of a piece that has nothing there, a plank bridge
 *  or an awning, all that it covers, and `isInTheWay` says no. */
const coverOf = memoEach((key: string) => {
  const [type, open, times] = key.split(' '), { blocks } = shapeOf(type, open === 'open', Number(times));
  const low = blocks.filter(([, from, , , top]) => top > WALK_LOW && from < WALK_HIGH), all = low.length ? low : blocks;
  const least = (k: 0 | 2) => Math.min(...all.map((block) => block[k])), most = (k: 3 | 5) => Math.max(...all.map((block) => block[k]));
  const x0 = least(0), z0 = least(2), x1 = most(3), z1 = most(5);
  return { isInTheWay: low.length > 0, u: (x0 + x1) / 2, v: (z0 + z1) / 2, wide: (x1 - x0) / 2, deep: (z1 - z0) / 2 };
});
/** ...and where it is: which way it is turned, and its middle. Remembered for each piece, because every raider asks about
 *  every piece on every frame, and the store never edits a piece: it puts a new one in its place. */
const groundsOf = (open: 'open' | 'shut') => memoFor((b: PlacedBuilding) => {
  const at = standsAt(b), cover = coverOf(`${b.type} ${open} ${at.scale}`);
  return { ...cover, ...ownToWorld(at, cover.u, cover.v), turn: at.turn };
});
const groundOpen = groundsOf('open'), groundShut = groundsOf('shut');
const groundOf = (b: PlacedBuilding, open = false) => (open ? groundOpen : groundShut)(b);
type Ground = ReturnType<typeof groundOf>;
/** how far a spot is from the ground that a piece takes up; 0 on it */
function gapTo(ground: Ground, x: number, z: number): number {
  const { u, v } = worldToOwn(ground, x, z);
  return Math.hypot(Math.max(0, Math.abs(u) - ground.wide), Math.max(0, Math.abs(v) - ground.deep));
}
/** the spot `gap` out from the middle of each side of it */
const facesOf = (ground: Ground, gap: number): { x: number; z: number }[] => (
  [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => ownToWorld(ground, u * (ground.wide + gap), v * (ground.deep + gap)))
);

/** Whether a piece of the player's is in anybody's way on the ground: a fence, a crate, a house, the posts of an open
 *  gate. A raider batters that too, if there is no gate and no wall that would let him in. */
const isInTheWay = (st: Pick<GameState, 'gateOpen'>, b: PlacedBuilding): boolean => (
  isBuilt(b) && b.type !== 'keep' && groundOf(b, standsOpen(b, st.gateOpen)).isInTheWay
);

/** the nearest of the player's pieces in his world that `counts` and is less than `reach` from him */
function nearestPiece(
  { mob: m, world = null }: EnemyData, st: GameState, reach: number, counts: (b: PlacedBuilding) => boolean,
): { target: KeepPiece; d: number } | null {
  let nearest: PlacedBuilding | null = null, d = reach;
  for (const b of st.buildings) {
    // how near it is, before what it is: every raider asks on every frame, and nearly every piece is out of reach
    const away = gapTo(groundOf(b), m.x, m.z);
    if (away >= d || (b.world ?? null) !== world || !counts(b)) continue;
    nearest = b;
    d = away;
  }
  return nearest && { target: { buildingId: nearest.id, x: nearest.x, z: nearest.z, name: BUILDABLE_BY_ID[nearest.type]?.name ?? 'the wall' }, d };
}

export function keepInReach(
  data: EnemyData, st: GameState, enemyAtHome: boolean, route?: Route,
): { target: KeepPiece | null; d: number } {
  const m = data.mob;
  // J51 follow-up: a raid mob that ends up next to a FINISHED keep piece
  // batters it instead of walking through as if it were not there —
  // proximity only (this is not a chase target the way a defender is — a
  // raider only ever notices one he has come right up against; siegeWay
  // below is how one with no way in comes up against one).
  // Ordinary night skeletons are not raiders and leave the castle alone.
  // Wave 69 (G-02): measured to the ground the piece covers, not to its
  // middle — the walls stop him now, and a run is 8 m long — and never a
  // gatehouse standing open, which is the way in, not a thing to batter.
  // And battered only by a raider shut out (step.ts: his route a siege
  // way): one with a way in, through the gate or a breach, takes it — the
  // walls stopping him, he brushed every one on his way round.
  // A rider batters one from further off, by his horse's neck, but only where his way to it ends (siegeWay): on the way
  // he rides past others nearer to him than that.
  const end = route?.pts[route.pts.length - 1], isThere = !!end && Math.hypot(end.x - m.x, end.z - m.z) < 1;
  const reach = KEEP_REACH + (isThere ? route!.ahead ?? 0 : 0);
  // what has barred him from his way he batters whatever it is, and in whatever world he is (frame.ts's turnsOnIt)
  const isBarred = !!route?.batters, anything = isBarred || (isThere && !!route!.siege);
  let keepTarget: KeepPiece | null = null;
  let keepD = Infinity;
  const site = data.raid && enemyAtHome ? siteById(st, KEEP_SITE_ID) : null;
  if (site) {
    for (const sock of siteSockets(site)) {
      if (!siteStands(site, sock.id) || siteGate(site, sock.id) === 'open') continue;
      const dd = siteSocketGap(site, sock.id, m.x, m.z);
      if (dd < reach && dd < keepD) {
        const at = siteSocketWorld(site, sock.id)!;
        keepD = dd;
        keepTarget = { socketId: sock.id, x: at.x, z: at.z, name: KEEP_PART_BY_ID[site.parts[sock.id]]?.name ?? 'the castle' };
      }
    }
  }
  // G-03 · and the player's own walls and gates (siegeWay brings him up against one, behind which his mark stands),
  // measured to the ground each covers as the keep's pieces are; a gate that stands open only if it is all that bars him
  if ((data.raid && enemyAtHome) || isBarred) {
    const shut = nearestPiece(data, st, reach, (b) => !standsOpen(b, st.gateOpen) && (anything ? isInTheWay(st, b) : batterable(st, b)));
    const piece = shut ?? (isBarred && !keepTarget ? nearestPiece(data, st, reach, (b) => isInTheWay(st, b)) : null);
    if (piece && piece.d < keepD) return piece;
  }
  return { target: keepTarget, d: keepD };
}

/** G-06 · A thief's mark: the nearest store standing at home (storage.ts's nearestStore) — or, with none standing, home's
 *  middle, where the villagers carry their hauls when there is no store (villagerRoutine.ts) and the goods lie about the
 *  hearth (storage.ts's BASE_STORAGE_PER_GOOD) — the ground about it he takes from (hearthFor); measured to the ground
 *  the store covers. Null for any but a thief at home who has not yet run, or tried to. */
export function storeFor(data: EnemyData, st: Pick<GameState, 'buildings'>, enemyAtHome: boolean): StoreFound | null {
  const m = data.mob;
  if (!data.thief || !data.raid || !enemyAtHome || m.fleeing || m.cornered) return null;
  const b = nearestStore(st.buildings, m.x, m.z, isHomeBuilding);
  if (!b) {
    const at = hearthFor(m.x, m.z);
    return { x: at.x, z: at.z, d: Math.hypot(m.x - at.x, m.z - at.z) };
  }
  return { x: b.x, z: b.z, d: gapTo(groundOf(b), m.x, m.z) };
}

/** the cells about home's middle (in cells, from it), nearest first — hearthFor's search */
const HEARTH_CELLS: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let i = -7; i <= 6; i++) for (let j = -7; j <= 6; j++) out.push([i + 0.5, j + 0.5]);
  return out.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
})();

/** G-06 · Where a thief at (x, z) takes the goods from with no store standing: home's middle — or, with the player
 *  having built over it, the open ground about it nearest it that he can get to, and only with none such the open
 *  ground nearest it at all (where the grid's way to the point ends; he batters his way to it). A keep's wall or
 *  corner over the point stops him half a metre off its face, out of reach of the point itself, while the grid's way
 *  ends beside it and navReachable says yes — he stood there for good, and the raid with him; and the nearest open
 *  ground by the grid's scan could lie inside a shut ring when as near lay outside it, where he had no wall to batter.
 *  (Before merging wave 71.) */
export function hearthFor(x: number, z: number): { x: number; z: number } {
  if (!navBlocked(HOME_X, HOME_Z)) return { x: HOME_X, z: HOME_Z };
  const grid = getNavGrid(null);
  for (const [i, j] of HEARTH_CELLS) {
    const at = grid.nearestWalkable(HOME_X + i * grid.cellSize, HOME_Z + j * grid.cellSize, 0);
    if (at && navReachable(x, z, at.x, at.z)) return at;
  }
  return grid.nearestWalkable(HOME_X, HOME_Z) ?? { x: HOME_X, z: HOME_Z };
}

/** whether there is room for a raider at a spot at home, or something keeps him from it */
const hasRoom = ({ x, z }: { x: number; z: number }): boolean => (
  roomFor(solidsBy(null, x, z), [], x, z, { r: ROOM, low: WALK_LOW, high: WALK_HIGH })
);
/** a piece that is a wall of the nook somebody is in is no farther from them than this (metres) */
const NOOK = 10;
/** Whether a piece is the first thing on the straight way to it from (x, z): one of those that shut in who is in a nook there. */
function isBefore(b: PlacedBuilding, x: number, z: number): boolean {
  const ground = groundOf(b), dx = ground.x - x, dz = ground.z - z;
  if (Math.hypot(dx, dz) > NOOK) return false;
  const met = barredAt(within(solidsIn(null), x, z, NOOK), x, z, dx, dz, { r: SLIM, low: WALK_LOW, high: WALK_HIGH });
  return met <= 1 && gapTo(ground, x + dx * met, z + dz * met) <= SLIM + 0.01;
}

/** a piece that keeps one part of the grid from another: the parts it has on its sides, and in what order such pieces are
 *  battered (`rank`: 0 the keep's gatehouse shut, 1 a gate of the player's shut, 2 a wall, 3 anything else of theirs) */
interface Between { readonly rank: number; readonly parts: readonly number[]; readonly stands: () => { x: number; z: number }[] }
/** the part of the grid that somebody in a nook of their own is in, of which it has no cell */
const NOOKS = -2;
/** How many of these pieces somebody has to get through to come to `goal` from each part of the grid that has one on its side,
 *  without going by way of `mine`. */
function throughHowMany(pieces: readonly Between[], goal: number, mine: number): Map<number, number> {
  const many = new Map([[goal, 0]]);
  for (let last = [goal], n = 1; last.length; n++) {
    const next = new Set(pieces.filter(({ parts }) => last.some((part) => parts.includes(part))).flatMap(({ parts }) => parts));
    last = [...next].filter((part) => part !== mine && !many.has(part));
    for (const part of last) many.set(part, n);
  }
  return many;
}

/** G-02 · the way a raider at (x, z) takes when he has none to his mark at (tx, tz) (the grid's word: navReachable): to the
 *  ground beside a piece he can batter through to it. Its pieces are the player's walls and shut gates and those of the
 *  keep, each of which keeps the parts of the grid on its sides from one another, or shuts in a mark that is in a nook of
 *  its own (NavGrid.isShutAway); and only if those do not lead him there, whatever else the player has set in his way. He
 *  goes for one on his own side behind which his mark is, or that leads on to it through the fewest others: the outer of
 *  two rings, and never a pen that only happens to stand in his way. Of several the keep's gatehouse standing shut, then
 *  (G-03) a shut gate of the player's, then the nearest: a way to at most SIEGE_RETARGETS of them is tried, in that order;
 *  with a way to none, straight at the nearest. There keepInReach has him batter it, and a breach, or the gate opened, gives
 *  him his way. Null when no piece keeps him from it: water does, or nothing. He stops short of the piece, and `ahead`
 *  further off, a rider (frame.ts's Route). */
export function siegeWay(
  st: Pick<GameState, 'keep' | 'sites' | 'buildings' | 'gateOpen'>, x: number, z: number, tx: number, tz: number, ahead = 0,
): { x: number; z: number }[] | null {
  const off = SIEGE_STAND + ahead, mine = navRegion(x, z), inANook = navShutAway(tx, tz), goal = inANook ? NOOKS : navRegion(tx, tz);
  if (goal === mine) return null;
  const away = (at: { x: number; z: number }) => Math.hypot(at.x - x, at.z - z);
  const partBy = (at: { x: number; z: number }) => (navBlocked(at.x, at.z) ? -1 : navRegion(at.x, at.z));
  const partsBy = (sides: { x: number; z: number }[]) => [...new Set(sides.map(partBy))].filter((part) => part !== -1);
  const pieces: Between[] = [];
  const site = siteById(st, KEEP_SITE_ID);
  for (const { id, kind } of site ? siteSockets(site) : []) {
    const gate = siteGate(site!, id);
    if (kind === 'centre' || !siteStands(site!, id) || gate === 'open') continue;
    const side = (inside: boolean, gap: number) => siteSocketOutside(site!, id, gap, inside)!;
    pieces.push({
      rank: gate === 'shut' ? 0 : 2, parts: partsBy([side(false, SIDE_PROBE), side(true, SIDE_PROBE)]),
      stands: () => [false, true].filter((inside) => partBy(side(inside, SIDE_PROBE)) === mine).map((inside) => side(inside, off)),
    });
  }
  const look = (b: PlacedBuilding, rank: number) => {
    const ground = groundOf(b), probes = facesOf(ground, SIDE_PROBE), parts = partsBy(probes);
    pieces.push({
      rank, parts: inANook && isBefore(b, tx, tz) ? [...parts, NOOKS] : parts,
      stands: () => facesOf(ground, off).filter((p, k) => partBy(probes[k]) === mine && hasRoom(p)),
    });
  };
  /** those he can batter, by how many more he then has to get through */
  const batters = () => {
    const many = throughHowMany(pieces, goal, mine);
    return pieces.flatMap(({ rank, parts, stands }) => {
      const more = parts.includes(mine) ? Math.min(...parts.map((part) => (part === mine ? Infinity : many.get(part) ?? Infinity))) : Infinity;
      const at = more === Infinity ? [] : stands();
      return at.length ? [{ more, rank, at: at.reduce((a, b) => (away(b) < away(a) ? b : a)) }] : [];
    });
  };
  for (const b of st.buildings) if (batterable(st, b)) look(b, isDoorLike(b.type) ? 1 : 2);
  let found = batters();
  // and with no walls and no gates that lead him there, whatever else shuts him out
  if (!found.length) {
    for (const b of st.buildings) if (isHomeBuilding(b) && !batterable(st, b) && !standsOpen(b, st.gateOpen) && isInTheWay(st, b)) look(b, 3);
    found = batters();
  }
  if (!found.length) return null;
  const tried = found.filter(({ at }) => navReachable(x, z, at.x, at.z)).sort((a, b) => a.more - b.more || a.rank - b.rank || away(a.at) - away(b.at));
  for (const { at } of tried.slice(0, SIEGE_RETARGETS)) {
    const way = findPath(x, z, at.x, at.z, HOME_NAV_CELLS);
    if (way) return [...way, at];
  }
  const least = Math.min(...found.map(({ more }) => more));
  return [found.filter(({ more }) => more === least).reduce((a, b) => (away(b.at) < away(a.at) ? b : a)).at];
}

export function nearestGuard(data: EnemyData, enemyAtHome: boolean): GuardFound {
  const m = data.mob;
  // homestead skirmish lines (AI wave 2): if a sworn defender stands
  // closer than the player, fight THEM — raids and night hunts become
  // real defender-vs-mob battles instead of everything beelining the
  // player. Tower-elevated defenders are out of ground reach (that's the
  // point of the tower) and Storm duels stay strictly player-vs-Storm.
  let defTarget: DefenderState | null = null;
  let defId = '';
  let defD = Infinity;
  // (away from home those who fight there beside the player: game/allies.ts)
  if (data.kind !== 'storm') {
    for (const [vid, dsd] of Object.entries(enemyAtHome ? defenderState : allyState)) {
      if (!enemyAtHome && (dsd as Ally).world !== data.world) continue;
      if (dsd.state === 'downed' || dsd.elevated) continue;
      const dd = Math.hypot(dsd.x - m.x, dsd.z - m.z);
      if (dd < 16 && dd < defD) { defD = dd; defTarget = dsd; defId = vid; }
    }
  }
  return { target: defTarget, id: defId, d: defD };
}

export function tamInReach(data: EnemyData): { target: { x: number; z: number } | null; d: number } {
  const m = data.mob;
  // Wave 25: Tam, the companion squire, is a real, always-postured
  // combat target — a rung below a sworn defender but a real target
  // BEFORE an incidental villager (placed between defTarget and
  // villagerTarget below), matching the plan's own capability ordering.
  // Unlike villagerTarget's stricter "only once already fighting" rule,
  // this uses defTarget's own "always valid while not downed" one — Tam
  // is combat-postured at all times (assist_leader's own `is_companion`
  // gate has no courage/proximity check to wait on), not an incidental
  // farmer who happened to pick a fight. Deliberately NOT gated on
  // enemyAtHome (Tam follows the player everywhere,
  // ai/sync/companionSync.ts) — gated instead on this mob's own world
  // matching Tam's own current region, the same per-instance isolation
  // `data.world` already enforces for every other check in this file.
  let companionTarget: { x: number; z: number } | null = null;
  let companionD = Infinity;
  if (data.kind !== 'storm') {
    const tam = agentManager.get(COMPANION_ID);
    const ccs = companionCombatState[COMPANION_ID];
    if (tam && ccs && ccs.state !== 'downed' && (data.world ?? null) === (tam.region ?? null)) {
      const dd = Math.hypot(tam.position.x - m.x, tam.position.z - m.z);
      if (dd < 16) { companionD = dd; companionTarget = { x: tam.position.x, z: tam.position.z }; }
    }
  }
  return { target: companionTarget, d: companionD };
}

export function nearestFighter(data: EnemyData, enemyAtHome: boolean): { target: { id: string; x: number; z: number } | null; d: number } {
  const m = data.mob;
  // Wave 21: an ORDINARY villager who has already chosen (via the AI
  // reasoner's own `engage_threat_villager`) to fight becomes a valid
  // raider target too — one rung below a sworn defender, same shape as
  // the defTarget loop just above. `peekCombatState(...).mode === 'engage'`
  // is the gate that matters: someone merely fleeing/working/hiding
  // stays untouchable exactly as before this wave, and the check is a
  // read-only peek (never creates an entry) so scanning every villager
  // here on every enemy's frame cannot itself populate that map.
  // Position comes from `villagerMobs` (the same live x/z Villagers.tsx
  // itself writes every frame), since villagerCombatState only tracks
  // HP/downed, not where the villager actually stands.
  let villagerTarget: { id: string; x: number; z: number } | null = null;
  let villagerD = Infinity;
  if (enemyAtHome && data.kind !== 'storm') {
    for (const [vid, vcs] of Object.entries(villagerCombatState)) {
      if (vcs.state === 'downed' || peekCombatState(vid)?.mode !== 'engage') continue;
      const vm = villagerMobs[vid];
      if (!vm) continue;
      const dd = Math.hypot(vm.x - m.x, vm.z - m.z);
      if (dd < 16 && dd < villagerD) { villagerD = dd; villagerTarget = { id: vid, x: vm.x, z: vm.z }; }
    }
  }
  return { target: villagerTarget, d: villagerD };
}

/** The mark: for a thief, his store (G-06: storeFor); else the first of a guard, Tam and a villager — in that order, not
 *  the nearest of them — who stands closer than the player, else the player (`d`); and, for a crossbow, whether its
 *  shot is blocked. A
 *  crossbow bolt lands only on a clear sightline. A raider whose mark — a guard, Tam, a villager or the player, as the
 *  chain picks — stands in range behind something turns to the nearest of them in range he can see, and with none
 *  closes in on his mark by a path round what stands between them, until he can see it; he used to stand there for
 *  good, and a guard with a bow behind a wall from him did the same (game/combat/sightline.ts). */
export function markFor(
  data: EnemyData, d: number,
  guard: GuardFound,
  tam: { target: { x: number; z: number } | null; d: number },
  fighter: { target: { id: string; x: number; z: number } | null; d: number },
  store: StoreFound | null = null,
): { mark: Mark; blocked: boolean } {
  // G-06 · a thief makes for the stores, whoever stands nearer — struck, he runs (step.ts)
  if (store) return { mark: 'store', blocked: false };
  let mark: Mark = guard.target && guard.d < d ? 'def'
    : tam.target && tam.d < d ? 'companion'
    : fighter.target && fighter.d < d ? 'villager' : 'player';
  let blocked = false;
  if (data.ranged) {
    const world = data.world ?? null;
    const at = {
      def: guard.target && guardAt(guard.target),
      companion: tam.target && onGround(world, tam.target),
      villager: fighter.target && onGround(world, fighter.target),
      player: sought(),
    };
    const away = { def: guard.d, companion: tam.d, villager: fighter.d, player: d };
    ({ target: mark, blocked } = aimFor(
      mark, (['def', 'companion', 'villager', 'player'] as const).filter((k) => at[k]),
      (k) => away[k], RANGED_RANGE,
      (k) => inSight(feetOf(data.mob), at[k]!, world),
    ));
  }
  return { mark, blocked };
}

/** the floor of a castle's wall is as high as another's by so much at the most, and nobody up there goes farther along it to a
 *  guard than this (metres) */
const SAME_FLOOR = 0.5, ALONG_THE_WALL = 8;

/** The nearest guard whom a raider who has climbed the castle's wall can come to up there: the one posted on it, or any other
 *  who has gone up to him. (To those on the ground a guard up on a wall is out of reach: nearestGuard.) */
export function guardOnMyWall(m: Mob, st: Pick<GameState, 'villagers'>): GuardFound {
  const found: GuardFound = { target: null, id: '', d: ALONG_THE_WALL };
  for (const who of m.elevated ? st.villagers : []) {
    const { id } = who, guard = guardsHome(who) ? defenderState[id] : undefined;
    if (!guard?.elevated || guard.state === 'downed' || Math.abs(guard.y - (m.postY ?? 0)) > SAME_FLOOR) continue;
    const d = Math.hypot(guard.x - m.x, guard.z - m.z);
    if (d < found.d) Object.assign(found, { target: guard, id, d });
  }
  return found.target ? found : { ...found, d: Infinity };
}
