// G-16b · besieging an outlaw band's stronghold: the first siege, and the first time the engines attack.
//
// A band whose stronghold has no way in (siegeCamp.ts's strongholdWayIn: from 4 its gatehouse shut and every piece
// standing — or a band beaten back from 4, to 3 or below, behind the walls it kept) is BESIEGED; one with a way in is
// stormed as a camp is (hideoutAssault.ts). The siege, in order:
// - the CAMP — raised by the player with E held at its marker, 26 m out before the gate on the gate's own axis (stepped
//   out to 34 m where that ground fails): no claim needed, and not over another major event. Its tent behind it is where
//   crews are hired, its banner beside it where the siege is struck;
// - the TRAIN deployed at the marker, one E held a piece: each engine finished at home grants one copy (siegeCamp.ts's
//   siegeTrain) — no entity survives travel, so the copy is stood free (standPieces, a `gift` and the siege's: siegeOf),
//   never saved, and packed away when the siege ends. Each is laid on the next bearing off the gate's axis, alternating
//   sides from 15° to 45°, at the distance from which what it throws comes down on the gate's centre over the bake
//   (siegeSpot), its front to the gate; a ram before the gate for the player to push;
// - CREWS hired at the camp's tent for gold (the mercenaries, OD-04 (A): an automatic emplacement's credit), each manning the
//   next firing copy for the rest of the siege and loosing it at the gate as it reloads, for nothing but the gold —
//   while the band SALLIES at the player every SALLY_EVERY s, and mans its gate and walls as ever;
// - the BREACH (the stronghold has a way in: the gatehouse in ruins, burst by a ram, or any piece down): the crews stand
//   down, and the storm (hideoutAssault.ts's stormHideout at its waves) begins as the player is within its radius of the
//   camp's fire (by a margin: STORM_HANDOFF) — the siege's major event on until then, so the storm's own start cannot come first.
// It ends WON with the storm (the band burnt out: hideoutAssault.ts's win), ABANDONED at the banner, LOST BY LEAVING
// (Return home, held: the battering stands until the band's next dawn) or BY A KNOCK-OUT (ended through knockOutHooks.ts
// before the knock-out's own dawn, which mends the walls) — a band beaten back below 3 mends nothing, at any dawn. While it runs the band's growth and its dawn mend are held
// (store/slices/hideoutSlice.ts), and no home raid begins.
import { useGameStore, type GameState } from './store/gameStore';
import { useEnemyStore } from './combat';
import { audio } from '@/lib/audio';
import { exposeDebug } from '@/lib/debugHooks';
import { ownToWorld } from '@/lib/math';
import { capital, counted } from '@/lib/words';
import { BUILDABLE_BY_ID, placedAt, sizeFor, standsAt } from './data/buildables';
import { buildingsIn } from './byWorld';
import { SIEGE_TENT } from './data/dressing';
import { halvesOf, lookOf, turnToLook } from './data/fronts';
import { CAMP_FIRE, HIDEOUT_AT, type HideoutSite } from './data/hideouts';
import { STRONGHOLD_GATE, STRONGHOLD_SIZE, STRONGHOLD_STRENGTH } from './data/stronghold';
import { siteById, siteMaxHp, siteSocketWorld, siteStands, type SocketSite } from './sites/sites';
import { campPoint } from './strongholds';
import { hideoutOf } from './hideouts';
import { withoutBuildings } from './buildingRecords';
import { STORM_RADIUS, campGround, stormHideout } from './hideoutAssault';
import { assaultState, type AssaultWords } from './assault';
import { majorEventOn, type MajorEvent } from './majorEvents';
import { fireEngine, LOST_AFTER } from './siege';
import { firesCopy, nextInTrain, siegeAt, siegeState, siegeTrain, strongholdWayIn, type Siege, type TrainRow } from './siegeCamp';
import { bring, crewSpot, engineAt, fly, loose, newEngine, SHOT_R, spotAhead, spotOn, type EngineAtWork, type Spot } from './engines';
import { yawTo } from './facing';
import { crewState, leaveEngine } from './crew';
import { cartState } from './carts';
import { spawnDue } from './waveDefense';
import { getNavGridOrNull } from './navgrid';
import { playerState } from './playerState';
import { getMountedRegion, visitedGroundAt, visitedValley } from './ground';
import { onSessionReset } from './store/sessionHooks';
import { onKnockOut } from './knockOutHooks';
import type { PlacedBuilding } from './types';
import type { Target } from './interaction/types';
import { gameClock } from './clock';

/** the camp's marker: this far out from the gate's centre on its axis, stepped out CAMP_STEP at a time to CAMP_OUT_MAX
 *  where the ground there fails */
export const CAMP_OUT = 26;
const CAMP_OUT_MAX = 34;
const CAMP_STEP = 2;
/** the banner stands this far to the side of the marker (the rest of the camp: data/dressing.ts's SIEGE_CAMP) */
const BANNER_SIDE = 3.5;
/** a ram is deployed this far out before the gate's centre, on its axis, for the player to push */
export const RAM_OUT = 9;
/** seconds E is held to raise the camp, deploy the next of the train, strike the camp — and to go home mid-siege */
export const SIEGE_HOLD = 1.5;
/** gold a strength of the band a crew is hired for: 60 at 4, 75 at 5 — four crews cost more than its bounty */
export const CREW_PRICE_PER_STRENGTH = 15;
/** the storm is begun at the breach once the player is this far from the camp's fire: within its radius (STORM_RADIUS),
 *  by a margin — begun at 59 m, a step after a sally's man lost it as 'fled' (the camp stands some 39 m out) */
export const STORM_HANDOFF = STORM_RADIUS - 10;
/** the band sallies this often (s), a party of sallySize, from the strip outside its walls on the camp's side */
export const SALLY_EVERY = 40;
const SALLY_STRIP: [number, number] = [16.5, 20];
const SALLY_CLEAR = 12;
const SALLY_ALERT = 120;
/** an engine's bearings off the gate's axis, in the order they are tried (degrees): from 15° out to 45°, 2.5° apart,
 *  either side by turns — fine enough that a cannon packs in between two large engines — and the reach tried on each (m) */
const BEARINGS = Array.from({ length: 13 }, (_, i) => 15 + i * 2.5).flatMap((d) => [d, -d]);
const REACH: [number, number] = [12, 24];
const REACH_STEP = 0.25;
/** how near the gate's centre a shot must burst for a spot to stand (its blast reaches 3.2 m) */
export const ON_GATE = 1.5;
/** a deployed piece stands clear of the next by twice this: its footprint, with its crew, grown by it */
const CLEARANCE = 0.5;
/** how fast a hired crew turns its engine (radians a second) */
const CREW_TURNS = 1.6;
/** the way up to the gate is kept clear of engines: this far either side of its axis */
const LANE_HALF = 2;

/** the party a band sallies with at `strength`: one at 3 (and a band beaten back below it), two at 4, three at 5 */
export const sallySize = (strength: number): number => Math.max(1, Math.min(3, strength - 2));

/** the band at the player's destination, and its stronghold */
function bandAt(st: Pick<GameState, 'destination' | 'hideouts' | 'sites' | 'keep'>) {
  const site = st.destination ? HIDEOUT_AT[st.destination] : undefined;
  if (!site) return null;
  return { site, walls: siteById(st, site.id), strength: hideoutOf(st.hideouts, site.destination)?.strength ?? 0 };
}

/** whether the band at the player's destination can be besieged: walled, its walls with no way in, and a band there —
 *  at any strength: one beaten back below 3 keeps the walls it raised, and behind them whole it cannot be stormed */
function besiegeable(st: GameState): { site: HideoutSite; walls: SocketSite; strength: number } | null {
  const band = bandAt(st);
  if (!band?.walls || band.strength < 1 || strongholdWayIn(band.walls)) return null;
  return band as { site: HideoutSite; walls: SocketSite; strength: number };
}

/** the gate of a band's stronghold, and the way out from it (a unit step): its socket's own place, turned with the site */
export function gateLine(walls: SocketSite): { gate: { x: number; z: number }; out: { x: number; z: number } } {
  const g = siteSocketWorld(walls, STRONGHOLD_GATE)!;
  const d = Math.hypot(g.x - walls.x, g.z - walls.z);
  return { gate: { x: g.x, z: g.z }, out: { x: (g.x - walls.x) / d, z: (g.z - walls.z) / d } };
}

/** what an engine is set up against: the middle of the gate, the way out from it (a unit step), and what is behind it already */
export interface Front { gate: { x: number; z: number }; out: { x: number; z: number }; within: (x: number, z: number) => boolean }
export const frontOf = (walls: SocketSite): Front => ({ ...gateLine(walls), within: (x, z) => inSquare(walls, x, z, 1) });

/** the ground under (x, z) as a search reads it: undefined where none is known */
export type FloorAt = (x: number, z: number) => number | undefined;

/** Where what an engine of `type` throws bursts on the ground that `floorAt` gives: one that stands at `at` with its front
 *  along `look`, aimed as its crew aims it (engines.ts's spotAhead), frame by frame of `dt` seconds as siege.ts has it fly.
 *  Null over ground not known, or if it is lost. */
export function landing(type: string, at: Spot, look: number, floorAt: FloorAt, dt = 1 / 60): { x: number; z: number } | null {
  const engine = newEngine(type, at, look), aim = spotAhead(engine, look);
  bring(engine, aim, Infinity, 1);
  const shot = loose(engine, aim);
  for (let t = 0; t < LOST_AFTER; t += dt) {
    fly(shot, dt);
    const { x, y, z } = shot.pos, floor = floorAt(x, z);
    if (floor === undefined) return null;
    if (y <= floor + SHOT_R) return { x, z };
  }
  return null;
}

/** how far behind an engine that nobody mans its hired man stands (metres, from the end of it) */
const BEHIND = 0.5;
/** where the hired man is who works an engine, as it stands now: in its crew's place, or behind one that has none */
export const manAt = (e: EngineAtWork): Spot & { seated: boolean } => (
  crewSpot(e) ?? { ...spotOn(e, { ahead: -halvesOf(e.type).along - BEHIND, left: 0, up: 0 }), seated: false }
);

/** the ground something takes: its middle, the way it looks (facing.ts), and how far it reaches from there to every side */
export interface Footprint { x: number; z: number; look: number; ahead: number; behind: number; left: number; right: number }

/** the room a man takes beside an engine (metres, from his middle) */
const ELBOW_ROOM = 0.4;

/** the ground an engine of `type` at (x, z) takes, its front along `look`, and the man at it */
export function footprintOf(type: string, x: number, z: number, look: number): Footprint {
  const { along, across } = halvesOf(type), man = manAt(newEngine(type, { x: 0, y: 0, z: 0 }, 0)); // (-z is ahead there, -x left)
  return {
    x, z, look, ahead: Math.max(along, ELBOW_ROOM - man.z), behind: Math.max(along, ELBOW_ROOM + man.z),
    left: Math.max(across, ELBOW_ROOM - man.x), right: Math.max(across, ELBOW_ROOM + man.x),
  };
}

/** a footprint's four corners, grown by `grow` */
function corners(f: Footprint, grow = 0): [number, number][] {
  const s = Math.sin(f.look), c = Math.cos(f.look), ahead = f.ahead + grow, behind = -f.behind - grow, left = f.left + grow, right = -f.right - grow;
  return [[ahead, left], [ahead, right], [behind, right], [behind, left]].map(([a, l]) => [f.x - s * a - c * l, f.z - c * a + s * l]);
}

/** whether two convex quads overlap (separating axes) */
function quadsOverlap(p: [number, number][], q: [number, number][]): boolean {
  for (const poly of [p, q]) {
    for (let i = 0; i < 4; i++) {
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % 4];
      const nx = az - bz, nz = bx - ax;
      const span = (pts: [number, number][]) => pts.map(([x, z]) => x * nx + z * nz);
      const s = span(p), t = span(q);
      if (Math.max(...s) < Math.min(...t) || Math.max(...t) < Math.min(...s)) return false;
    }
  }
  return true;
}

/** whether (x, z) lies inside the stronghold's square, grown by `grow` */
function inSquare(walls: SocketSite, x: number, z: number, grow: number): boolean {
  const rot = walls.rot ?? 0, c = Math.cos(rot), s = Math.sin(rot), dx = x - walls.x, dz = z - walls.z;
  const half = STRONGHOLD_SIZE / 2 + grow;
  return Math.abs(dx * c - dz * s) < half && Math.abs(dx * s + dz * c) < half;
}

/** The camp's marker before a stronghold: CAMP_OUT from the gate's centre on its axis, stepped out CAMP_STEP at a time
 *  to CAMP_OUT_MAX until the ground there is known and walkable — null with none. */
export function campSpot(walls: SocketSite, floorAt: FloorAt, walkable: (x: number, z: number) => boolean) {
  const { gate, out } = gateLine(walls);
  for (let r = CAMP_OUT; r <= CAMP_OUT_MAX; r += CAMP_STEP) {
    const x = gate.x + out.x * r, z = gate.z + out.z * r;
    const y = floorAt(x, z);
    if (y !== undefined && walkable(x, z)) return { x, z, y };
  }
  return null;
}

/** The banner's place beside the camp's marker, to the side of the gate's axis, and the tent's (where crews are hired)
 *  behind it the other way: far enough apart that what is asked at each is never the other's. */
export const campPlaces = (walls: SocketSite, camp: { x: number; z: number; y: number }) => placesAbout(gateLine(walls).out, camp);
/** ...or before any gate, by the way out from it */
export function placesAbout(out: { x: number; z: number }, camp: { x: number; z: number; y: number }) {
  const marker = { ...camp, turn: Math.atan2(out.x, out.z) };
  return {
    banner: { ...ownToWorld(marker, BANNER_SIDE, 0), y: camp.y },
    tent: { ...ownToWorld(marker, SIEGE_TENT.x, SIEGE_TENT.z), y: camp.y },
  };
}

/** Where on the ground along one bearing off the gate's axis (degrees) what an engine of `type` throws comes down on the gate's
 *  centre, or nearest to it, 12-24 m out; null where none of it does. */
interface Reach { x: number; z: number; y: number }
function reachOn({ front: { gate, out }, type, floorAt }: { front: Front; type: string; floorAt: FloorAt }, deg: number): Reach | null {
  const a = (deg * Math.PI) / 180;
  // the bearing turned off the way out
  const bx = out.x * Math.cos(a) + out.z * Math.sin(a), bz = -out.x * Math.sin(a) + out.z * Math.cos(a);
  let best: (Reach & { miss: number }) | null = null;
  for (let r = REACH[0]; r <= REACH[1] + 1e-9; r += REACH_STEP) {
    const x = gate.x + bx * r, z = gate.z + bz * r;
    const y = floorAt(x, z);
    if (y === undefined) continue;
    const burst = landing(type, { x, y, z }, yawTo({ x, z }, gate), floorAt);
    if (!burst) continue;
    const miss = Math.hypot(burst.x - gate.x, burst.z - gate.z);
    if (miss <= ON_GATE && (!best || miss < best.miss)) best = { x, z, y, miss };
  }
  return best;
}

/** Where the next engine of `type` is deployed before a stronghold: on the first bearing (BEARINGS) at which what it
 *  throws, from a place on it 12-24 m out over `floorAt` to the gate's centre, bursts within ON_GATE of it (the nearest
 *  burst on that bearing kept) — its ground known and walkable under it and its corners, outside the stronghold's
 *  square, off the way up to the gate and the camp, and clear of the pieces `standing` by twice CLEARANCE. Its place,
 *  the ground there and the way its front looks, at the gate, or null with no bearing that stands. (`reach`: what
 *  reachOn has found on a bearing, for whoever asks again and again.) */
export function siegeSpot(p: {
  walls?: SocketSite; front?: Front; type: string; standing: readonly Footprint[]; camp: { x: number; z: number };
  floorAt: FloorAt; walkable: (x: number, z: number) => boolean; reach?: (bearing: number) => Reach | null;
}): { x: number; z: number; y: number; look: number; bearing: number } | null {
  const front = p.front ?? frontOf(p.walls!), { gate, within } = front, { reach = (deg) => reachOn({ ...p, front }, deg) } = p;
  // the way up and the camp, kept clear: a strip on the axis from the gate's face out past the camp
  const campOut = Math.hypot(p.camp.x - gate.x, p.camp.z - gate.z), look = yawTo(gate, p.camp), aside = BANNER_SIDE + 1.5;
  const lane: Footprint = { x: gate.x, z: gate.z, look, left: LANE_HALF, right: LANE_HALF, ahead: campOut + 4, behind: -1 };
  const camp: Footprint = { x: p.camp.x, z: p.camp.z, look, left: aside, right: aside, ahead: 5, behind: 1.5 };
  const kept = [lane, camp, ...p.standing].map((f) => corners(f, CLEARANCE));
  for (const deg of BEARINGS) {
    const best = reach(deg);
    if (!best) continue;
    const at = yawTo(best, gate);
    const f = footprintOf(p.type, best.x, best.z, at);
    const quad = corners(f);
    const ground = [[best.x, best.z] as [number, number], ...quad];
    if (!ground.every(([x, z]) => p.floorAt(x, z) !== undefined && p.walkable(x, z))) continue;
    if (quad.some(([x, z]) => within(x, z))) continue;
    const mine = corners(f, CLEARANCE);
    if (kept.some((q) => quadsOverlap(mine, q))) continue;
    return { x: best.x, z: best.z, y: best.y, look: at, bearing: deg };
  }
  return null;
}

// ---- the bake under it all, as the search reads it ----

/** the bake's ground at the player's destination: undefined until it is laid there, and where there is none */
export const bakeFloor = (destination: string): FloorAt => (x, z) => (
  getMountedRegion() === destination ? visitedGroundAt(x, z) ?? undefined : undefined
);

/** whether the player's people can walk (x, z) at `destination`: in its valley and, where the destination's grid has it,
 *  on a walkable cell of it */
export function bakeWalkable(destination: string): (x: number, z: number) => boolean {
  const valley = visitedValley(destination);
  const grid = getNavGridOrNull(destination);
  return (x, z) => !!valley?.holds(x, z) && (!grid?.inBounds(x, z) || grid.isWalkable(x, z));
}

/** each band's camp marker as it was found a moment ago */
const markers = new Map<string, { at: { x: number; z: number; y: number } | null; t: number }>();
onSessionReset(() => markers.clear());
/** ...which is looked for again after so long (ms): the player may have built there meanwhile */
const LOOKED = 1000;

/** how far from anything the player has built each part of the camp is to be (metres) */
const CAMP_CLEAR = 1.5;
/** whether something of the player's stands where any part of the camp would, if its marker is at (x, z) */
function builtOver(destination: string, walls: SocketSite, marker: { x: number; z: number }): boolean {
  const { banner, tent } = campPlaces(walls, { ...marker, y: 0 });
  return buildingsIn(useGameStore.getState().buildings, destination).some((b) => {
    const [w, d] = sizeFor(b.type, b.rot);
    return !b.siegeOf && [marker, banner, tent].some(({ x, z }) => Math.abs(b.x - x) < w / 2 + CAMP_CLEAR && Math.abs(b.z - z) < d / 2 + CAMP_CLEAR);
  });
}

function markerOf(destination: string, walls: SocketSite): { x: number; z: number; y: number } | null {
  const was = markers.get(destination);
  const now = gameClock.now();
  if (was && now - was.t < LOOKED) return was.at;
  if (getMountedRegion() !== destination) return null;
  const walkable = bakeWalkable(destination);
  const at = campSpot(walls, bakeFloor(destination), (x, z) => walkable(x, z) && !builtOver(destination, walls, { x, z }));
  markers.set(destination, { at, t: now });
  return at;
}

// ---- the siege ----

/** what a siege cannot be raised over, said */
export const BUSY: Record<MajorEvent, string> = {
  raid: 'raiders are after your homestead', cedricSiege: 'Cedric besieges your homestead',
  cedricFinalStand: 'Cedric makes his final stand', dragon: 'a dragon is near your homestead', blackDragon: 'the black dragon is near your homestead',
  settlementRaid: 'one of your settlements is being raided', assault: 'you are attacking a camp', siege: 'a siege is under way', castleSiege: 'the Rival Castle is under siege', lastBattle: 'the last battle is being fought',
};

/** the copies deployed at the siege at `destination`, in the order they were */
export function siegeCopies(st: Pick<GameState, 'buildings'>, destination: string): PlacedBuilding[] {
  return st.buildings.filter((b) => b.siegeOf === destination);
}

/** E held at the marker before a besieged stronghold: the camp raised — not over another major event */
export function raiseSiegeCamp(): boolean {
  const st = useGameStore.getState();
  const band = besiegeable(st);
  if (!band || siegeState.on) return false;
  const busy = majorEventOn();
  if (busy) {
    st.notify(`You cannot begin a siege while ${BUSY[busy]}.`);
    return false;
  }
  const camp = markerOf(band.site.destination, band.walls);
  if (!camp) return false;
  siegeState.on = {
    destination: band.site.destination, stage: 'camp', camp, ...campPlaces(band.walls, camp), crews: [],
    sally: { spawnTimer: SALLY_EVERY },
  };
  audio.play('horn', 0.7);
  st.notify(`Your siege camp stands in front of the gate of ${band.site.band}. Set up your engines here, and hire crews at the tent.`, true, 'flag');
  return true;
}

/** what of a siege's train is set up next, and where */
interface SetUp { row: TrainRow; spot: { x: number; z: number; y: number; look: number } }
/** what has been worked out for a siege, by its camp: how far each kind of engine has to stand off on each bearing, which its ground says and
 *  nothing changes; and what is set up next, as of a moment ago */
const workedOut = new WeakMap<object, { reach: Map<string, Reach | null>; plan?: { of: string; t: number; next: readonly SetUp[] } }>();
/** so many bearings of one kind of engine are looked into in one frame: some fifty shots are flown over the ground on each */
const BEARINGS_A_FRAME = 2;

/** All of the train that there is still a place for, in the order it is set up (siegeCamp.ts's siegeTrain): a ram before the
 *  gate, and any other engine where what it throws reaches the gate (siegeSpot). One that there is no ground for is passed
 *  over, whatever else is left (a castle's turret with its catapult is 7.9 m wide, and a cannon may still go in by the
 *  gate's way up). Null while it is still being worked out: at most `atOnce` bearings are looked into for one call. */
function setUpNext(st: GameState, destination: string, front: Front, camp: { x: number; z: number }, atOnce = Infinity): readonly SetUp[] | null {
  if (getMountedRegion() !== destination) return null;
  const known = workedOut.get(camp) ?? { reach: new Map<string, Reach | null>() };
  workedOut.set(camp, known);
  const copies = siegeCopies(st, destination), train = siegeTrain(st.buildings, destination), now = gameClock.now();
  const of = JSON.stringify([train.map((r) => [r.type, r.home, r.out]), copies.map(({ id, x, z }) => [id, x, z])]);
  if (known.plan?.of === of && now - known.plan.t < LOOKED) return known.plan.next;

  const floorAt = bakeFloor(destination), walkable = bakeWalkable(destination);
  const standing = copies.filter(firesCopy).map((b) => {
    const { x, z, turn } = standsAt(b);
    return footprintOf(b.type, x, z, lookOf(b.type, turn));
  });
  let rams = copies.length - standing.length, looks = 0;
  const spotFor = (type: string): SetUp['spot'] | null => {
    if (firesCopy({ type })) {
      const reach = (deg: number): Reach | null => {
        const key = `${type} ${deg}`;
        if (!known.reach.has(key)) {
          if (++looks > atOnce) return null;
          known.reach.set(key, reachOn({ front, type, floorAt }, deg));
        }
        return known.reach.get(key)!;
      };
      const spot = siegeSpot({ front, type, camp, floorAt, walkable, standing, reach });
      if (looks > atOnce) return null;
      if (spot) standing.push(footprintOf(type, spot.x, spot.z, spot.look));
      return spot;
    }
    const spot = ramSpot(front, rams, floorAt);
    if (spot) rams++;
    return spot;
  };
  const next: SetUp[] = [];
  for (const row of train) {
    for (let left = row.home - row.out; left > 0; left--) {
      const spot = spotFor(row.type);
      if (looks > atOnce) return null;
      if (!spot) break; // (nor is there one for another of its kind)
      next.push({ row, spot });
    }
  }
  known.plan = { of, t: now, next };
  return next;
}

/** E held at the camp's marker: the next of the train deployed */
export function deployNext(): boolean {
  const st = useGameStore.getState();
  const s = siegeAt(st.destination);
  const walls = s && bandAt(st)?.walls;
  if (!s || s.stage !== 'camp' || !walls) return false;
  return deployFrom(st, s.destination, frontOf(walls), s.camp);
}

/** The next of the train set up against a gate at `destination`, from the camp before it: whether there was one, and a place. */
export function deployFrom(st: GameState, destination: string, front: Front, camp: { x: number; z: number }): boolean {
  const left = nextInTrain(siegeTrain(st.buildings, destination));
  if (!left) return false;
  const plan = setUpNext(st, destination, front, camp);
  if (!plan) return false;
  const [next] = plan;
  if (!next) {
    st.notify(`There is no place left from which the ${left.row.name} could reach the gate.`);
    return false;
  }
  const { row, spot } = next;
  const at = placedAt(row.type, { ...spot, turn: turnToLook(row.type, spot.look) });
  st.standPieces(destination, [{ type: row.type, ...at, gift: true, siegeOf: destination }]);
  audio.playAt('brick_link', spot.x, spot.z, 0.8);
  st.notify(firesCopy(row)
    ? `The ${row.name} is aimed at the gate. Man it yourself${destination in HIDEOUT_AT ? ', or hire a crew for it at the tent' : ''}.`
    : `The ${row.name} stands in front of the gate. Push it to the gatehouse!`);
  return true;
}

/** where the next ram stands beside so many others: before the gate, on its axis, and a second to the side of the first */
function ramSpot({ gate, out }: Front, rams: number, floorAt: FloorAt) {
  const side = rams === 0 ? 0 : (rams % 2 ? 1 : -1) * 4 * Math.ceil(rams / 2);
  const x = gate.x + out.x * RAM_OUT + out.z * side, z = gate.z + out.z * RAM_OUT - out.x * side, y = floorAt(x, z);
  return y === undefined ? null : { x, z, y, look: Math.atan2(out.x, out.z) }; // (back along the way out)
}
/** A ram that is lent to the player for a siege, before the gate. */
export function standRam(st: GameState, destination: string, front: Front, type: string): void {
  const spot = ramSpot(front, siegeCopies(st, destination).filter((b) => !firesCopy(b)).length, bakeFloor(destination));
  if (spot) st.standPieces(destination, [{ type, ...placedAt(type, { ...spot, turn: turnToLook(type, spot.look) }), gift: true, siegeOf: destination }]);
}

/** What is offered at a camp's marker: the very engine that is set up next there, or why none is (`done`: with none left). Null
 *  until that is known: where they can go takes some working out, which is begun as one comes near. */
export function setUpOffer(st: GameState, destination: string, front: Front, camp: { x: number; z: number }, done: string): Pick<Target, 'duration' | 'actionable' | 'label'> | null {
  const plan = Math.hypot(playerState.x - camp.x, playerState.z - camp.z) <= 4 * CAMP_READ && setUpNext(st, destination, front, camp, BEARINGS_A_FRAME);
  if (!plan) return null;
  const [next, ...more] = plan, left = nextInTrain(siegeTrain(st.buildings, destination));
  // (`left`: those there is a place for and those there is none for)
  const after = more.length ? `${more.length} more after it` : left?.more ? 'the last one there is room for' : 'your last engine';
  return next ? { duration: SIEGE_HOLD, actionable: true, label: `Set up the ${next.row.name} (${after})` }
    : { duration: 0, actionable: false, label: left ? 'There is no room left for another of your engines' : done };
}

/** a crew's price at the siege of a band of `strength` */
export const crewPrice = (strength: number): number => CREW_PRICE_PER_STRENGTH * strength;

/** the copies the hired crews work: but the one the player crews himself (its crew stands aside) */
const crewedCopies = (st: Pick<GameState, 'buildings'>, s: Siege): PlacedBuilding[] => (
  siegeCopies(st, s.destination).filter((b) => s.crews.includes(b.id) && b.id !== crewState.engineId)
);

/** the firing copy the next crew hired takes up: the first deployed that has none */
function unmanned(st: GameState, s: Siege): PlacedBuilding | undefined {
  return siegeCopies(st, s.destination).find((b) => firesCopy(b) && !s.crews.includes(b.id));
}

/** E at the camp's tent: a crew hired for gold to man the next firing copy for the rest of the siege — paid as a
 *  purchase is (buyOffer's way: no lifetime gold taken back), and not paid back */
export function hireCrew(): boolean {
  const st = useGameStore.getState();
  const s = siegeAt(st.destination);
  const band = bandAt(st);
  if (!s || s.stage !== 'camp' || !band) return false;
  const price = crewPrice(band.strength);
  const copy = unmanned(st, s);
  if (!copy || (st.inventory.gold ?? 0) < price) return false;
  useGameStore.setState({ inventory: { ...st.inventory, gold: (st.inventory.gold ?? 0) - price }, dirty: true });
  s.crews.push(copy.id);
  audio.play('treasure', 0.6);
  st.notify(`You hire a crew for ${price} gold. They will keep shooting at the gate with the ${BUILDABLE_BY_ID[copy.type]?.name ?? 'engine'}.`, true, 'people');
  return true;
}

/** how a siege ended */
export type SiegeEnd = 'won' | 'lost' | 'abandoned' | 'left' | 'knocked';

/** What was set up for the siege at `destination` is packed away again: how much that was. */
export function packUp(st: GameState, destination: string): number {
  const packed = new Set(siegeCopies(st, destination).map((b) => b.id));
  if (crewState.engineId && packed.has(crewState.engineId)) leaveEngine();
  if (cartState.pushingId && packed.has(cartState.pushingId)) cartState.pushingId = null;
  if (cartState.hitchedId && packed.has(cartState.hitchedId)) cartState.hitchedId = null;
  // (and with them the record of any blow one took: a crew's shot bursts within 3.2 m of a ram let go at the gate)
  if (packed.size) useGameStore.setState({ ...withoutBuildings(st, packed), dirty: true });
  return packed.size;
}

/** The siege ended: its copies packed away (the player stepped down from one, a ram let go), its crews dismissed with
 *  their gold, its sallies over. What the band's walls took stands until its next dawn. */
export function endSiege(why: SiegeEnd): void {
  const s = siegeState.on;
  if (!s) return;
  siegeState.on = null;
  const st = useGameStore.getState();
  const packed = packUp(st, s.destination);
  const band = HIDEOUT_AT[s.destination].band;
  // a band of 3 or more mends its walls at its next dawn (strongholds.ts's fortifiedSites); one beaten back below 3 keeps
  // them as they stand, battered or not, until it is 3 again
  const mends = (hideoutOf(st.hideouts, s.destination)?.strength ?? 0) >= STRONGHOLD_STRENGTH;
  const { hp = {}, ruined = {} } = siteById(st, HIDEOUT_AT[s.destination].id) ?? {};
  const hurt = Object.keys(hp).length + Object.keys(ruined).length > 0; // (whole walls want no word)
  const walls = !hurt ? '' : mends ? ` ${capital(band)} will repair their walls at dawn.` : ` ${capital(band)} are too few now to repair their walls.`;
  const engines = packed ? ` Your engines are packed away${s.crews.length ? ', and your crews go home' : ''}.` : '';
  const said: Partial<Record<SiegeEnd, string>> = {
    won: `The siege is over.${engines}`,
    lost: `The siege is over.${engines}`,
    abandoned: `You take down your siege camp.${engines}${walls}`,
    left: `You give up the siege.${engines}${walls}`,
  };
  if (said[why]) st.notify(said[why]!, true, 'flag');
}

// a siege he is knocked out in is lost with the fight (combat/playerDamage.ts runs this before the dawn he wakes to)
onKnockOut(() => endSiege('knocked'));

/** One frame of the siege under way (SiegeCamp.tsx): ended if the player has left its destination; the breach seen
 *  and the storm begun as he comes within its radius of the fire; the crews at their engines and the band's sallies while
 *  the camp stands before a gate that holds — loosed only while he is there with its bake mounted, where a shot bursts on
 *  the ground. */
export function tickSiege(dt: number): void {
  const s = siegeState.on;
  if (!s) return;
  const st = useGameStore.getState();
  if (st.destination !== s.destination) {
    endSiege('left');
    return;
  }
  const band = bandAt(st)!;
  if (s.stage === 'storming') {
    if (!assaultState.on) endSiege(band.strength === 0 ? 'won' : 'lost');
    return;
  }
  if (s.stage === 'camp' && (!band.walls || strongholdWayIn(band.walls))) {
    s.stage = 'breached';
    s.crews = [];
    audio.play('horn', 0.8);
    st.notify('There is a way into the stronghold! Go in and attack!', true, 'gate');
  }
  if (s.stage === 'breached') {
    const fire = campPoint(band.site, CAMP_FIRE);
    if (Math.hypot(playerState.x - fire.x, playerState.z - fire.z) <= STORM_HANDOFF && stormHideout(s.destination, 'waves')) s.stage = 'storming';
    return;
  }
  if (getMountedRegion() !== s.destination) return;
  for (const b of crewedCopies(st, s)) {
    const engine = engineAt(b), aim = spotAhead(engine, engine.stands);
    if (bring(engine, aim, CREW_TURNS, dt)) fireEngine(b, false, aim);
  }
  if (spawnDue(s.sally, dt, 0, 1, SALLY_EVERY)) sally(band.site, band.strength);
}

/** a place for one of the band's sally on the camp's side, outside its walls (the strip SALLY_STRIP out from its
 *  middle, on its own ground) and clear of the player; null with none found */
export function sallySpot(site: HideoutSite): { x: number; z: number } | null {
  for (let i = 0; i < 12; i++) {
    const u = (Math.random() * 2 - 1) * STRONGHOLD_SIZE / 2;
    const v = SALLY_STRIP[0] + Math.random() * (SALLY_STRIP[1] - SALLY_STRIP[0]);
    const p = campPoint(site, [u, v]);
    if (Math.hypot(p.x - playerState.x, p.z - playerState.z) < SALLY_CLEAR) continue;
    if (campGround(site, p.x, p.z)) return p;
  }
  return null;
}

/** the band sallies: its party (sallySize) out on the camp's side, coming on at the player — bandits, as any of its men,
 *  a share of them with crossbows */
function sally(site: HideoutSite, strength: number): void {
  const enemies = useEnemyStore.getState();
  let out = 0;
  for (let i = 0; i < sallySize(strength); i++) {
    const p = sallySpot(site);
    if (!p) continue;
    enemies.spawn('bandit', p.x, p.z, false, undefined, false, false, 1, false, site.destination);
    useEnemyStore.getState().enemies.at(-1)!.mob.alertT = SALLY_ALERT;
    out++;
  }
  if (out) useGameStore.getState().notify(`${capital(site.band)} come out to fight you!`, false, 'swords');
}

// ---- what the player is offered, and what the banner says ----

/** how near one comes to a part of the camp to be asked (metres), and to where it would stand if there were room for it */
const CAMP_READ = 3, NO_ROOM_READ = 8;

/** a siege prompt where it stands, for findTarget's destination sweep */
export interface SiegeTarget { x: number; z: number; y: number; t: Target; range: number }

/** The siege prompts at the player's destination: before a besieged stronghold, its camp to raise at the marker (or
 *  what to build at home first, or what it waits on); the camp raised, the next of the train to deploy there, a crew
 *  to hire at its tent, and the camp to strike at its banner. */
export function siegeTargets(st: GameState): SiegeTarget[] {
  const s = siegeAt(st.destination);
  const band = bandAt(st);
  if (!band?.walls) return [];
  const at = (p: { x: number; z: number; y: number }, up: number, t: Target, range = CAMP_READ): SiegeTarget => ({ ...p, y: p.y + up, t, range });
  if (!s) {
    const b = besiegeable(st);
    if (!b || siegeState.on) return [];
    const camp = markerOf(b.site.destination, b.walls);
    if (!camp) {
      if (getMountedRegion() !== b.site.destination) return []; // (its ground is not there yet)
      const { gate, out } = gateLine(b.walls), x = gate.x + out.x * CAMP_OUT, z = gate.z + out.z * CAMP_OUT;
      return [at({ x, z, y: bakeFloor(b.site.destination)(x, z) ?? b.site.groundY }, 0.9, {
        id: 'raise', kind: 'siege', duration: 0, actionable: false, label: `There is no room for a siege camp in front of ${b.site.band}' gate`,
      }, NO_ROOM_READ)];
    }
    const busy = majorEventOn();
    const empty = !nextInTrain(siegeTrain(st.buildings, b.site.destination));
    const t: Target = empty
      ? { id: 'raise', kind: 'siege', duration: 0, actionable: false, label: `To besiege ${b.site.band}, build a cannon or a catapult at home` }
      : busy ? { id: 'raise', kind: 'siege', duration: 0, actionable: false, label: `You cannot begin a siege while ${BUSY[busy]}` }
      : { id: 'raise', kind: 'siege', duration: SIEGE_HOLD, actionable: true, label: `Set up a siege camp in front of ${b.site.band}' gate` };
    return [at(camp, 0.9, t)];
  }
  if (s.stage === 'storming') return [];
  const out: SiegeTarget[] = [at(s.banner, 1.2, { id: 'strike', kind: 'siege', duration: SIEGE_HOLD, actionable: true, label: 'Take down the siege camp and end the siege' })];
  if (s.stage !== 'camp') return out;
  const next = setUpOffer(st, s.destination, frontOf(band.walls), s.camp, 'All your engines are set up');
  if (next) out.push(at(s.camp, 0.9, { id: 'deploy', kind: 'siege', ...next }));
  const price = crewPrice(band.strength);
  const gold = st.inventory.gold ?? 0;
  const copy = unmanned(st, s);
  out.push(at(s.tent, 0.9, !copy
    ? { id: 'hire', kind: 'siege', duration: 0, actionable: false, label: siegeCopies(st, s.destination).length ? 'No engine here needs a crew' : 'Set up an engine first, then hire a crew for it' }
    : gold < price
      ? { id: 'hire', kind: 'siege', duration: 0, actionable: false, label: `A crew costs ${price} gold (you have ${gold})` }
      : { id: 'hire', kind: 'siege', duration: 0, actionable: true, once: true, label: `Hire a crew for ${price} gold` }));
  return out;
}

/** performAction's siege act, by its target's id */
export function siegeAct(id: string): void {
  if (id === 'raise') raiseSiegeCamp();
  else if (id === 'deploy') deployNext();
  else if (id === 'hire') hireCrew();
  else if (id === 'strike') endSiege('abandoned');
}

/** What the HUD says (components/hud/eventWords.ts) of the siege at `destination` until its storm begins, whose own words
 *  take over then: the gatehouse, the crews and the engines idle. */
export function siegeWords(destination: string | null): AssaultWords | null {
  const s = siegeAt(destination);
  if (!s || s.stage === 'storming') return null;
  const st = useGameStore.getState();
  const site = HIDEOUT_AT[s.destination];
  const walls = siteById(st, site.id);
  if (s.stage === 'breached' || !walls) return { title: 'Go in and attack', words: 'There is a way in. Go to the campfire inside their walls' };
  const out = siegeCopies(st, s.destination), copies = out.filter(firesCopy); // (a ram takes no crew)
  const max = siteMaxHp(walls, STRONGHOLD_GATE);
  const left = siteStands(walls, STRONGHOLD_GATE) ? Math.ceil(walls.hp?.[STRONGHOLD_GATE] ?? max) : 0;
  const gate = !walls.parts[STRONGHOLD_GATE] ? 'no gatehouse' : left ? `gatehouse ${left} of ${max}` : 'gatehouse in ruins';
  const crews = crewedCopies(st, s).length;
  const idle = copies.filter((b) => !s.crews.includes(b.id) && b.id !== crewState.engineId).length;
  return {
    title: out.length ? 'Break down the gate' : 'Set up your engines',
    words: `${capital(site.band)}' stronghold: ${gate}${copies.length ? `, ${counted(crews, 'crew')} firing, ${counted(idle, 'engine')} without a crew` : ''}`,
    ...(walls.parts[STRONGHOLD_GATE] && { share: left / max }),
  };
}

/** the engines at the siege at `destination` that have a hired man at them now, for SiegeCamp.tsx to draw him (manAt) */
export function mannedCopies(destination: string | null): PlacedBuilding[] {
  const s = siegeAt(destination);
  return s?.stage === 'camp' ? crewedCopies(useGameStore.getState(), s) : [];
}

// test hook (window.__kksiege): the siege under way, and its acts by hand
exposeDebug('__kksiege', { state: siegeState, raise: raiseSiegeCamp, deploy: deployNext, hire: hireCrew, end: endSiege, words: siegeWords });
