'use client';
// Siege: cannon projectiles (real arcs, splash damage vs raiders), placed
// charges and the battering ram. (The quintain — training, not siege — is
// game/quintain.ts.)
import { create } from 'zustand';
import { audio } from '@/lib/audio';
import { useGameStore } from './store/gameStore';
import { useEnemyStore, damagePlayer, resolveEnemyKill } from './combat';
import { playerState } from './playerState';
import { labExplosive, labSiegeRole } from './data/labCapabilities';
import { BUILDABLE_BY_ID, labAssetId } from './data/buildables';
import { fireProp } from '@/components/world/RiggedProp';
import { siteGate, siteMaxHp, siteSocketWorld, siteSockets, siteStands, sitesIn } from './sites/sites';
import { isBuilt, isDoorLike, type PlacedBuilding } from './types';
import { exposeDebug } from '@/lib/debugHooks';
import { knockDown } from './combat/knockdown';
import { crewState } from './crew';
import { CAMPAIGN } from './data/campaign';
import { strikeTower, towerState, towerStruck } from './campaignSiege';
import { RELOAD_CREW, RELOAD_PLAYER } from './siegeCamp';
import { onSessionReset } from './store/sessionHooks';
import { gameClock } from './clock';

/** J51 · every finished keep piece within `radius` of (x, z) takes the same
 *  hit an ordinary building would — the keep has no PlacedBuilding entries
 *  of its own per piece (see gameStore's foundKeep), so the splash-damage
 *  loops below need this alongside their `st.buildings` loop rather than in
 *  place of it. Wave 67 (G-36): every socket site standing in `world`, the
 *  keep among them — a blast at a destination no longer reaches the home
 *  keep's pieces at the same coordinates. */
function damageSitesNear(world: string | null, x: number, z: number, radius: number, amount: number, cause: string) {
  const st = useGameStore.getState();
  for (const site of sitesIn(st, world)) {
    for (const sock of siteSockets(site)) {
      const at = siteSocketWorld(site, sock.id)!;
      if (Math.hypot(at.x - x, at.z - z) > radius) continue;
      st.damageSitePart(site.id, sock.id, amount, cause);
    }
  }
}

export interface Cannonball {
  id: number;
  pos: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  /** loosed by the player — from an engine he crews, or by hand — rather than by an engine firing on its own
   *  (Emplacements.tsx); a kill pays by it (combat/kill.ts) */
  byPlayer: boolean;
  /** Wave 67 · the world of the engine that loosed it (absent = home): a home emplacement goes on firing while the
   *  player is away, so where it bursts is the engine's world, not the player's */
  world?: string | null;
}

let ballSeq = 1;

interface SiegeStore {
  balls: Cannonball[];
  addBall: (b: Cannonball) => void;
  removeBall: (id: number) => void;
}

export const useSiegeStore = create<SiegeStore>((set, get) => ({
  balls: [],
  addBall: (b) => set({ balls: [...get().balls, b] }),
  removeBall: (id) => set({ balls: get().balls.filter((x) => x.id !== id) }),
}));

/**
 * Wave 8 · what an engine SOUNDS like when it looses, keyed off the lab's own
 * `siegeRole` rather than an id list (every engine once shared the cannon's
 * report — a counterweight catapult that goes bang).
 *
 * Wave 66 (G-01): the original game's bank has 92 samples, not the 46 the copy
 * script once took, and among them snd060 Trebuchet Firing — so the throwing
 * arms (catapult, stone thrower) loose with it, in place of the whoosh-and-thud
 * of the arm hitting its stop that stood in for it. The siege tower keeps that
 * stand-in: it is Cedric's bomb tower, not a trebuchet. Bolt-throwers get the
 * crossbow's release, and only actual powder keeps the cannon's report.
 *
 * G-16b · heard where the engine stands (audio.playAt), as its burst is: a home
 * engine loosing while the player is away, or a siege crew's down the line, was
 * as loud as the one he crewed — and the enemies' engines (Cedric's war party's,
 * a Siege Engineer's) loose with it too: they loosed in silence.
 */
export function fireSound(assetId: string, x: number, z: number) {
  switch (labSiegeRole(assetId)) {
    case 'catapult':
    case 'stone_thrower':
      audio.playAt('trebuchet', x, z, 0.9);
      return;
    case 'siege_tower':
      audio.playAt('sword_swish', x, z, 0.7);
      audio.playAt('thud', x, z, 0.95);
      return;
    case 'crossbow_emplacement':
    case 'turret':
      audio.playAt('crossbow', x, z, 0.9);
      return;
    default:
      audio.playAt('cannon', x, z, 0.9);
  }
}

/** G-16b · when each siege copy last loosed (ms by the game's clock), and whose the shot was: it reloads before the next */
const lastShot = new Map<string, { at: number; byPlayer: boolean }>();
onSessionReset(() => lastShot.clear());

/** whether a siege's copy is still reloading from its last shot: RELOAD_PLAYER after the player's, RELOAD_CREW after a
 *  hired crew's (siegeCamp.ts) — false for any other piece, which looses as fast as it is worked */
export function siegeReloading(b: Pick<PlacedBuilding, 'id' | 'siegeOf'>): boolean {
  const shot = b.siegeOf ? lastShot.get(b.id) : undefined;
  return !!shot && gameClock.now() - shot.at < (shot.byPlayer ? RELOAD_PLAYER : RELOAD_CREW) * 1000;
}

/** Fire an engine. `byPlayer` is whether the player loosed it — crewing it
 *  (game/crew.ts) or firing it by hand — rather than the engine firing on its
 *  own (Emplacements.tsx). `aimYaw` is a look yaw to shoot along instead of
 *  the quarter-turn it happened to be placed at: the crew's look, or an
 *  emplacement's aim at its target. G-13 · a challenge's own engine (a
 *  `fixture`, which the challenge stands) comes loaded: its shots cost no stone.
 *  G-16b · a siege's copy (`siegeOf`) looses along its own aim, its placed `yaw`
 *  (at the gate), when no look is given; it reloads between shots, whoever
 *  looses it (siegeReloading); and a hired crew's shot is the crew's own stone,
 *  where the player's still costs his. Whether a ball was loosed. */
export function fireCannon(cannon: PlacedBuilding, byPlayer: boolean, aimYaw?: number): boolean {
  const st = useGameStore.getState();
  if (siegeReloading(cannon)) return false;
  if (!BUILDABLE_BY_ID[cannon.type]?.fixture && !(cannon.siegeOf && !byPlayer)) {
    if ((st.inventory.stone ?? 0) < 1) return false;
    st.addItems({ stone: -1 });
  }
  if (cannon.siegeOf) lastShot.set(cannon.id, { at: gameClock.now(), byPlayer });
  if (byPlayer && crewState.engineId === cannon.id) crewState.loosed++;
  // swing the throwing arm on any piece the rig lab charted one for
  // (RiggedProp reads this; a plain cannon has no arm and ignores it)
  fireProp(cannon.id);
  // a placed building's rot=0 points +Z; the player's look yaw=0 points −Z,
  // so a crewed shot flips the sign rather than fighting either convention
  const yaw = aimYaw ?? (cannon.siegeOf ? cannon.yaw : undefined) ?? (cannon.rot * Math.PI) / 2;
  const s = aimYaw === undefined ? 1 : -1;
  useSiegeStore.getState().addBall({ id: ballSeq++, ...ballLaunch(cannon, s * Math.sin(yaw), s * Math.cos(yaw)), byPlayer, world: cannon.world ?? null });
  fireSound(labAssetId(cannon.type), cannon.x, cannon.z);
  return true;
}

/** how every engine's ball leaves it, along (dx, dz) (a unit step): 1.2 m out ahead and 1.1 m up off its base, at 17 m/s
 *  out and 4.5 m/s up — the one throw there is, with no pitch and no power: its reach is the ground's */
export function ballLaunch(from: { x: number; z: number; y?: number }, dx: number, dz: number): Pick<Cannonball, 'pos' | 'vel'> {
  return {
    pos: { x: from.x + dx * 1.2, y: (from.y ?? 0) + 1.1, z: from.z + dz * 1.2 },
    vel: { x: dx * 17, y: 4.5, z: dz * 17 },
  };
}

/** the pull a ball falls under, m/s² */
const BALL_GRAVITY = 12;

/** G-16b · a ball's flight `dt` seconds on, under its weight (Cannonballs.tsx's frame, and the siege camp's search of
 *  where an engine reaches the gate: game/strongholdSiege.ts) */
export function stepBall(ball: Pick<Cannonball, 'pos' | 'vel'>, dt: number): void {
  ball.vel.y -= BALL_GRAVITY * dt;
  ball.pos.x += ball.vel.x * dt;
  ball.pos.y += ball.vel.y * dt;
  ball.pos.z += ball.vel.z * dt;
}

exposeDebug('__kkFire', fireCannon);

/** a ball's own radius (Cannonballs.tsx draws it) */
export const BALL_R = 0.18;
/** G-13 · how near Cedric's attack tower a ball bursting on the ground still strikes it, and the blow it takes — a
 *  building's (explodeBall's) */
const TOWER_BLAST = 2;
const TOWER_BLOW = 18;

/** the tower standing at the ball's world, if one stands there (its challenge's, campaignSiege.ts) */
function towerType(world: string | null): string | null {
  return world && towerState.ground === world ? CAMPAIGN[world]?.tower?.type ?? null : null;
}

/** G-13 · whether a ball in flight bursts where it is now: on the ground — at a destination the bake's floor under it
 *  (`floor`, read while that bake is mounted), which stands well above home's 0 (wave 76.3 measured a shot at
 *  Challenge Ground IV falling on through the floor, 20 m under it before it burst) — or into Cedric's attack tower */
export function ballBursts(ball: Cannonball, floor: number | undefined): boolean {
  const tower = towerType(ball.world ?? null);
  return ball.pos.y <= (floor ?? 0) + BALL_R
    || (!!tower && towerStruck(tower, ball.pos.x, ball.pos.y, ball.pos.z, ball.world ?? null, BALL_R));
}

/** explode a ball: splash damage to enemies AND any building caught in the
 *  blast (the cannon doesn't discriminate — mind where you aim it). G-11 · one
 *  it leaves standing it throws flat (combat/knockdown.ts), as a charge does. */
export function explodeBall(ball: Cannonball) {
  audio.play('explosion', 0.85);
  const st = useGameStore.getState();
  const { enemies } = useEnemyStore.getState();
  let hits = 0;
  for (const e of enemies) {
    if (e.mob.state === 'dying') continue;
    // a duel with Storm is settled sword-to-sword — a blast passes her by,
    // the same as a bolt does (see stepBolt)
    if (e.kind === 'storm') continue;
    const d = Math.hypot(e.mob.x - ball.pos.x, e.mob.z - ball.pos.z);
    if (d > 4.5) continue;
    e.hp -= 6;
    hits++;
    if (e.hp <= 0) resolveEnemyKill(e, { by: ball.byPlayer ? 'cannonball' : 'emplacement' });
    else knockDown(e, ball.pos.x, ball.pos.z, true);
  }
  if (hits > 0) st.addXp('combat', 5);
  const world = ball.world ?? null;
  // G-13 · Cedric's attack tower at Challenge Ground IV, struck or burst at its foot: brought down, its bomb goes off
  const tower = towerType(world);
  if (tower && strikeTower(tower, ball.pos.x, ball.pos.y, ball.pos.z, world, TOWER_BLAST, TOWER_BLOW) === 'down') {
    audio.play('explosion', 1);
    st.notify('💥 Cedric\'s attack tower comes down — and its bomb goes off!', true);
    if (ball.byPlayer) st.addXp('combat', 25);
  }
  for (const b of st.buildings) {
    // the keep's own synthetic entry exists purely for interact-detection —
    // damaging it directly would delete it at 0 HP and orphan the real
    // assembled castle (st.keep), which damageSitesNear below already covers
    if (b.type === 'keep') continue;
    // Wave 68 · only what stands in the ball's own world: every world shares one coordinate space, so a ball
    // bursting at a destination landed on the home buildings at the same coordinates too
    if ((b.world ?? null) !== world) continue;
    const d = Math.hypot(b.x - ball.pos.x, b.z - ball.pos.z);
    if (d > 3.2) continue;
    st.damageBuilding(b.id, 18, 'was blasted');
  }
  damageSitesNear(world, ball.pos.x, ball.pos.z, 3.2, 18, 'was blasted');
  useSiegeStore.getState().removeBall(ball.id);
}

exposeDebug('__kkExplode', explodeBall);

/**
 * Set off a placed explosive (2026-07-20, from the rig lab's
 * `traits.explosive`: four charges in the extraction the game never used).
 * Bigger and nastier than a cannonball — that's the point of hauling one up
 * to a wall — and it consumes itself. `damagesWalls`/`damagesVehicles` come
 * from the lab entry rather than being assumed, so a future charge that only
 * hurts one or the other behaves correctly for free.
 */
export function detonate(charge: PlacedBuilding) {
  const st = useGameStore.getState();
  const traits = labExplosive(labAssetId(charge.type));
  const x = charge.x;
  const z = charge.z;
  audio.play('explosion', 1);
  // said first, so that it comes before the line for each enemy it fells
  st.notify('💥 The charge goes off!', true);
  const { enemies } = useEnemyStore.getState();
  for (const e of enemies) {
    if (e.mob.state === 'dying' || e.kind === 'storm') continue; // Storm: see explodeBall's own note
    if (Math.hypot(e.mob.x - x, e.mob.z - z) > 6.5) continue;
    e.hp -= 14;
    if (e.hp <= 0) resolveEnemyKill(e, { by: 'charge' });
    else knockDown(e, x, z, true);
  }
  // the charge itself always goes; everything else only if the lab says this
  // charge damages structures
  if (traits?.damagesWalls !== false) {
    const world = charge.world ?? null;
    for (const b of st.buildings) {
      if (b.id === charge.id || b.type === 'keep') continue; // see explodeBall's own note
      if ((b.world ?? null) !== world) continue; // and only in the charge's own world (explodeBall's too)
      if (Math.hypot(b.x - x, b.z - z) > 5) continue;
      st.damageBuilding(b.id, 45, 'was blown apart');
    }
    damageSitesNear(world, x, z, 5, 45, 'was blown apart');
  }
  // caught in your own blast
  if (Math.hypot(playerState.x - x, playerState.z - z) < 4.5) damagePlayer(2);
  st.removeBuilding(charge.id, true);
}

exposeDebug('__kkDetonate', detonate);

// ---- the pushable battering ram (see game/carts.ts for the shared
// push/hitch state both this and the player's step, game/playerPhysics/locomotion.ts, read/write) ----
let lastRamHitAt = 0;
let lastRamKnockAt = 0;

/** G-11 · how near the player's ram's head (the place it is carried at) a raider is knocked flat by it, how far it
 *  shoves him on, and how often it can — a cooldown of its own: the blows on what stands keep theirs */
const RAM_KNOCK_REACH = 1.5;
const RAM_SHOVE = 1.2;
const RAM_KNOCK_MS = 900;
/** where each ram's head was at its last check, and when (ramCheck runs every frame a ram is pushed): it knocks a man
 *  flat only run (or swung) into him — a ram parked in a raider's path is no stun-field */
const ramHeadAt = new Map<string, { x: number; z: number; t: number }>();
/** how fast the head must be moving to run into someone (m/s: well under a walk, at any frame rate) */
const RAM_MOVE_SPEED = 0.3;
/** a head last checked longer ago than this (ms) is none: a ram set down and taken up again elsewhere, or a save
 *  loaded, has not moved by the distance between */
const RAM_HEAD_STALE_MS = 100;

/** G-11 · the player's ram run into the enemies of its world: each it reaches, with its head moving his way (the step
 *  (sx, sz) since its last check), knocked flat and shoved on, away from the player pushing it — not one it is backed
 *  away from, nor one up on the wall-walk above it. No damage: it is a battering ram, not a blade. */
function ramIntoEnemies(world: string | null, x: number, z: number, sx: number, sz: number, now: number) {
  let struck = false;
  for (const e of useEnemyStore.getState().enemies) {
    if ((e.world ?? null) !== world || e.mob.elevated) continue;
    if (Math.hypot(e.mob.x - x, e.mob.z - z) > RAM_KNOCK_REACH) continue;
    if ((e.mob.x - x) * sx + (e.mob.z - z) * sz <= 0) continue; // backed or turned away from him
    if (!knockDown(e, playerState.x, playerState.z)) continue;
    const d = Math.hypot(e.mob.x - playerState.x, e.mob.z - playerState.z) || 1;
    e.mob.x += ((e.mob.x - playerState.x) / d) * RAM_SHOVE;
    e.mob.z += ((e.mob.z - playerState.z) / d) * RAM_SHOVE;
    struck = true;
  }
  if (!struck) return;
  lastRamKnockAt = now;
  audio.play('thud', 0.9);
}

/** the battering ram bashes whatever it's shoved into: a shut gate (wave 69:
 *  and the keep's gatehouse) is forced open, anything else takes splash-free
 *  structural damage — gated by a cooldown so bumping against something
 *  doesn't melt it in one frame. Each
 *  blow is the bank's own snd084 Battering Ram (wave 66; the generic collision
 *  thud before). Wave 68: only on something standing to take it — an open gate,
 *  a ruin, an unfinished building or a socket with no finished piece is passed
 *  by before the cooldown and the sound, so a ram resting against one no longer
 *  thuds every 0.9 s; and the raiders' ram leaves what it batters down a ruin
 *  (OD-02), where the player's own ram knocks it down for half its materials. */
export function ramCheck(rammerId: string, x: number, z: number) {
  const now = gameClock.now();
  const st = useGameStore.getState();
  // Wave 67 · the sites in the ram's own world: a placed ram's, else home (the raiders' ram is not a PlacedBuilding,
  // and only ever rolls at home — on, while the player is away)
  const rammer = st.buildings.find((b) => b.id === rammerId);
  const world = rammer?.world ?? null;
  // G-11 · the player's ram (a placed one; the raiders' never knocks down its own raiders) runs into the enemies too —
  // moving: one parked knocks nobody down
  const was = ramHeadAt.get(rammerId);
  ramHeadAt.set(rammerId, { x, z, t: now });
  const since = was ? now - was.t : Infinity;
  const moving = since > 0 && since <= RAM_HEAD_STALE_MS && (Math.hypot(x - was!.x, z - was!.z) * 1000) / since > RAM_MOVE_SPEED;
  if (rammer && moving && now - lastRamKnockAt >= RAM_KNOCK_MS) ramIntoEnemies(world, x, z, x - was!.x, z - was!.z, now);
  if (now - lastRamHitAt < 900) return;
  for (const site of sitesIn(st, world)) {
    for (const sock of siteSockets(site)) {
      if (!siteStands(site, sock.id)) continue; // nothing standing (a ruin is built 0)
      // Wave 69 (G-02) · a gatehouse is a gate: standing open there is nothing to ram, and shut it bursts open
      const gate = siteGate(site, sock.id);
      if (gate === 'open') continue;
      const at = siteSocketWorld(site, sock.id)!;
      if (Math.hypot(at.x - x, at.z - z) > 2.1) continue;
      lastRamHitAt = now;
      audio.play('ram', 0.85);
      // G-16b · a band's stronghold's gate takes a siege: rammed, it is battered as any piece is, and bursts open only
      // once it is down to a quarter of itself — a ram finishes a breach the engines began (the keep's, and the
      // raiders' ram at it, burst as they always did)
      const holds = gate === 'shut' && site.layout === 'stronghold'
        && (site.hp?.[sock.id] ?? siteMaxHp(site, sock.id)) > siteMaxHp(site, sock.id) / 4;
      if (gate === 'shut' && !holds) {
        st.toggleSiteGate(site.id, sock.id);
        st.notify('The ram bursts the gatehouse open!', true);
      } else {
        st.damageSitePart(site.id, sock.id, 12, 'was rammed');
      }
      return;
    }
  }
  for (const b of st.buildings) {
    if (b.id === rammerId || b.type === 'keep') continue; // see explodeBall's own note
    // another world's, or nothing standing — a ruin, or a building site not yet finished (it would be left a ruin, and
    // its first raising robbed of the credit a ruin's rebuilding does not earn)
    if ((b.world ?? null) !== world || !isBuilt(b)) continue;
    if (isDoorLike(b.type) && (st.gateOpen[b.id] ?? true)) continue; // already open — nothing to ram
    const d = Math.hypot(b.x - x, b.z - z);
    if (d > 2.1) continue;
    lastRamHitAt = now;
    audio.play('ram', 0.85);
    if (isDoorLike(b.type)) {
      st.toggleGate(b.id);
      st.notify(
        b.type === 'door' ? 'The ram bursts the door off its hinges!'
          : b.type === 'window' ? 'The ram smashes the shutters open!'
          : 'The ram splinters the gate open!',
        true,
      );
    } else {
      st.damageBuilding(b.id, 12, 'was rammed', !rammer);
    }
    return;
  }
}
