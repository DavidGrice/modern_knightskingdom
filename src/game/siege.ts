'use client';
// Siege: what the engines throw and what it does where it comes down, placed charges, and the battering ram. (How an
// engine is worked is game/engines.ts; the quintain, which is training and no siege, is game/quintain.ts.)
import { strikeGates } from './gateBlows';
import { create } from 'zustand';
import { audio, type SoundName } from '@/lib/audio';
import type { Load } from '@/lib/movingParts';
import { useGameStore } from './store/gameStore';
import { damagePlayer, foesIn, resolveEnemyKill } from './combat';
import { buildingsIn } from './byWorld';
import { playerState } from './playerState';
import { labExplosive } from './data/labCapabilities';
import { BUILDABLE_BY_ID, labAssetId, maxHpFor } from './data/buildables';
import { engineOf } from './data/engines';
import { engineAt, engineAtWork, flyOn, loaded, loose, SHOT_R, type EngineAtWork, type Shot, type Spot } from './engines';
import { flash } from './flashes';
import type { Mark } from './foesEngines';
import { groundYIn, homeGroundY } from './ground';
import { destinationFloorAt } from './playerPhysics/floor';
import { siteGate, siteMaxHp, siteSocketWorld, siteSockets, siteStands, sitesIn } from './sites/sites';
import { isBuilt, isDoorLike, standsOpen, type PlacedBuilding } from './types';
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

// ---- what the engines throw ----

/** What an engine has let go, until it bursts */
export interface EngineShot extends Shot {
  readonly id: number;
  /** loosed by the player — from an engine he crews, or by hand — rather than by an engine of the homestead firing on its
   *  own, a siege's hired crew or a foe; a kill pays by it (combat/kill.ts) */
  readonly byPlayer: boolean;
  /** Wave 67 · the world of the engine that loosed it (absent = home): a home emplacement goes on firing while the
   *  player is away, so where it bursts is the engine's world, not the player's */
  readonly world?: string | null;
  /** a foe's is meant for one piece of the homestead, and harms that and nothing else: by so much, said to be for this
   *  (foesEngines.ts) */
  readonly mark?: Mark & { readonly harm: number; readonly cause: string };
}

/** all that the engines have let go and that has not burst yet */
export const useSiegeStore = create<{ shots: readonly EngineShot[] }>(() => ({ shots: [] }));
let shotSeq = 1;

const loadIs = ({ type, nth }: Shot['load']): Load => engineOf(type)!.throwers[nth].parts.load.is;

/** What an engine is heard to do as it lets go, by what it throws: an arm comes up and strikes its stop (the original's
 *  own Trebuchet Firing), a bow is loosed, or powder goes off.
 *
 *  G-16b · heard where the engine stands (audio.playAt), as its burst is: a home engine loosing while the player is away,
 *  or a siege crew's down the line, was as loud as the one he crewed. */
const LETS_GO: Readonly<Record<Load, SoundName>> = { stone: 'trebuchet', barrel: 'trebuchet', bolt: 'crossbow', missile: 'cannon' };

/** An engine lets fly at `aim`, or along the way it points (engines.ts's loose): what it throws is on its way from now,
 *  and bursts where it comes down (stepShots). */
export function letFly(e: EngineAtWork, whose: Pick<EngineShot, 'byPlayer' | 'world' | 'mark'>, aim?: Spot): void {
  const shot: EngineShot = { id: shotSeq++, ...loose(e, aim), ...whose };
  useSiegeStore.setState(({ shots }) => ({ shots: [...shots, shot] }));
  audio.playAt(LETS_GO[loadIs(shot.load)], e.x, e.z, 0.9);
  if (loadIs(shot.load) === 'missile') flash('muzzle', shot.pos, shot.world ?? null); // (the only one there is powder behind)
}

/** G-16b · when each siege copy last loosed (ms by the game's clock), and whose the shot was: it reloads before the next */
const lastShot = new Map<string, { at: number; byPlayer: boolean }>();
onSessionReset(() => {
  lastShot.clear();
  useSiegeStore.setState({ shots: [] });
});

/** Whether an engine cannot loose yet, after its last shot: its arm is wound back, and the next load laid on it. That
 *  takes longer at a siege: RELOAD_PLAYER after the player's shot, RELOAD_CREW after a hired crew's (siegeCamp.ts). */
export function reloading(b: Pick<PlacedBuilding, 'id' | 'siegeOf'>): boolean {
  const engine = engineAtWork(b.id), shot = b.siegeOf ? lastShot.get(b.id) : undefined;
  return (!!engine && !loaded(engine, engine.next))
    || (!!shot && gameClock.now() - shot.at < (shot.byPlayer ? RELOAD_PLAYER : RELOAD_CREW) * 1000);
}

/** Fire a placed engine at `aim`, or with none along the way it points. `byPlayer` is whether the player loosed it —
 *  crewing it (game/crew.ts) or firing it by hand — rather than the engine firing on its own (emplacements.ts).
 *  G-13 · a challenge's own engine (a `fixture`, which the challenge stands) comes loaded: its shots cost no stone.
 *  G-16b · and a hired crew's shot at a siege is the crew's own stone, where the player's still costs his. Whether it let
 *  fly: not while it is `reloading`, or without a stone. */
export function fireEngine(b: PlacedBuilding, byPlayer: boolean, aim?: Spot): boolean {
  const st = useGameStore.getState();
  if (reloading(b)) return false;
  if (!BUILDABLE_BY_ID[b.type]?.fixture && !(b.siegeOf && !byPlayer)) {
    if ((st.inventory.stone ?? 0) < 1) return false;
    st.addItems({ stone: -1 });
  }
  if (b.siegeOf) lastShot.set(b.id, { at: gameClock.now(), byPlayer });
  if (byPlayer && crewState.engineId === b.id) crewState.loosed++;
  letFly(engineAt(b), { byPlayer, world: b.world ?? null }, aim);
  return true;
}

exposeDebug('__kkFire', fireEngine);

/** G-13 · how near Cedric's attack tower what bursts on the ground still strikes it, and the blow it takes — a
 *  building's (burst's) */
const TOWER_BLAST = 2;
const TOWER_BLOW = 18;

/** the tower standing in `world`, if one stands there (its challenge's, campaignSiege.ts) */
function towerType(world: string | null): string | null {
  return world && towerState.ground === world ? CAMPAIGN[world]?.tower?.type ?? null : null;
}

/** how long a shot is in the air at the most (seconds): it bursts then, whatever is under it */
export const LOST_AFTER = 6;

/** G-13 · whether a shot in the air bursts where it is now: on the ground — at a destination the floor there under it
 *  (`floor`, read while that bake is mounted), which stands well above home's 0 (wave 76.3 measured a shot at
 *  Challenge Ground IV falling on through the floor, 20 m under it before it burst) — or into Cedric's attack tower;
 *  and a foe's where he aimed it */
function comesDown({ pos: { x, y, z }, world = null, mark, flown, seconds }: EngineShot, floor: number | undefined): boolean {
  if (flown > LOST_AFTER || (mark && flown >= seconds) || y <= (floor ?? 0) + SHOT_R) return true;
  const tower = towerType(world);
  return !!tower && towerStruck(tower, x, y, z, world, SHOT_R);
}

/** One frame of all that the engines have let go, in every world (components/combat/EngineShots.tsx): each as far on its
 *  way as it is by now, and burst if it has come down. The floor under it is known at home at any time, for a home engine
 *  fires on while the player is away, and at a destination while he is there. */
export function stepShots(): void {
  for (const shot of useSiegeStore.getState().shots) {
    flyOn(shot);
    if (!shot.flown) continue; // (its arm still has it)
    const st = useGameStore.getState(), { x, z } = shot.pos, world = shot.world ?? null;
    const floor = world === null ? homeGroundY(x, z) : world === st.destination ? destinationFloorAt(st, x, z) : undefined;
    if (comesDown(shot, floor)) burst(shot);
  }
}

/** what of all that is thrown has powder in it, and goes up in fire where it comes down: stones and bolts do not */
const POWDER: ReadonlySet<Load> = new Set<Load>(['missile', 'barrel']);

/** Bursts a shot where it is: splash damage to enemies AND any building caught in the
 *  blast (an engine doesn't discriminate — mind where you aim it). G-11 · one
 *  it leaves standing it throws flat (combat/knockdown.ts), as a charge does. */
export function burst(shot: EngineShot) {
  useSiegeStore.setState(({ shots }) => ({ shots: shots.filter((other) => other.id !== shot.id) }));
  const { x, y, z } = shot.pos, st = useGameStore.getState();
  if (POWDER.has(loadIs(shot.load))) flash('burst', shot.pos, shot.world ?? null);
  audio.playAt(loadIs(shot.load) === 'bolt' ? 'thud' : 'explosion', x, z, 0.85);
  if (shot.mark) {
    const { id, keep, cause } = shot.mark, harm = shot.mark.harm * st.gifts.harmTimes;
    if (keep) st.damageKeepPart(id, harm, cause, true);
    else st.damageBuilding(id, harm, cause, true); // (it is left a ruin)
    return;
  }
  // Wave 68 · only what is in the shot's own world, foe or building: every world shares one coordinate space, so one
  // bursting at a destination landed on the home buildings at the same coordinates too
  const world = shot.world ?? null;
  let hits = 0;
  for (const e of foesIn(world)) {
    if (e.mob.state === 'dying') continue;
    // a duel with Storm is settled sword-to-sword — a blast passes her by,
    // the same as a bolt does (see stepBolt)
    if (e.kind === 'storm') continue;
    if (Math.hypot(e.mob.x - x, e.mob.z - z) > 4.5) continue;
    e.hp -= 6 * st.gifts.engineTimes;
    hits++;
    if (e.hp <= 0) resolveEnemyKill(e, { by: shot.byPlayer ? 'cannonball' : 'emplacement' });
    else knockDown(e, x, z, true);
  }
  if (hits > 0) st.addXp('combat', 5);
  // G-13 · Cedric's attack tower at Challenge Ground IV, struck or burst at its foot: brought down, its bomb goes off
  const tower = towerType(world);
  if (tower && strikeTower(tower, x, y, z, world, TOWER_BLAST, TOWER_BLOW) === 'down') {
    audio.play('explosion', 1);
    flash('charge', { x: towerState.x, y: towerState.y + 1.5, z: towerState.z }, world);
    st.notify("Cedric's attack tower falls, and its bomb goes off!", true, 'flame');
    if (shot.byPlayer) st.addXp('combat', 25);
  }
  for (const b of buildingsIn(st.buildings, world)) {
    // the keep's own synthetic entry exists purely for interact-detection —
    // damaging it directly would delete it at 0 HP and orphan the real
    // assembled castle (st.keep), which damageSitesNear below already covers
    if (b.type === 'keep' || Math.hypot(b.x - x, b.z - z) > 3.2) continue;
    st.damageBuilding(b.id, 18, 'was knocked down by a shot');
  }
  damageSitesNear(world, x, z, 3.2, 18, 'was knocked down by a shot');
  strikeGates(world, x, z, 18);
}

exposeDebug('__kkExplode', burst);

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
  const { x, z } = charge;
  const world = charge.world ?? null; // it harms nothing in any other (burst's own note)
  audio.play('explosion', 1);
  flash('charge', { x, y: (charge.y ?? groundYIn(world, x, z)) + 0.6, z }, world);
  // said first, so that it comes before the line for each enemy it fells
  st.notify('The charge goes off!', true, 'flame');
  for (const e of foesIn(world)) {
    if (e.mob.state === 'dying' || e.kind === 'storm') continue; // Storm: see burst's own note
    if (Math.hypot(e.mob.x - x, e.mob.z - z) > 6.5) continue;
    e.hp -= 14;
    if (e.hp <= 0) resolveEnemyKill(e, { by: 'charge' });
    else knockDown(e, x, z, true);
  }
  // the charge itself always goes; everything else only if the lab says this
  // charge damages structures
  if (traits?.damagesWalls !== false) {
    for (const b of buildingsIn(st.buildings, world)) {
      if (b.id === charge.id || b.type === 'keep') continue; // see burst's own note
      if (Math.hypot(b.x - x, b.z - z) > 5) continue;
      st.damageBuilding(b.id, 45, 'was blown up');
    }
    damageSitesNear(world, x, z, 5, 45, 'was blown up');
    strikeGates(world, x, z, 45);
  }
  // caught in your own blast
  if (world === st.destination && Math.hypot(playerState.x - x, playerState.z - z) < 4.5) damagePlayer(2);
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
  for (const e of foesIn(world)) {
    if (e.mob.elevated) continue;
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
  const harm = 12 * (rammer ? 1 : st.gifts.harmTimes);
  // G-11 · the player's ram (a placed one; the raiders' never knocks down its own raiders) runs into the enemies too —
  // moving: one parked knocks nobody down
  const was = ramHeadAt.get(rammerId);
  ramHeadAt.set(rammerId, { x, z, t: now });
  const since = was ? now - was.t : Infinity;
  const moving = since > 0 && since <= RAM_HEAD_STALE_MS && (Math.hypot(x - was!.x, z - was!.z) * 1000) / since > RAM_MOVE_SPEED;
  if (rammer && moving && now - lastRamKnockAt >= RAM_KNOCK_MS) ramIntoEnemies(world, x, z, x - was!.x, z - was!.z, now);
  if (now - lastRamHitAt < 900) return;
  if (rammer && strikeGates(world, x, z, harm)) {
    lastRamHitAt = now;
    audio.play('ram', 0.85);
    return;
  }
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
        st.toggleSiteGate(site.id, sock.id, true);
        st.notify('The ram breaks the Gatehouse open!', true, 'gate');
      } else {
        st.damageSitePart(site.id, sock.id, harm, 'was rammed down', !rammer);
      }
      return;
    }
  }
  for (const b of buildingsIn(st.buildings, world)) {
    if (b.id === rammerId || b.type === 'keep') continue; // see burst's own note
    // nothing standing: a ruin, or a building site not yet finished (it would be left a ruin, and its first raising
    // robbed of the credit a ruin's rebuilding does not earn)
    if (!isBuilt(b)) continue;
    if (standsOpen(b, st.gateOpen)) continue; // nothing to ram
    const d = Math.hypot(b.x - x, b.z - z);
    if (d > 2.1) continue;
    lastRamHitAt = now;
    audio.play('ram', 0.85);
    // (the Lion Gate takes a siege, as a stronghold's does: it bursts open once it is down to a quarter of itself)
    const holds = b.type === 'lion_gate' && (st.buildingHp[b.id] ?? maxHpFor(b.type)) > maxHpFor(b.type) / 4;
    if (isDoorLike(b.type) && !holds) {
      st.toggleGate(b.id, true);
      st.notify(
        b.type === 'door' ? 'The ram breaks the door open!'
          : b.type === 'window' ? 'The ram breaks the window open!'
          : 'The ram breaks the gate open!',
        true,
        'gate',
      );
    } else {
      st.damageBuilding(b.id, harm, 'was rammed down', !rammer);
    }
    return;
  }
}
