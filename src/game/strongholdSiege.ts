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
//   sides from 15° to 45°, at the distance the ball itself is flown to reach the gate's centre from there over the bake
//   (siegeSpot), and aimed at it (its placed yaw: fireCannon's siegeOf); a ram before the gate for the player to push;
// - CREWS hired at the camp's tent for gold (the mercenaries, OD-04 (A): an automatic emplacement's credit), each manning the
//   next firing copy for the rest of the siege and loosing it at the gate as it reloads, for nothing but the gold —
//   while the band SALLIES at the player every SALLY_EVERY s, and mans its gate and walls as ever;
// - the BREACH (the stronghold has a way in: the gatehouse in ruins, burst by a ram, or any piece down): the crews stand
//   down, and the storm (hideoutAssault.ts's stormHideout at its waves) begins as the player is within its radius of the
//   camp's fire (by a margin: STORM_HANDOFF) — the siege's major event on until then, so the storm's own start cannot come first.
// It ends WON with the storm (the band burnt out: hideoutAssault.ts's win), ABANDONED at the banner, LOST BY LEAVING
// (Return Home, held: the battering stands until the band's next dawn) or BY A KNOCK-OUT (ended through knockOutHooks.ts
// before the knock-out's own dawn, which mends the walls) — a band beaten back below 3 mends nothing, at any dawn. While it runs the band's growth and its dawn mend are held
// (store/slices/hideoutSlice.ts), and no home raid begins.
import { useGameStore, type GameState } from './store/gameStore';
import { useEnemyStore } from './combat';
import { audio } from '@/lib/audio';
import { exposeDebug } from '@/lib/debugHooks';
import { BUILDABLE_BY_ID, labAssetId } from './data/buildables';
import { labCanOccupy, labOccupyMode } from './data/labCapabilities';
import { resolveWorldWalkableRects } from './data/templateWalkableFootprint';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { CAMP_FIRE, HIDEOUT_AT, type HideoutSite } from './data/hideouts';
import { STRONGHOLD_GATE, STRONGHOLD_SIZE, STRONGHOLD_STRENGTH } from './data/stronghold';
import { siteById, siteMaxHp, siteSocketWorld, siteStands, type SocketSite } from './sites/sites';
import { campPoint } from './strongholds';
import { capital, hideoutOf } from './hideouts';
import { STORM_RADIUS, campGround, stormHideout } from './hideoutAssault';
import { assaultState } from './assault';
import { majorEventOn, type MajorEvent } from './majorEvents';
import { BALL_R, ballLaunch, fireCannon, siegeReloading, stepBall } from './siege';
import {
  crewVolleys, firesCopy, nextInTrain, siegeAt, siegeState, siegeTrain, strongholdWayIn, type Siege,
} from './siegeCamp';
import { crewStandoff, crewState, leaveEngine } from './crew';
import { cartState } from './carts';
import { spawnDue } from './waveDefense';
import { getNavGridOrNull } from './navgrid';
import { playerState } from './playerState';
import { TEMPLATE_WORLD_SCALE } from './templateBake';
import { getBakeOffset, getMountedRegion, sampleTemplateGroundY } from './templateGround';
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
/** the banner stands this far to the side of the marker; the camp's tent (where crews are hired) TENT_OUT behind the
 *  marker and TENT_SIDE the other way, and its shot behind it too (SiegeCamp.tsx) */
const BANNER_SIDE = 3.5;
export const TENT_OUT = 4;
export const TENT_SIDE = 1.5;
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
 *  either side by turns — fine enough that a cannon packs in between the Stone Throwers (6.8 m wide) — and the reach
 *  tried on each (m) */
const BEARINGS = Array.from({ length: 13 }, (_, i) => 15 + i * 2.5).flatMap((d) => [d, -d]);
const REACH: [number, number] = [12, 24];
const REACH_STEP = 0.25;
/** how near the gate's centre a ball must burst for a spot to stand (a ball's blast reaches 3.2 m) */
export const ON_GATE = 1.5;
/** a deployed piece stands clear of the next by twice this, its footprint and its crew's stand-off grown by it */
const CLEARANCE = 0.5;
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

/** the ground under (x, z) as a search reads it: undefined where none is known */
export type FloorAt = (x: number, z: number) => number | undefined;

/** Where a ball loosed from `from` (an engine's base) at `to` bursts on the ground `floorAt` gives (Cannonballs.tsx's
 *  own test, stepped by siege.ts's stepBall at `dt`) — null over ground not known, or past 6 s. */
export function flyBall(from: { x: number; y: number; z: number }, to: { x: number; z: number }, floorAt: FloorAt, dt = 1 / 60) {
  const d = Math.hypot(to.x - from.x, to.z - from.z) || 1;
  const ball = ballLaunch(from, (to.x - from.x) / d, (to.z - from.z) / d);
  for (let t = 0; t < 6; t += dt) {
    stepBall(ball, dt);
    const floor = floorAt(ball.pos.x, ball.pos.z);
    if (floor === undefined) return null;
    if (ball.pos.y <= floor + BALL_R) return { x: ball.pos.x, z: ball.pos.z };
  }
  return null;
}

/** a deployed piece's ground, in its own frame: its place, its aim (a placed yaw: 0 faces +z) and half its width, how
 *  far it reaches ahead along its aim and behind (where its crew stands) */
export interface Footprint { x: number; z: number; yaw: number; half: number; ahead: number; behind: number }

/** how far behind its centre the crew of a piece of `type` stands: where crew.ts's crewStandoff stands the player
 *  crewing it, or, at one fired where it stands, depth/2 + 1 behind it */
export function crewBack(type: string): number {
  const depth = BUILDABLE_BY_ID[type]?.size?.[2] ?? 2;
  const asset = labAssetId(type);
  return labCanOccupy(asset) ? crewStandoff(labOccupyMode(asset), depth) : depth / 2 + 1;
}

/** the ground a piece of `type` at (x, z) aimed along `yaw` takes, with its crew's stand-off behind it */
export function footprintOf(type: string, x: number, z: number, yaw: number): Footprint {
  const [w, , d] = BUILDABLE_BY_ID[type]?.size ?? [2, 2, 2];
  const back = firesCopy({ type } as PlacedBuilding) ? Math.max(d / 2, crewBack(type) + 0.4) : d / 2;
  return { x, z, yaw, half: w / 2, ahead: d / 2, behind: back };
}

/** a footprint's four corners, grown by `grow` */
function corners(f: Footprint, grow = 0): [number, number][] {
  const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw); // ahead
  const sx = Math.cos(f.yaw), sz = -Math.sin(f.yaw); // across
  const h = f.half + grow, a = f.ahead + grow, b = -(f.behind + grow);
  return [[h, a], [-h, a], [-h, b], [h, b]].map(([u, v]) => [f.x + sx * u + fx * v, f.z + sz * u + fz * v]);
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

/** The banner's place beside the camp's marker, to the side of the gate's axis, and the tent's behind it the other way:
 *  far enough apart that what is asked at each is never the other's. */
export function campPlaces(walls: SocketSite, camp: { x: number; z: number; y: number }) {
  const { out } = gateLine(walls);
  return {
    banner: { x: camp.x + out.z * BANNER_SIDE, z: camp.z - out.x * BANNER_SIDE, y: camp.y },
    tent: { x: camp.x + out.x * TENT_OUT - out.z * TENT_SIDE, z: camp.z + out.z * TENT_OUT + out.x * TENT_SIDE, y: camp.y },
  };
}

/** Where the next engine of `type` is deployed before a stronghold: on the first bearing (BEARINGS) at which the ball,
 *  flown from a place on it 12-24 m out over `floorAt` to the gate's centre, bursts within ON_GATE of it (the nearest
 *  burst on that bearing kept) — its ground known and walkable under it and its corners, outside the stronghold's
 *  square, off the way up to the gate and the camp, and clear of the pieces `standing` by twice CLEARANCE. Its place,
 *  the ground there and its aim (a placed yaw at the gate), or null with no bearing that stands. */
export function siegeSpot(p: {
  walls: SocketSite; type: string; standing: readonly Footprint[]; camp: { x: number; z: number };
  floorAt: FloorAt; walkable: (x: number, z: number) => boolean;
}): { x: number; z: number; y: number; yaw: number; bearing: number } | null {
  const { gate, out } = gateLine(p.walls);
  // the way up and the camp, kept clear: a strip on the axis from the gate's face out past the camp
  const campOut = Math.hypot(p.camp.x - gate.x, p.camp.z - gate.z);
  const laneYaw = Math.atan2(out.x, out.z);
  const lane: Footprint = { x: gate.x, z: gate.z, yaw: laneYaw, half: LANE_HALF, ahead: campOut + 4, behind: -1 };
  const camp: Footprint = { x: p.camp.x, z: p.camp.z, yaw: laneYaw, half: BANNER_SIDE + 1.5, ahead: 5, behind: 1.5 };
  const kept = [lane, camp, ...p.standing].map((f) => corners(f, CLEARANCE));
  for (const deg of BEARINGS) {
    const a = (deg * Math.PI) / 180;
    // the bearing turned off the way out
    const bx = out.x * Math.cos(a) + out.z * Math.sin(a), bz = -out.x * Math.sin(a) + out.z * Math.cos(a);
    let best: { x: number; z: number; y: number; miss: number } | null = null;
    for (let r = REACH[0]; r <= REACH[1] + 1e-9; r += REACH_STEP) {
      const x = gate.x + bx * r, z = gate.z + bz * r;
      const y = p.floorAt(x, z);
      if (y === undefined) continue;
      const burst = flyBall({ x, y, z }, gate, p.floorAt);
      if (!burst) continue;
      const miss = Math.hypot(burst.x - gate.x, burst.z - gate.z);
      if (miss <= ON_GATE && (!best || miss < best.miss)) best = { x, z, y, miss };
    }
    if (!best) continue;
    const yaw = Math.atan2(gate.x - best.x, gate.z - best.z);
    const f = footprintOf(p.type, best.x, best.z, yaw);
    const quad = corners(f);
    const ground = [[best.x, best.z] as [number, number], ...quad];
    if (!ground.every(([x, z]) => p.floorAt(x, z) !== undefined && p.walkable(x, z))) continue;
    if (quad.some(([x, z]) => inSquare(p.walls, x, z, 1))) continue;
    const mine = corners(f, CLEARANCE);
    if (kept.some((q) => quadsOverlap(mine, q))) continue;
    return { x: best.x, z: best.z, y: best.y, yaw, bearing: deg };
  }
  return null;
}

// ---- the bake under it all, as the search reads it ----

/** the bake's ground at the player's destination, raycast once a ~0.25 m cell (a search flies many balls down one line):
 *  undefined until that bake is mounted, or where no ray finds it */
function bakeFloor(destination: string): FloorAt {
  const cells = new Map<string, number | undefined>();
  return (x, z) => {
    if (getMountedRegion() !== destination) return undefined;
    const key = `${Math.round(x * 4)},${Math.round(z * 4)}`;
    if (!cells.has(key)) {
      const y = sampleTemplateGroundY(x, z, NaN);
      cells.set(key, Number.isFinite(y) ? y : undefined);
    }
    return cells.get(key);
  };
}

/** whether the player can walk (x, z) at `destination`: on its bake's walkable rects (playerPhysics/collide.ts's bounds)
 *  and, where the destination's grid has it, on a walkable cell of it */
function bakeWalkable(destination: string): (x: number, z: number) => boolean {
  const dest = WORLD_DESTINATION_BY_ID[destination];
  const rects = dest && getMountedRegion() === destination
    ? resolveWorldWalkableRects(dest, getBakeOffset(), (dest.worldScale ?? TEMPLATE_WORLD_SCALE) / TEMPLATE_WORLD_SCALE) : null;
  const grid = getNavGridOrNull(destination);
  return (x, z) => !!rects?.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ)
    && (!grid?.inBounds(x, z) || grid.isWalkable(x, z));
}

/** each band's camp marker as last found (none is looked for again sooner than a second after a miss) */
const markers = new Map<string, { at: { x: number; z: number; y: number } | null; t: number }>();
onSessionReset(() => markers.clear());

function markerOf(destination: string, walls: SocketSite): { x: number; z: number; y: number } | null {
  const was = markers.get(destination);
  const now = gameClock.now();
  if (was && (was.at || now - was.t < 1000)) return was.at;
  const at = getMountedRegion() === destination ? campSpot(walls, bakeFloor(destination), bakeWalkable(destination)) : null;
  markers.set(destination, { at, t: now });
  return at;
}

// ---- the siege ----

/** what a siege cannot be raised over, said */
const BUSY: Record<MajorEvent, string> = {
  raid: 'a raid is coming on your homestead', cedricSiege: 'Cedric besieges your homestead',
  cedricFinalStand: 'Cedric makes his final stand', dragon: 'a dragon is abroad', blackDragon: 'the black dragon is abroad',
  settlementRaid: 'one of your settlements is raided', assault: 'a storm is under way', siege: 'a siege is under way',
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
    st.notify(`Not while ${BUSY[busy]}.`);
    return false;
  }
  const camp = markerOf(band.site.destination, band.walls);
  if (!camp) return false;
  siegeState.on = {
    destination: band.site.destination, stage: 'camp', camp, ...campPlaces(band.walls, camp), crews: [],
    sally: { spawnTimer: SALLY_EVERY },
  };
  audio.play('horn', 0.7);
  st.notify(`Your siege camp is raised before ${band.site.band}' gate. Deploy your engines at it, and hire crews at its tent.`, true);
  return true;
}

/** E held at the camp's marker: the next of the train deployed — a ram before the gate, any other engine where its ball
 *  reaches the gate (siegeSpot); the next there is ground for, where there is none left for the next (a Stone Thrower
 *  is 6.8 m wide, and a cannon may still go in by the gate's way up) */
export function deployNext(): boolean {
  const st = useGameStore.getState();
  const s = siegeAt(st.destination);
  const walls = s && bandAt(st)?.walls;
  if (!s || s.stage !== 'camp' || !walls) return false;
  const train = siegeTrain(st.buildings, s.destination).filter((r) => r.home > r.out);
  if (!train.length) return false;
  const { gate, out } = gateLine(walls);
  const floorAt = bakeFloor(s.destination);
  const walkable = bakeWalkable(s.destination);
  const copies = siegeCopies(st, s.destination);
  const standing = copies.filter(firesCopy).map((b) => footprintOf(b.type, b.x, b.z, b.yaw ?? (b.rot * Math.PI) / 2));
  const spotFor = (type: string): { x: number; z: number; y: number; yaw: number } | null => {
    if (firesCopy({ type } as PlacedBuilding)) return siegeSpot({ walls, type, camp: s.camp, floorAt, walkable, standing });
    // a ram before the gate, on its axis — a second to the side of the first
    const rams = copies.filter((b) => !firesCopy(b)).length;
    const side = rams === 0 ? 0 : (rams % 2 ? 1 : -1) * 4 * Math.ceil(rams / 2);
    const x = gate.x + out.x * RAM_OUT + out.z * side, z = gate.z + out.z * RAM_OUT - out.x * side;
    const y = floorAt(x, z);
    return y === undefined ? null : { x, z, y, yaw: Math.atan2(-out.x, -out.z) };
  };
  for (const row of train) {
    const spot = spotFor(row.type);
    if (!spot) continue;
    const rot = ((Math.round(spot.yaw / (Math.PI / 2)) % 4) + 4) % 4 as PlacedBuilding['rot'];
    st.standPieces(s.destination, [{ type: row.type, x: spot.x, z: spot.z, y: spot.y, rot, yaw: spot.yaw, gift: true, siegeOf: s.destination }]);
    audio.playAt('brick_link', spot.x, spot.z, 0.8);
    st.notify(firesCopy({ type: row.type } as PlacedBuilding)
      ? `The ${row.name} is deployed, laid on the gate. Man it, or hire a crew for it at the camp's tent.`
      : `The ${row.name} is deployed before the gate: push it to the gatehouse.`);
    return true;
  }
  st.notify(`There is no ground left before the gate where the ${train[0].name} could reach it.`);
  return false;
}

/** a crew's price at the siege of a band of `strength` */
export const crewPrice = (strength: number): number => CREW_PRICE_PER_STRENGTH * strength;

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
  st.notify(`A crew takes up the ${BUILDABLE_BY_ID[copy.type]?.name ?? 'engine'} for ${price} gold: they will keep it loosing at the gate.`, true);
  return true;
}

/** how a siege ended */
export type SiegeEnd = 'won' | 'lost' | 'abandoned' | 'left' | 'knocked';

/** The siege ended: its copies packed away (the player stepped down from one, a ram let go), its crews dismissed with
 *  their gold, its sallies over. What the band's walls took stands until its next dawn. */
export function endSiege(why: SiegeEnd): void {
  const s = siegeState.on;
  if (!s) return;
  siegeState.on = null;
  const st = useGameStore.getState();
  const packed = new Set(siegeCopies(st, s.destination).map((b) => b.id));
  if (crewState.engineId && packed.has(crewState.engineId)) leaveEngine();
  if (cartState.pushingId && packed.has(cartState.pushingId)) cartState.pushingId = null;
  if (cartState.hitchedId && packed.has(cartState.hitchedId)) cartState.hitchedId = null;
  // and with them the record of any blow one took (a crew's ball bursts within 3.2 m of a ram let go at the gate): a
  // load hands their ids out again, and the piece given one would start battered
  if (packed.size) {
    const buildingHp = { ...st.buildingHp };
    for (const id of packed) delete buildingHp[id];
    useGameStore.setState({ buildings: st.buildings.filter((b) => !packed.has(b.id)), buildingHp, dirty: true });
  }
  const band = HIDEOUT_AT[s.destination].band;
  // a band of 3 or more mends its walls at its next dawn (strongholds.ts's fortifiedSites); one beaten back below 3 keeps
  // them as they stand, battered or not, until it is 3 again
  const mends = (hideoutOf(st.hideouts, s.destination)?.strength ?? 0) >= STRONGHOLD_STRENGTH;
  const walls = mends ? `${capital(band)} will mend their walls at dawn.` : `${capital(band)} are too few now to mend their walls.`;
  const said: Partial<Record<SiegeEnd, string>> = {
    won: 'Your siege train is packed away and the crews paid off.',
    lost: `You fall back from ${band}' stronghold, and the siege with it: your engines are packed away.`,
    abandoned: `You strike your siege camp: the engines are packed away and the crews paid off. ${walls}`,
    left: `You give up the siege: your engines are packed away and the crews paid off. ${walls}`,
  };
  if (said[why]) st.notify(said[why]!, true);
}

// a siege he is knocked out in is lost with the fight (combat/playerDamage.ts runs this before the dawn he wakes to)
onKnockOut(() => endSiege('knocked'));

/** One frame of the siege under way (SiegeCamp.tsx): ended if the player has left its destination; the breach seen
 *  and the storm begun as he comes within its radius of the fire; the crews' volleys and the band's sallies while the
 *  camp stands before a gate that holds — loosed only while he is there with its bake mounted, where a ball bursts on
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
    st.notify('The gate is down — storm the stronghold!', true);
  }
  if (s.stage === 'breached') {
    const fire = campPoint(band.site, CAMP_FIRE);
    if (Math.hypot(playerState.x - fire.x, playerState.z - fire.z) <= STORM_HANDOFF && stormHideout(s.destination, 'waves')) s.stage = 'storming';
    return;
  }
  if (getMountedRegion() !== s.destination) return;
  const copies = siegeCopies(st, s.destination);
  for (const b of crewVolleys({ copies, crews: s.crews, crewedByPlayer: crewState.engineId, reloading: (id) => siegeReloading({ id, siegeOf: s.destination }) })) {
    fireCannon(b, false);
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
  if (out) useGameStore.getState().notify(`${capital(site.band)} sally out at you!`);
}

// ---- what the player is offered, and what the banner says ----

/** a siege prompt where it stands, for findTarget's destination sweep */
export interface SiegeTarget { x: number; z: number; y: number; t: Target; range: number }

/** The siege prompts at the player's destination: before a besieged stronghold, its camp to raise at the marker (or
 *  what to build at home first, or what it waits on); the camp raised, the next of the train to deploy there, a crew
 *  to hire at its tent, and the camp to strike at its banner. */
export function siegeTargets(st: GameState): SiegeTarget[] {
  const s = siegeAt(st.destination);
  const band = bandAt(st);
  if (!band?.walls) return [];
  const at = (p: { x: number; z: number; y: number }, up: number, t: Target, range = 3): SiegeTarget => ({ ...p, y: p.y + up, t, range });
  if (!s) {
    const b = besiegeable(st);
    if (!b || siegeState.on) return [];
    const camp = markerOf(b.site.destination, b.walls);
    if (!camp) return [];
    const busy = majorEventOn();
    const empty = !nextInTrain(siegeTrain(st.buildings, b.site.destination));
    const t: Target = empty
      ? { id: 'raise', kind: 'siege', duration: 0, actionable: false, label: `To besiege ${b.site.band}, build a cannon or a catapult at home` }
      : busy ? { id: 'raise', kind: 'siege', duration: 0, actionable: false, label: `No siege camp while ${BUSY[busy]}` }
      : { id: 'raise', kind: 'siege', duration: SIEGE_HOLD, actionable: true, label: `Raise a siege camp before ${b.site.band}' gate` };
    return [at(camp, 0.9, t)];
  }
  if (s.stage === 'storming') return [];
  const out: SiegeTarget[] = [at(s.banner, 1.2, { id: 'strike', kind: 'siege', duration: SIEGE_HOLD, actionable: true, label: 'Strike the siege camp' })];
  if (s.stage !== 'camp') return out;
  const next = nextInTrain(siegeTrain(st.buildings, s.destination));
  out.push(at(s.camp, 0.9, next
    ? { id: 'deploy', kind: 'siege', duration: SIEGE_HOLD, actionable: true, label: `Deploy the ${next.row.name} — ${next.more ? `${next.more} more in your siege train` : 'the last of your siege train'}` }
    : { id: 'deploy', kind: 'siege', duration: 0, actionable: false, label: 'Your siege train is all deployed' }));
  const price = crewPrice(band.strength);
  const gold = st.inventory.gold ?? 0;
  const copy = unmanned(st, s);
  out.push(at(s.tent, 0.9, !copy
    ? { id: 'hire', kind: 'siege', duration: 0, actionable: false, label: 'Every engine deployed has its crew' }
    : gold < price
      ? { id: 'hire', kind: 'siege', duration: 0, actionable: false, label: `A crew costs ${price} gold (you have ${gold})` }
      : { id: 'hire', kind: 'siege', duration: 0, actionable: true, once: true, label: `Hire a crew — ${price} gold` }));
  return out;
}

/** performAction's siege act, by its target's id */
export function siegeAct(id: string): void {
  if (id === 'raise') raiseSiegeCamp();
  else if (id === 'deploy') deployNext();
  else if (id === 'hire') hireCrew();
  else if (id === 'strike') endSiege('abandoned');
}

/** What the banner (components/hud/AssaultBanner.tsx) says of the siege at `destination` until its storm begins (whose
 *  own words take over then): its band, its task, and the gatehouse, the crews and the engines idle. */
export function siegeWords(destination: string | null): { kicker: string; title: string; sub: string } | null {
  const s = siegeAt(destination);
  if (!s || s.stage === 'storming') return null;
  const st = useGameStore.getState();
  const site = HIDEOUT_AT[s.destination];
  const walls = siteById(st, site.id);
  const kicker = `Besiege ${site.band}' stronghold`;
  if (s.stage === 'breached' || !walls) return { kicker, title: 'The gate is down — storm it', sub: 'Make for their camp fire in the bailey' };
  const copies = siegeCopies(st, s.destination).filter(firesCopy);
  const title = copies.length ? 'Batter down the gate' : 'Raise your engines';
  const max = siteMaxHp(walls, STRONGHOLD_GATE);
  const gate = !walls.parts[STRONGHOLD_GATE] ? 'No gatehouse'
    : siteStands(walls, STRONGHOLD_GATE) ? `Gatehouse ${Math.ceil(walls.hp?.[STRONGHOLD_GATE] ?? max)} of ${max}` : 'Gatehouse in ruins';
  const crews = copies.filter((b) => s.crews.includes(b.id) && b.id !== crewState.engineId).length;
  const idle = copies.filter((b) => !s.crews.includes(b.id) && b.id !== crewState.engineId).length;
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return { kicker, title, sub: `${gate} · ${n(crews, 'crew', 'crews')} firing · ${n(idle, 'engine', 'engines')} idle` };
}

/** where each hired crew stands at its copy, for SiegeCamp.tsx to draw: behind it at its crew's stand-off, facing the
 *  gate — none at the copy the player crews himself */
export function crewSpots(destination: string | null): { id: string; x: number; z: number; y: number; yaw: number }[] {
  const s = siegeAt(destination);
  if (!s || s.stage !== 'camp') return [];
  return siegeCopies(useGameStore.getState(), s.destination)
    .filter((b) => s.crews.includes(b.id) && b.id !== crewState.engineId)
    .map((b) => {
      const yaw = b.yaw ?? (b.rot * Math.PI) / 2, back = crewBack(b.type);
      return { id: b.id, x: b.x - Math.sin(yaw) * back, z: b.z - Math.cos(yaw) * back, y: b.y ?? 0, yaw };
    });
}

// test hook (window.__kksiege): the siege under way, and its acts by hand
exposeDebug('__kksiege', { state: siegeState, raise: raiseSiegeCamp, deploy: deployNext, hire: hireCrew, end: endSiege, words: siegeWords });
