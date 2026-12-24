'use client';
// Homestead defense patrols (Phase 19): recruited villagers assigned the
// 'defender' job actively fight raiders instead of fleeing home like every
// other villager. Rendered/driven entirely separately from Villagers.tsx
// (which explicitly filters defenders out) since their behavior is a real
// combat AI, not a wander/flee/bed-seek loop.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { useEnemyStore, resolveEnemyKill, type EnemyData } from '@/game/combat';
import { foeNamed } from '@/game/data/enemies';
import {
  registerDefender, orderFor, defenderStrike, defenderMaxHp, defenderOrders, scoutReported, defenderState, type DefenderState,
} from '@/game/defenders';
import { RALLY_HOLD, holdWithin, rallyFoe, rallySpot } from '@/game/rally';
import { applyDownedGate } from '@/game/actorDowned';
import { attrsOf } from '@/game/data/attributes';
import { hasTrait } from '@/game/data/companionTraits';
import { playerState } from '../fps/PlayerController';
import RiggedFigure from '../character/RiggedFigure';
import LoadoutGear from '../character/LoadoutGear';
import { villagerConfig } from '@/game/data/villagerLooks';
import { HOME_X, HOME_Z, isWatchHours, isWorkingHours } from '@/game/data/villagers';
import { worldEnv } from '@/game/env';
import { dragonAir } from '@/game/dragonAir';
import { horses, mountOf } from '@/game/riding';
import RiggedProp from './RiggedProp';
import { heightOf } from '@/game/data/buildables';
import { hasLineOfSight, GROUND_LOS_Y, navBlocked, navSteer } from '@/game/navgrid';
import { aimFor } from '@/game/combat/sightline';
import { KEEP_PART_BY_ID, SOCKET_BY_ID } from '@/game/data/keep';
import { hashId } from '@/lib/rng';
import { homeGroundY } from './TemplateWorld';
import { isBuilt, isHomeBuilding } from '@/game/types';
import { POND } from '@/game/data/world';
import { CAMP_GUARD_RADIUS, MERCHANT_SPOT, MERCHANT_CAMP_STATION } from '@/game/data/trade';
import { pushOutOfWater } from '@/game/waterworks';
import { preloadClip, type RiggedMinifig } from '@/lib/minifigRig';
import type { CharacterConfig, Villager } from '@/game/types';
import { wrapAngle } from '@/lib/math';
import { attackClip, heldSwing, instantSwing, loadoutArms, runClip, walkClip } from '@/game/combat/fightClips';
import { gameClock } from '@/game/clock';
import { useWorldFrame } from './useWorldFrame';

/** how far an archer can reach a circling dragon — generous, because the
 *  beast is large and the shot is a volley rather than a marksman's */
const AIR_RANGE = 34;
/** how high the saddle sits — the rider is lifted by this when mounted */
const SADDLE_Y = 1.15;
const ENGAGE_RADIUS = 22; // how far from themselves a patrolling defender spots a hostile
const SCOUT_EYES = 30;    // scout order: base sighting range (Wit adds to it)
const MELEE_RANGE = 1.8;
const BOW_RANGE = 16;
/** a swing's cooldown, a blade's and a bow's — and a bow's at a dragon, a hard, high, moving target */
const CD = 1.1;
const BOW_CD = 1.6;
const AIR_CD = 2.6;
// Wave 21: the real recovery constant lives in game/defenders.ts now
// (DOWNED_RECOVER_MS), shared with the new villager-downed path — this file
// never actually referenced its own former local copy (see that export's
// own comment), so there is nothing here for it to replace.

/** Wave 19 · same push-back game/enemyAi/movement.ts gives a raider (its `ds.x/z` scratch
 *  state is shaped the same way, unlike the player's camera-relative
 *  resolver) — pond circle first, then any player-dug waterworks rectangle.
 *  Previously nothing at all: this file stepped a defender straight at a post
 *  or a target with no water check of any kind, a confirmed parity gap
 *  against both the natural POND and Wave 12's dug moats (see waterworks.ts's
 *  own header comment and the ROADMAP "Known gap" note this closes). Called
 *  after every branch that actually advances `ds.x/z` — not the elevated/
 *  tower-watch hold or the dragon-air volley, since neither ever moves a
 *  defender off dry ground. */
function keepOutOfWater(ds: DefenderState) {
  const pd = Math.hypot(ds.x - POND.x, ds.z - POND.z);
  if (pd < POND.radius + 1) {
    ds.x = POND.x + ((ds.x - POND.x) / pd) * (POND.radius + 1);
    ds.z = POND.z + ((ds.z - POND.z) / pd) * (POND.radius + 1);
  }
  const out = pushOutOfWater(ds.x, ds.z, 0.6);
  ds.x = out.x;
  ds.z = out.z;
}

function DefenderFigure({ villager, allDefenders }: { villager: Villager; allDefenders: Villager[] }) {
  const buildings = useGameStore((s) => s.buildings);
  const keep = useGameStore((s) => s.keep);
  const enemies = useEnemyStore((s) => s.enemies);
  const notify = useGameStore((s) => s.notify);

  const h = hashId(villager.id);
  // bare-handed by default (2026-07-20 Armory rework) — a defender only
  // fights properly once the player has spent real Armory stock arming
  // them (see setDefenderLoadout); `undefined` means fists only, no weapon
  // portal rendered below, at the weaker "unarmed" damage tier
  const loadout = villager.loadout;
  const level = villager.level ?? 1;
  // G-10 · the clips his loadout fights and moves in (game/combat/fightClips.ts), and his swing: a bow's shot drawn to
  // its clip's release, a blade's blow at once — each fitted to its cooldown (CD, BOW_CD)
  const arms = loadoutArms(loadout);
  const attack = attackClip(arms), run = runClip(arms), walk = walkClip(arms);
  const swing = loadout === 'bow' ? heldSwing(attack, BOW_CD) : instantSwing(attack, CD);
  // G-10 · his attack clip fetched as he takes up his arms, not at his first swing (a clip loads on its first play)
  useEffect(() => { preloadClip(attack); }, [attack]);

  // shared derived-plus-override look, same as every other homestead figure
  const config: CharacterConfig = useMemo(() => villagerConfig(villager), [villager]);

  // J51 (rest) · a keep-wall station is stored as `stationId = "keep:<socketId>"`
  // rather than a building id, since KeepPart pieces live in `st.keep`, not
  // `st.buildings` — reads `KeepPart.walkway` (keep.ts) the same way a tower
  // station already reads `heightOf('tower')` below.
  const keepSocketId = villager.stationId?.startsWith('keep:') ? villager.stationId.slice(5) : null;
  const keepSocket = keepSocketId ? SOCKET_BY_ID[keepSocketId] : null;
  const keepPart = keep && keepSocketId ? KEEP_PART_BY_ID[keep.parts[keepSocketId] ?? ''] : null;
  // an unraised or unfinished piece is just a marker course — no walkway to stand on
  const keepBuilt = !!(keep && keepSocketId && (keep.built[keepSocketId] ?? 0) >= 1);

  const station = keepSocketId ? null
    : villager.stationId ? buildings.find((b) => b.id === villager.stationId) ?? null : null;
  // Wave 46 (B4) · the merchant camp's own guard post — a second fixed-point
  // stationId sentinel, the same shape as `keep:<socketId>` just above
  // (neither is a real PlacedBuilding id; `station` stays null for both).
  const atMerchantCamp = villager.stationId === MERCHANT_CAMP_STATION;
  // an unfinished tower is just a ghost outline — no battlement to stand on
  const elevated = keepSocket && keep
    ? keepBuilt && !!keepPart?.walkway
    : station?.type === 'tower' && !!station && isBuilt(station);
  const postX = keepSocket && keep ? keep.x + keepSocket.x
    : station ? station.x : atMerchantCamp ? MERCHANT_SPOT.x : HOME_X + Math.cos(h) * 5;
  const postZ = keepSocket && keep ? keep.z + keepSocket.z
    : station ? station.z : atMerchantCamp ? MERCHANT_SPOT.z : HOME_Z + Math.sin(h) * 5;
  // Wave 31 · a home-only mechanic (defenders never post at a destination —
  // see `order` below), so only the two non-elevated (ground-level) branches
  // need homeGroundY; the elevated ones already carry their own real base
  // (keepPart.walkway is keep-relative, station.y already comes from
  // evalPlacement's own now-elevation-aware base).
  const postY = keepSocket && keep
    ? (elevated ? keepPart!.walkway! : homeGroundY(postX, postZ))
    : elevated ? (station!.y ?? 0) + heightOf('tower') : homeGroundY(postX, postZ);

  const ds = useMemo(() => registerDefender(villager.id, postX, postY, postZ), [villager.id]);
  ds.postX = postX; ds.postY = postY; ds.postZ = postZ; ds.elevated = elevated;
  // Shieldwall companion trait: +8 max health; worn armor adds its own
  // smaller bonus on top (chestplate guards the body, helmet the head)
  // Wave 9 · the plate's contribution is now its TIER's (data/armor.ts:
  // iron 6, forged 10, castle-crested 16) rather than a flat 6 for any plate.
  // A legacy `true` reads as iron, so no existing defender lost a point.
  // (G-08 · the sum is game/defenders.ts's defenderMaxHp, which the garrison's balance table reads too.)
  ds.maxHp = defenderMaxHp(villager);
  ds.hp = Math.min(ds.hp, ds.maxHp); // (at his first render, Infinity: in full health)

  const group = useRef<THREE.Group>(null);
  const [clip, setClip] = useState('anim_r_restpose');
  // G-10 · swings begun, each played from its start (RiggedFigure's cue); and a bow's shot drawn and not yet loosed:
  // the raider it is drawn at (or the dragon) and the seconds left to its release
  const [cue, setCue] = useState(0);
  const draw = useRef<{ at: number | 'dragon'; t: number } | null>(null);
  const [rig, setRig] = useState<RiggedMinifig | null>(null);
  const yaw = useRef(0);
  // patrol phase seeded from the id so multiple defenders spread around the
  // circuit instead of marching in a stack
  const patrolA = useRef((h % 628) / 100);
  // K54 · how fast this defender is actually travelling, fed to the mount's
  // walk cycle. Measured from displacement rather than read off any one
  // behaviour branch, because patrol, charge, scout and retreat each move
  // them by their own rules and all of them should make the horse walk.
  const [ridePace, setRidePace] = useState(0);
  const pace = useRef({ x: 0, z: 0, v: -1 });

  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    // G-10 · a shot drawn lasts only while the frame carries it on: one he does not shoot on at the same mark this frame
    // — he is downed, has lost it, or turned to another — is let go, and never lands
    const drawn = draw.current;
    draw.current = null;

    const pc = pace.current;
    const moved = Math.hypot(ds.x - pc.x, ds.z - pc.z) / Math.max(dt, 1 / 240);
    pc.x = ds.x; pc.z = ds.z;
    const want = moved > 0.4 ? Math.min(moved, 4.2) : 0;
    if (Math.abs(want - pc.v) > 0.55) { pc.v = want; setRidePace(want); }

    // downed (game/actorDowned.ts): hidden and frozen where they fell until
    // the recovery time, then back on their feet at full health
    if (applyDownedGate(ds, g)) return;

    ds.attackCd = Math.max(0, ds.attackCd - dt);
    ds.hurtCd = Math.max(0, ds.hurtCd - dt);

    // Phase 24C: the captain's standing order shapes everything below. A
    // player off in another realm gets patrol behavior regardless — the
    // defenders answer to the homestead, not a distant summons. Wave 23:
    // orderFor() resolves this ONE defender's own roster override first,
    // falling back to the fleet order — see game/defenders.ts.
    const order = useGameStore.getState().destination ? 'patrol' : orderFor(villager.id);
    // G-08 · the rally order: hold the point the player planted (game/rally.ts) — with none planted, every branch
    // below takes 'rally' as it takes patrol. A defender rallied off a battlement or a tower is on the ground with the
    // raiders, and sights them from there (`elevated` is his post's; ds.elevated, where he stands now, is what his eye
    // below reads).
    const rally = order === 'rally' ? defenderOrders.rally : null;
    ds.elevated = elevated && !rally;
    // Longshot companion trait: +6 bow range
    const range = loadout === 'bow' ? BOW_RANGE + (hasTrait(villager, 'def_longshot') ? 6 : 0) : MELEE_RANGE;
    if (rally && Math.hypot(rally.x - ds.x, rally.z - ds.z) > RALLY_HOLD) {
      // making his way to it, by the home grid's plan round what stands (a shut wall, a building), fighting nothing on
      // the way: a rally gathers the garrison first
      const speed = 3.0 * (mountOf(villager.id) ? 1.9 : 1);
      const step = navSteer(ds, rally.x, rally.z, dt);
      ds.x += step.nx * speed * dt;
      ds.z += step.nz * speed * dt;
      const diff = wrapAngle(Math.atan2(-step.nx, -step.nz) - yaw.current);
      yaw.current += diff * Math.min(1, dt * 3);
      if (clip !== run) setClip(run);
      keepOutOfWater(ds);
      g.position.set(ds.x, homeGroundY(ds.x, ds.z), ds.z);
      g.rotation.y = yaw.current + Math.PI;
      return;
    }

    // target selection by order: Attack converges on the threat nearest the
    // PLAYER from any distance; Follow watches the player's back; Scout sees
    // wider; Patrol spots hostiles from wherever the circuit has them (24C/22)
    let target: EnemyData | null = null;
    if (rally) {
      // holding the rally: what comes within reach of it, nearest the point first (game/rally.ts's rallyFoe)
      target = rallyFoe(rally, enemies.filter((e) => e.mob.state !== 'dying'), (e) => e.mob, range);
    } else if (order === 'attack') {
      let bestD = Infinity;
      for (const e of enemies) {
        if (e.mob.state === 'dying') continue;
        const d = Math.hypot(e.mob.x - playerState.x, e.mob.z - playerState.z);
        if (d < bestD) { bestD = d; target = e; }
      }
    } else {
      const cx = order === 'follow' ? playerState.x : ds.x;
      const cz = order === 'follow' ? playerState.z : ds.z;
      let bestD = order === 'scout' ? SCOUT_EYES : ENGAGE_RADIUS;
      for (const e of enemies) {
        if (e.mob.state === 'dying') continue;
        const d = Math.hypot(e.mob.x - cx, e.mob.z - cz);
        if (d < bestD) { bestD = d; target = e; }
      }
    }

    // a scout calls out every hostile they lay eyes on, once each — Wit
    // (Phase 24A) sharpens how far those eyes reach
    if (order === 'scout') {
      const eyes = SCOUT_EYES + attrsOf(villager.id).wit;
      for (const e of enemies) {
        if (e.mob.state === 'dying' || scoutReported.has(e.id)) continue;
        if (Math.hypot(e.mob.x - ds.x, e.mob.z - ds.z) < eyes) {
          scoutReported.add(e.id);
          notify(`👁️ ${villager.name} sights ${foeNamed(e.kind)}!`, true);
        }
      }
    }

    if (!target && rally) {
      // nothing in reach of the rally: his own place by the point, at any hour — a rally is an order given now, as
      // follow is, not a standing duty that keeps the shift
      const spot = rallySpot(rally, h, navBlocked);
      const dxS = spot.x - ds.x;
      const dzS = spot.z - ds.z;
      const dS = Math.hypot(dxS, dzS);
      if (dS > 0.3) {
        const step = Math.min(dS, 1.5 * dt);
        ds.x += (dxS / dS) * step;
        ds.z += (dzS / dS) * step;
        const diff = wrapAngle(Math.atan2(-dxS, -dzS) - yaw.current);
        yaw.current += diff * Math.min(1, dt * 3);
        if (clip !== walk) setClip(walk);
      } else if (clip !== 'anim_r_restpose') setClip('anim_r_restpose');
      keepOutOfWater(ds);
      g.position.set(ds.x, homeGroundY(ds.x, ds.z), ds.z);
      g.rotation.y = yaw.current + Math.PI;
      return;
    }

    if (!target) {
      // OFF WATCH (2026-07-20): defenders keep the opposite shift to the
      // working folk — the watch stands at night, when skeletons rise and
      // raiders come, and stands down by day. Only applies with nothing to
      // fight AND no IMMEDIATE order.
      //
      // G28 · `scout` used to be lumped in with attack/follow as "an explicit
      // order, obeyed at any hour", which meant a scouting defender never
      // stood down and simply never slept. But scout is a STANDING sweep, the
      // same kind of open-ended duty as patrol — it is attack and follow that
      // are immediate commands worth breaking the watch for. Scout now keeps
      // the shift.
      //
      // The target check above already ran, so a daylight threat still gets
      // answered either way. Each defender claims their own bed — a real
      // persisted ownership (`gameStore.claimBed`, requested 2026-07-30 to
      // replace this and Villagers.tsx's `assignedSleepSpot` own independent
      // rank computations, which had no way to notice if they'd picked the
      // same bed) — sharing the SAME claim pool day-sleepers use, so the two
      // shifts can no longer double-book a mattress. Falls back to the
      // guard's own post, not a bed, when none is available to claim — a
      // defender's own resting spot, distinct from a plain villager's.
      // L67 · every standing order keeps the shift, not just patrol and
      // scout. `attack` with nothing left to attack used to fall through to
      // the circuit below, so a guard told to charge went on walking rounds
      // in broad daylight for the rest of the day. `follow` is the one
      // exception: escorting the player is a thing the player can see and
      // called for directly.
      // N80 · a day-shift defender keeps the OPPOSITE clock to the default
      // night watch — on duty during working hours, resting at night —
      // so the garrison can cover the whole day once the player assigns at
      // least one defender to days. `villager.shift` absent means 'night',
      // the original single blanket shift (see its own doc comment).
      const onWatch = villager.shift === 'day' ? isWorkingHours(worldEnv.time) : isWatchHours(worldEnv.time);
      if (!onWatch && order !== 'follow') {
        const st = useGameStore.getState();
        const hasClaimableBed = st.buildings.some((b) => b.type === 'bed' && isBuilt(b) && isHomeBuilding(b)
          && (b.owner === villager.id || !b.owner));
        const rest = hasClaimableBed ? st.claimBed(villager.id) : { x: ds.postX, z: ds.postZ };
        const rx = rest.x;
        const rz = rest.z;
        const dxR = rx - ds.x;
        const dzR = rz - ds.z;
        const dR = Math.hypot(dxR, dzR);
        if (dR > 0.7) {
          const step = Math.min(dR, 1.5 * dt);
          ds.x += (dxR / dR) * step;
          ds.z += (dzR / dR) * step;
          const desired = Math.atan2(-dxR, -dzR);
          const diff = wrapAngle(desired - yaw.current);
          yaw.current += diff * Math.min(1, dt * 3);
          if (clip !== walk) setClip(walk);
        } else if (clip !== 'anim_r_restpose') setClip('anim_r_restpose');
        keepOutOfWater(ds);
        g.position.set(ds.x, hasClaimableBed ? 0 : ds.postY, ds.z);
        g.rotation.y = yaw.current + Math.PI;
        return;
      }
      if (order === 'follow') {
        // form up behind the player, spread by each defender's own hash
        const fx = playerState.x + Math.cos(h) * 2.6;
        const fz = playerState.z + Math.sin(h) * 2.6;
        const dxF = fx - ds.x;
        const dzF = fz - ds.z;
        const dF = Math.hypot(dxF, dzF);
        if (dF > 1.2) {
          const step = Math.min(dF, 3.4 * dt); // hustle to keep pace
          ds.x += (dxF / dF) * step;
          ds.z += (dzF / dF) * step;
          const desired = Math.atan2(-dxF, -dzF);
          const diff = wrapAngle(desired - yaw.current);
          yaw.current += diff * Math.min(1, dt * 4);
          if (clip !== run) setClip(run);
        } else if (clip !== 'anim_r_restpose') setClip('anim_r_restpose');
        keepOutOfWater(ds);
        g.position.set(ds.x, 0, ds.z);
        g.rotation.y = yaw.current + Math.PI;
        return;
      }
      if (elevated && order !== 'scout') {
        // tower watch: hold the battlement — being out of ground reach IS
        // the point of stationing up top, so no ground circuit
        ds.x += (ds.postX - ds.x) * Math.min(1, dt * 1.5);
        ds.z += (ds.postZ - ds.z) * Math.min(1, dt * 1.5);
        if (clip !== 'anim_r_restpose') setClip('anim_r_restpose');
        g.position.set(ds.x, ds.postY, ds.z);
        g.rotation.y = yaw.current + Math.PI;
        return;
      }
      // active circuit (Phase 22): steady rounds — wide sweeps free-roaming,
      // tight loops when stationed; Scout doubles the sweep at a jog
      // (the merchant's camp has walls now that stop a walker: its guard's
      // rounds stay inside the yard — CAMP_GUARD_RADIUS, data/trade.ts)
      const radius = order === 'scout' ? 30 : atMerchantCamp ? CAMP_GUARD_RADIUS : station ? 6 : 15;
      const pace = order === 'scout' ? 2.1 : 1.3;
      patrolA.current += (pace / radius) * dt;
      const txP = ds.postX + Math.cos(patrolA.current) * radius;
      const tzP = ds.postZ + Math.sin(patrolA.current) * radius;
      const dxP = txP - ds.x;
      const dzP = tzP - ds.z;
      const dP = Math.hypot(dxP, dzP) || 1;
      const step = Math.min(dP, (pace + 0.3) * dt);
      ds.x += (dxP / dP) * step;
      ds.z += (dzP / dP) * step;
      const desired = Math.atan2(-dxP, -dzP);
      const diff = wrapAngle(desired - yaw.current);
      yaw.current += diff * Math.min(1, dt * 3);
      const wantClip = order === 'scout' ? run : walk;
      if (clip !== wantClip) setClip(wantClip);
      keepOutOfWater(ds);
      g.position.set(ds.x, order === 'scout' ? 0 : ds.postY, ds.z);
      g.rotation.y = yaw.current + Math.PI;
      return;
    }

    // G26 · an archer looks UP. A dragon circling the homestead used to be
    // ignored outright because nothing on the ground had an air branch — the
    // beast burned the place down while armed defenders stood underneath it.
    // Bows only: a halberd is no answer to something at fifteen metres.
    if (loadout === 'bow' && dragonAir.hostile && dragonAir.hit) {
      const dxD = dragonAir.x - ds.x;
      const dzD = dragonAir.z - ds.z;
      const standY = rally ? homeGroundY(ds.x, ds.z) : ds.postY;
      const slant = Math.hypot(dxD, dzD, dragonAir.y - standY);
      if (slant <= AIR_RANGE) {
        const desired = Math.atan2(-dxD, -dzD);
        const diff = wrapAngle(desired - yaw.current);
        yaw.current += diff * Math.min(1, dt * 4);
        if (clip !== attack) setClip(attack);
        if (drawn?.at === 'dragon') {
          if ((drawn.t -= dt) > 0) draw.current = drawn;
          else dragonAir.hit(`${villager.name}'s arrow`);
        } else if (ds.attackCd <= 0) {
          // slower than a ground shot: it is a hard, high, moving target
          ds.attackCd = AIR_CD;
          setCue((c) => c + 1);
          draw.current = { at: 'dragon', t: swing.hit };
        }
        g.position.set(ds.x, standY, ds.z);
        g.rotation.y = yaw.current + Math.PI;
        return;
      }
    }

    // An arrow lands only on a clear sightline: a bow guard whose raider stands in range behind a wall turns to the
    // nearest raider in range he can see, and with none closes in on his own until he can — he used to stand there
    // for good (game/combat/sightline.ts)
    // (Wave 69 · a guard posted up on a wall shoots from up there: the keep's walls stop a sightline now, and one drawn
    // from the ground at his post starts inside his own wall — the same height blows.ts takes for a guard posted up)
    const eyeY = (ds.elevated ? ds.postY : 0) + GROUND_LOS_Y;
    let blocked = false;
    if (loadout === 'bow') {
      ({ target, blocked } = aimFor(
        target, enemies.filter((e) => e.mob.state !== 'dying'), (e) => Math.hypot(e.mob.x - ds.x, e.mob.z - ds.z), range,
        (e) => hasLineOfSight(ds.x, eyeY, ds.z, e.mob.x, GROUND_LOS_Y, e.mob.z),
      ));
    }
    const dxT = target.mob.x - ds.x;
    const dzT = target.mob.z - ds.z;
    const dT = Math.hypot(dxT, dzT) || 1;
    const inRange = dT <= range && !blocked;

    if (!inRange) {
      // G27 · a defender with a stabled horse assigned rides it, which is
      // what makes catching one worth the trouble: mounted patrols cover the
      // ground far faster and reach a raid before it reaches the walls
      const mounted = !!mountOf(villager.id);
      const speed = (order === 'attack' ? 3.0 : 2.3) * (mounted ? 1.9 : 1);
      // closing in on a raider he cannot see, round what stands between them, by the home grid's plan
      const step = blocked ? navSteer(ds, target.mob.x, target.mob.z, dt) : { nx: dxT / dT, nz: dzT / dT };
      ds.x += step.nx * speed * dt;
      ds.z += step.nz * speed * dt;
      const desired = Math.atan2(-step.nx, -step.nz);
      const diff = wrapAngle(desired - yaw.current);
      yaw.current += diff * Math.min(1, dt * 3);
      if (clip !== run) setClip(run);
    } else {
      const desired = Math.atan2(-dxT, -dzT);
      const diff = wrapAngle(desired - yaw.current);
      yaw.current += diff * Math.min(1, dt * 4);
      if (clip !== attack) setClip(attack);
      // Courage (Phase 24A) weights the swing; Riposte trait adds steel;
      // a bare-fisted defender (no Armory weapon spent on them yet) hits
      // noticeably softer than one armed with sword/halberd — real reason
      // to spend that stock rather than leaving the roster unarmed.
      // Wave 11 · the expression itself moved to `defenderStrike`
      // (game/defenders.ts), term for term, so the AI reasoner's own
      // `engage_threat` action swings for exactly this and cannot drift
      // from it — see that function's comment.
      const strike = (e: EnemyData) => {
        e.hp -= defenderStrike(villager);
        if (e.hp <= 0 && e.mob.state !== 'dying') resolveEnemyKill(e, { by: 'defender', villager });
      };
      if (loadout === 'bow') {
        // Wave 20 · a bow shot needs a real unobstructed sightline (an
        // elevated guard does reach this branch once he has a target —
        // only his idle watch returns early above — and shoots from his
        // post's height: eyeY). G-10 · drawn as the cooldown runs out, it
        // is loosed on the clip's release, at the raider it was drawn at,
        // the sightline asked again then; the cooldown runs from the draw.
        if (drawn?.at === target.id) {
          if ((drawn.t -= dt) > 0) draw.current = drawn;
          else if (hasLineOfSight(ds.x, eyeY, ds.z, target.mob.x, GROUND_LOS_Y, target.mob.z)) strike(target);
        } else if (ds.attackCd <= 0) {
          ds.attackCd = BOW_CD;
          setCue((c) => c + 1);
          draw.current = { at: target.id, t: swing.hit };
        }
      } else if (ds.attackCd <= 0) {
        // melee is 1.8m contact range, never behind a wall in practice, so
        // it pays no sightline check
        ds.attackCd = CD;
        setCue((c) => c + 1);
        strike(target);
      }
    }

    // (AI wave 2) enemies now genuinely target and strike defenders from
    // their own AI (game/enemyAi/) — the old passive "retaliation tax" that
    // approximated being hit back is gone; tower elevation still protects,
    // because ground enemies skip elevated defenders entirely

    // Wave 57 (F6): a small, local push-apart so a shared engagement doesn't
    // stack multiple defenders on the same point — mirrors game/enemyAi/movement.ts's own
    // pack-separation formula exactly ((dir)*(R-d)*0.5), just with a
    // loadout-varied radius: melee holds a tight shieldwall just past its own
    // MELEE_RANGE=1.8, bow fans into a looser skirmish line (it already has
    // BOW_RANGE=16 of standoff once at range — this keeps the line loose on
    // the way in too). Iterates the CURRENT roster passed down from
    // Defenders() rather than Object.entries(defenderState) directly —
    // defenderState is never garbage-collected, so a villager reassigned off
    // the `defender` job would otherwise leave a permanent stale-position
    // ghost in it that this loop would keep pushing against forever. Reached
    // only once a defender has a live `target` (patrol/follow/rest/tower-
    // watch all `return` earlier above), so this is combat-only by
    // construction, same gating the enemies' own version (game/enemyAi/step.ts) uses
    // (`state === 'chase' || 'attack'`).
    const SEP_R = loadout === 'bow' ? 4.0 : 2.0;
    for (const other of allDefenders) {
      if (other.id === villager.id) continue;
      const os = defenderState[other.id];
      if (!os || os.state === 'downed') continue;
      const sx = ds.x - os.x;
      const sz = ds.z - os.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < SEP_R) {
        ds.x += (sx / sd) * (SEP_R - sd) * 0.5;
        ds.z += (sz / sd) * (SEP_R - sd) * 0.5;
      }
    }

    // common tail for both branches above: only the chase step (the !inRange
    // branch) actually moves ds.x/z, but the water push belongs here rather
    // than duplicated inside it, since a standing-and-swinging defender is
    // already out of the water by definition (they got there by chasing)
    // (G-08 · holding a rally, neither the chase step nor the push apart takes him past its edge; he stands on the
    // ground)
    if (rally) ({ x: ds.x, z: ds.z } = holdWithin(rally, ds.x, ds.z));
    keepOutOfWater(ds);
    g.position.set(ds.x, rally ? homeGroundY(ds.x, ds.z) : ds.postY, ds.z);
    g.rotation.y = yaw.current + Math.PI;
  });

  // K54 · G27 gave a mounted defender the speed and the assignment but never
  // the horse — they simply moved faster with nothing under them. The mount
  // is rendered here, and the rider lifted onto its back.
  const mountId = mountOf(villager.id);
  const mountUrl = mountId ? horses[mountId]?.url : null;
  const mountAsset = mountUrl ? mountUrl.split('/').pop()!.replace(/\.glb$/i, '') : null;

  return (
    <group ref={group}>
      {mountAsset && (
        <Suspense fallback={null}>
          {/* the horse's own walk cycle runs off the rider's pace */}
          <RiggedProp assetId={mountAsset} height={1.7} gaitSpeed={ridePace} />
        </Suspense>
      )}
      <group position-y={mountAsset ? SADDLE_Y : 0}>
      <RiggedFigure
        config={config} height={1.7} clip={clip} onReady={setRig} seatedLegPose={!!mountAsset}
        // G-10 · his attack clip once a swing (it holds its last frame, the stance at rest, till the next)
        loop={clip !== attack} timeScale={clip === attack ? swing.timeScale : 1} cue={cue} from={clip === attack ? swing.from : 0}
      />
      {/* the weapon the Armory armed them with (none while `loadout` is
          undefined), worn armor, and — Wave 9 — a carrier too (any job may
          wear one): same free hips joint, so it never fights the weapon in
          their hand */}
      <LoadoutGear rig={rig} loadout={loadout} tier={villager.loadoutTier} gear={villager.gear} />
      </group>
    </group>
  );
}

export default function Defenders() {
  const villagers = useGameStore((s) => s.villagers).filter((v) => v.job === 'defender');
  return (
    <>
      {villagers.map((v) => <DefenderFigure key={v.id} villager={v} allDefenders={villagers} />)}
    </>
  );
}
