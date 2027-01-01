'use client';
// Homestead defense patrols (Phase 19): recruited villagers assigned the
// 'defender' job actively fight raiders instead of fleeing home like every
// other villager. Rendered/driven entirely separately from Villagers.tsx
// (which explicitly filters defenders out) since their behavior is a real
// combat AI, not a wander/flee/bed-seek loop.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { foeCalled, foesIn, useEnemyStore, resolveEnemyKill, type EnemyData } from '@/game/combat';
import {
  DEFENDER_BOW_CD, DEFENDER_CD, registerDefender, orderFor, defenderStrike, healthOf, defenderOrders, guardAt, scoutReported, defenderState,
} from '@/game/defenders';
import { courageOf } from '@/game/contentment';
import { healsBy } from '@/game/infirmary';
import { defenderFoe, ENGAGE_RADIUS, SCOUT_EYES } from '@/game/defenderTarget';
import { scoutMark } from '@/game/markedFoes';
import { RALLY_HOLD, holdWithin, rallySpot } from '@/game/rally';
import { applyDownedGate } from '@/game/actorDowned';
import { attrsOf } from '@/game/data/attributes';
import { hasTrait } from '@/game/data/companionTraits';
import { playerState } from '../fps/PlayerController';
import RiggedFigure from '../character/RiggedFigure';
import LoadoutGear from '../character/LoadoutGear';
import { villagerConfig } from '@/game/data/villagerLooks';
import { guardsHome, HOME_X, HOME_Z, isWatchHours, isWorkingHours } from '@/game/data/villagers';
import { worldEnv } from '@/game/env';
import { dragonAir, dragonAirBlack } from '@/game/dragonAir';
import { horses, mountOf } from '@/game/riding';
import RiggedProp from './RiggedProp';
import { GUARD } from '@/game/data/posts';
import { stationAt } from '@/game/data/stations';
import { comesAfter, findHisFeet, guardsPost, isBetween, isUpThere, leadsHere, pass, socketOf, wayTo, wayToRaider } from '@/game/guardPost';
import { getNavGrid, headFor, inSight, navBlocked, navReachable, navSteer, straightTo } from '@/game/navgrid';
import { footing, heldFor, isBy, notHeld, stopAtEdge, stopAtSolids, tellHeld } from '@/game/walking';
import { feetOf } from '@/game/hitbox';
import { stillStands } from '@/game/combat/knockdown';
import { aimFor } from '@/game/combat/sightline';
import { KEEP_SITE_ID, siteById, siteSocketWorld } from '@/game/sites/sites';
import { hashId } from '@/lib/rng';
import { homeGroundY } from '@/game/ground';
import { figureTurn, yawTo } from '@/game/facing';
import { inTalkWith } from '@/game/villageTalk';
import { CAMP_GUARD_RADIUS, MERCHANT_SPOT, MERCHANT_CAMP_STATION } from '@/game/data/trade';
import { onTheBank } from '@/game/waterworks';
import { preloadClip, type RiggedMinifig } from '@/lib/minifigRig';
import { RIDERS_REACH, SADDLE_Y } from '@/lib/horses';
import { AT_THE_READY, HANDS_UP, SEATED, type Stance } from '@/lib/rig/stances';
import type { FigureLook, Villager } from '@/game/types';
import { wrapAngle } from '@/lib/math';
import { modelName } from '@/lib/modelName';
import { biteOf, leapOn } from '@/game/combat/bite';
import { guardWields } from '@/game/crafting/allies';
import { attackClip, heldSwing, instantSwing, loadoutArms, runClip, walkClip } from '@/game/combat/fightClips';
import { useWorldFrame } from './useWorldFrame';

/** how far an archer can reach a circling dragon — generous, because the
 *  beast is large and the shot is a volley rather than a marksman's */
const AIR_RANGE = 34;
const MELEE_RANGE = 1.8;
const BOW_RANGE = 16;
/** a bow's cooldown at a dragon, a hard, high, moving target */
const AIR_CD = 2.6;
/** whom a blade reaches is no farther up or down than this (metres) */
const LEVEL = 1.5;
/** a guard up on a wall goes along it to a raider who is no farther off there than this (metres) */
const ALONG_THE_WALL = 8;
/** Up against something for this long he stands still, and does not walk on the spot. And if there is no way for him to where
 *  he goes, or he was told to go there and gets no farther, somebody lets him through once he has been held up so long: his own
 *  people shut that gate (seconds). */
const STANDS_STILL = 0.2, LET_THROUGH = 3;
/** he goes on after a raider, whichever way round leads to him, until that one is so much farther than he sees from where he
 *  last saw him (metres) */
const KEEPS_IN_SIGHT = 8;
/** nobody has to be let through to where he is as good as there already (metres) */
const AS_GOOD_AS_THERE = 2.5;
/** whoever has got no farther toward his bed for so long, let through or not, lies down where he is (seconds) */
const GIVES_UP = 12;
const REST = 'anim_r_restpose';
/** how fast he goes to bed or to his post, and how fast to a fight or where he is called (metres a second) */
const WALK = 1.5, RUN = 3;
// Wave 21: the real recovery constant lives in game/defenders.ts now
// (DOWNED_RECOVER_MS), shared with the new villager-downed path — this file
// never actually referenced its own former local copy (see that export's
// own comment), so there is nothing here for it to replace.

function DefenderFigure({ villager, allDefenders }: { villager: Villager; allDefenders: Villager[] }) {
  const buildings = useGameStore((s) => s.buildings);
  const keep = useGameStore((s) => s.keep);
  // the homestead's foes: he stands guard there and nowhere else (a band left standing in another world drew him off
  // the map on the Attack order, being the nearest to a player at its coordinates)
  const enemies = useEnemyStore(() => foesIn(null));
  const notify = useGameStore((s) => s.notify);
  const guardHealthPlus = useGameStore((s) => s.gifts.guardHealthPlus);

  const h = hashId(villager.id);
  // bare-handed by default (2026-07-20 Armory rework) — a defender only
  // fights properly once the player has spent real Armory stock arming
  // them (see setDefenderLoadout); `undefined` means fists only, no weapon
  // portal rendered below, at the weaker "unarmed" damage tier
  const loadout = villager.loadout;
  // G-10 · the clips his loadout fights and moves in (game/combat/fightClips.ts), and his swing: a bow's shot drawn to
  // its clip's release, a blade's blow at once — each fitted to its cooldown, which his weapon has a say in
  const arms = loadoutArms(loadout);
  const attack = attackClip(arms), run = runClip(arms), walk = walkClip(arms);
  const weapon = useGameStore((s) => guardWields(s.pieces, villager)), cooldown = (loadout === 'bow' ? DEFENDER_BOW_CD : DEFENDER_CD) * (weapon?.pace ?? 1);
  const swing = loadout === 'bow' ? heldSwing(attack, cooldown) : instantSwing(attack, cooldown);
  // G-10 · his attack clip fetched as he takes up his arms, not at his first swing (a clip loads on its first play)
  useEffect(() => { preloadClip(attack); }, [attack]);

  // shared derived-plus-override look, same as every other homestead figure
  const config: FigureLook = useMemo(() => villagerConfig(villager), [villager]);

  // J51 (rest) · a keep-wall station is stored as `stationId = "keep:<socketId>"`
  // rather than a building id, since KeepPart pieces live in `st.keep`, not
  // `st.buildings`
  const keepSocketId = socketOf(villager);
  const castle = keepSocketId ? siteById({ keep, sites: [] }, KEEP_SITE_ID) : null;

  const station = keepSocketId ? null
    : villager.stationId ? buildings.find((b) => b.id === stationAt(villager.stationId!).building) ?? null : null;
  // Wave 46 (B4) · the merchant camp's own guard post — a second fixed-point
  // stationId sentinel, the same shape as `keep:<socketId>` just above
  // (neither is a real PlacedBuilding id; `station` stays null for both).
  const atMerchantCamp = villager.stationId === MERCHANT_CAMP_STATION;
  // up behind the battlements of the keep's piece of wall, or of a watch
  // tower (data/posts.ts) — once that is finished, and as long as it stands
  const up = guardsPost({ keep, buildings }, villager, useGameStore((s) => comesAfter(s.villagers, villager)));
  // ...and else on the ground (Wave 31 · the homestead's: defenders never post
  // at a destination, see `order` below)
  const { x: postX, z: postZ } = up?.at ?? (castle && siteSocketWorld(castle, keepSocketId!)) ?? station
    ?? (atMerchantCamp ? MERCHANT_SPOT : { x: HOME_X + Math.cos(h) * 5, z: HOME_Z + Math.sin(h) * 5 });
  const postY = up ? up.at.y : homeGroundY(postX, postZ);
  const mounted = !!mountOf(villager.id);

  const ds = useMemo(() => registerDefender(villager.id, postX, postY, postZ), [villager.id]);
  ds.postX = postX; ds.postY = postY; ds.postZ = postZ;
  // Shieldwall companion trait: +8 max health; worn armor adds its own
  // smaller bonus on top (chestplate guards the body, helmet the head)
  // Wave 9 · the plate's contribution is now its TIER's (data/armor.ts:
  // iron 6, forged 10, castle-crested 16) rather than a flat 6 for any plate.
  // A legacy `true` reads as iron, so no existing defender lost a point.
  // (G-08 · the sum is game/defenders.ts's defenderMaxHp, which the garrison's balance table reads too.)
  healthOf(ds, villager, guardHealthPlus);

  const group = useRef<THREE.Group>(null);
  const [clip, setClip] = useState(REST);
  // on foot or in the saddle on the ground; up on his post, where a crossbowman has his crossbow at the ready; or on his way
  // there, hand over hand
  const [stands, setStands] = useState<'ground' | 'post' | 'climbs'>('ground');
  // where his horse waits for him meanwhile
  const horse = useRef<THREE.Group>(null);
  // what he is about, what he has in his way there, and whether he is being let through it
  const task = useRef(''), held = useRef(notHeld()), isLetThrough = useRef(false);
  const [about, setAbout] = useState('');
  // the raider he has been going for, and where he himself was when he last saw him
  const after = useRef<{ id: number; x: number; z: number } | null>(null);
  // a bed of his own, looked for again only when there are other pieces or other people about
  const rest = useRef<Pick<GameState, 'buildings' | 'villagers'> & { bed: ReturnType<GameState['claimBed']> } | null>(null);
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
    const lies = applyDownedGate(ds, g);
    if (horse.current) horse.current.visible = !lies;
    if (lies) return;

    // where he was, and what he stands on there: at first, up on his post
    const st = useGameStore.getState(), post = up && wayTo(st, up), from = { x: ds.x, z: ds.z };
    // what the pictures in the great hall give him (game/mosaic/gifts.ts)
    const { guardPaceTimes, guardEyesPlus, dragonShotTimes, guardTimes, guardMeleePlus } = st.gifts, runs = RUN * guardPaceTimes;
    findHisFeet(ds, post);

    ds.attackCd = Math.max(0, ds.attackCd - dt);
    ds.hurtCd = Math.max(0, ds.hurtCd - dt);

    // Phase 24C: the captain's standing order shapes everything below. A
    // player off in another realm gets patrol behavior regardless — the
    // defenders answer to the homestead, not a distant summons. Wave 23:
    // orderFor() resolves this ONE defender's own roster override first,
    // falling back to the fleet order — see game/defenders.ts.
    const order = useGameStore.getState().destination ? 'patrol' : orderFor(villager.id);
    // G-08 · the rally order: hold the point the player planted (game/rally.ts) — with none planted, every branch
    // below takes 'rally' as it takes patrol.
    const rally = order === 'rally' ? defenderOrders.rally : null;
    let plays = REST;
    const play = (next: string) => { plays = next; };
    /** turns him that way, `pace` of what is left of it a second */
    const look = (way: number, pace = 3) => { yaw.current += wrapAngle(way - yaw.current) * Math.min(1, dt * pace); };
    /** what he is about now: what held him up while he was about something else does not count any more */
    const isAbout = (what: string) => {
      if (task.current === what) return;
      task.current = what;
      setAbout(what);
      held.current = notHeld();
      isLetThrough.current = false;
    };
    // where he walks to in this frame, if he does
    let goal: { x: number; z: number } | null = null;
    /** The frame's last word: what he would walk into stops him, and he stands on what is under him. `going`: he was told to
     *  go where he is going, and is not there yet. */
    const stand = (going = false) => {
      if (!ds.climb) {
        const { x, z } = onTheBank(ds.x, ds.z), stopped = stopAtSolids(null, Object.assign(ds, { x, z }), from, GUARD.r);
        if (isLetThrough.current && goal && (ds.x !== x || ds.z !== z)) {
          Object.assign(ds, { x, z });
        } else {
          tellHeld(held.current, ds, stopped, !!goal, dt);
          isLetThrough.current = heldFor(held.current) >= LET_THROUGH && (going || (!!goal && !navReachable(from.x, from.z, goal.x, goal.z)));
          if (held.current.now >= STANDS_STILL && (plays === walk || plays === run)) plays = REST;
        }
        ds.y = footing(null, ds, dt);
      }
      g.position.set(ds.x, ds.y, ds.z);
      g.rotation.y = figureTurn(yaw.current);
      if (plays !== clip) setClip(plays);
      const now = !ds.climb ? 'ground' : isUpThere(ds) ? 'post' : 'climbs';
      if (now !== stands) setStands(now);
      // his horse goes with him, but not up a wall
      const h = horse.current;
      if (h && !ds.climb) {
        h.position.copy(g.position);
        h.rotation.copy(g.rotation);
      } else if (h && ds.climb) {
        const [foot] = ds.climb.way.corners;
        h.position.set(foot.x, foot.y, foot.z);
      }
    };
    /** (the way round would lead him back out of the wall that he is let through) */
    const heads: typeof headFor = (...where) => (isLetThrough.current ? straightTo : headFor)(...where);
    /** Goes on up to where he belongs (`way`; null: down on the ground), if he is not there. Returns whether this frame went
     *  into that. */
    const passes = (way: typeof post, pace: number): boolean => {
      const passing = pass(ds, way, pace, dt, heads);
      if (!passing) return false;
      if (passing.yaw !== null) look(passing.yaw, passing.climbs ? 8 : 4);
      play(passing.climbs || pace < 2 ? walk : run);
      goal = way?.corners[0] ?? null;
      stand(true);
      return true;
    };
    /** up on his post, over to his own spot on it */
    const stepsOver = () => {
      ds.x += (ds.postX - ds.x) * Math.min(1, dt * 1.5);
      ds.z += (ds.postZ - ds.z) * Math.min(1, dt * 1.5);
    };
    /** a step to a spot, by a way round what is in between */
    const walksTo = (x: number, z: number, pace: number, by = heads): number => {
      const { nx, nz, dist } = by(ds, x, z, dt), step = Math.min(dist, pace * dt);
      goal = { x, z };
      ds.x += nx * step;
      ds.z += nz * step;
      look(Math.atan2(-nx, -nz), pace > 3 ? 4 : 3);
      return dist;
    };
    // Longshot companion trait: +6 bow range
    const range = loadout === 'bow' ? BOW_RANGE + (hasTrait(villager, 'def_longshot') ? 6 : 0)
      : mounted && !ds.climb ? RIDERS_REACH : MELEE_RANGE;
    if (rally && passes(null, runs)) return; // down from his post first
    if (rally && Math.hypot(rally.x - ds.x, rally.z - ds.z) > RALLY_HOLD) {
      // making his way to it, by the home grid's plan round what stands (a shut wall, a building), fighting nothing on
      // the way: a rally gathers the garrison first
      isAbout('rally');
      ds.busy = true;
      const speed = runs * (mounted ? 1.9 : 1);
      const step = (isLetThrough.current ? straightTo : navSteer)(ds, rally.x, rally.z, dt);
      goal = rally;
      ds.x += step.nx * speed * dt;
      ds.z += step.nz * speed * dt;
      look(Math.atan2(-step.nx, -step.nz));
      play(run);
      stand(true);
      return;
    }

    // whom he fights, by his order and by whom the player has marked
    let target = defenderFoe(enemies, {
      order, rally, me: ds, player: playerState, range, posted: !!up && order === 'patrol', bow: loadout === 'bow', farther: guardEyesPlus,
    });

    // the way round to the one he goes for may lead him far off, to a gate on the other side: he does not forget him for that
    if (target) after.current = { id: target.id, x: ds.x, z: ds.z };
    else if (after.current && (order === 'patrol' || order === 'scout')) {
      const { id, x, z } = after.current, eyes = (order === 'scout' ? SCOUT_EYES : ENGAGE_RADIUS) + guardEyesPlus + KEEPS_IN_SIGHT;
      target = enemies.find((e) => e.id === id && stillStands(e) && Math.hypot(e.mob.x - x, e.mob.z - z) < eyes) ?? null;
    }
    if (!target) after.current = null;
    ds.busy = !!target;
    // (with nobody to fight, his wounds heal, if there is an infirmary)
    if (!target) ds.hp = Math.min(ds.maxHp, ds.hp + healsBy(st.buildings, dt));

    // a scout calls out every hostile they lay eyes on, once each — Wit
    // (Phase 24A) sharpens how far those eyes reach
    if (order === 'scout') {
      const eyes = SCOUT_EYES + attrsOf(villager.id).wit + guardEyesPlus;
      for (const e of enemies) {
        if (e.mob.state === 'dying' || scoutReported.has(e.id)) continue;
        if (Math.hypot(e.mob.x - ds.x, e.mob.z - ds.z) < eyes) {
          scoutReported.add(e.id);
            scoutMark(e.id);
            notify(`${villager.name} sees ${foeCalled(e)}!`, true, 'eye');
        }
      }
    }

    // G26 · an archer looks UP. A dragon circling the homestead used to be
    // ignored outright because nothing on the ground had an air branch — the
    // beast burned the place down while armed defenders stood underneath it.
    // Bows only: a halberd is no answer to something at fifteen metres.
    // (Before all that he does with nobody to fight on the ground: while a dragon is over it, no raiders come.)
    const dragon = loadout === 'bow' && !isBetween(ds)
      && [dragonAir, dragonAirBlack].find((d) => d.hostile && d.hit && Math.hypot(d.x - ds.x, d.y - ds.y, d.z - ds.z) <= AIR_RANGE);
    if (dragon) {
      look(Math.atan2(ds.x - dragon.x, ds.z - dragon.z), 4);
      play(attack);
      if (drawn?.at === 'dragon') {
        if ((drawn.t -= dt) > 0) draw.current = drawn;
        else dragon.hit?.(`${villager.name}'s arrow`);
      } else if (ds.attackCd <= 0) {
        // slower than a ground shot: it is a hard, high, moving target
        ds.attackCd = AIR_CD / dragonShotTimes;
        setCue((c) => c + 1);
        draw.current = { at: 'dragon', t: swing.hit };
      }
      stand();
      return;
    }

    // whoever talks to him is looked at, as long as there is nobody to fight
    const talk = inTalkWith(villager.id);
    if (talk && !target) {
      isAbout('talk');
      look(yawTo(ds, playerState), 6);
      play(talk.clip ?? REST);
      stand();
      return;
    }

    if (!target && rally) {
      isAbout('rally');
      // nothing in reach of the rally: his own place by the point, at any hour — a rally is an order given now, as
      // follow is, not a standing duty that keeps the shift
      const spot = rallySpot(rally, h, navBlocked);
      if (Math.hypot(spot.x - ds.x, spot.z - ds.z) > 0.3) {
        walksTo(spot.x, spot.z, WALK);
        play(walk);
      } else play(REST);
      stand();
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
      // answered either way. Each defender claims a bed of their own, out of
      // the same ones the day's sleepers do (villagerSlice.ts's claimBed);
      // with none to be had they rest at their post.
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
        isAbout('rest');
        if (rest.current?.buildings !== st.buildings || rest.current.villagers !== st.villagers) {
          const bed = st.claimBed(villager.id), { buildings, villagers } = useGameStore.getState();
          rest.current = { buildings, villagers, bed };
        }
        const { bed } = rest.current;
        if (passes(bed ? null : post, WALK)) return;
        // (without a bed he rests at his post on the ground, or if something was built there, beside that)
        const beside = !bed && !up && navBlocked(ds.postX, ds.postZ) ? getNavGrid(null).nearestWalkable(ds.postX, ds.postZ) : null;
        const { x: rx, z: rz } = bed ?? beside ?? { x: ds.postX, z: ds.postZ };
        const dR = Math.hypot(rx - ds.x, rz - ds.z);
        /** nothing but the bed itself between him and it: he does not look for a way any more */
        const isAtIt = () => isBy(null, ds, { x: rx, z: rz });
        if (ds.climb) {
          stepsOver();
          look(up!.at.yaw);
        } else if (held.current.here < GIVES_UP && (isLetThrough.current
          // through a wall right to the middle of it: from there one comes out on whichever side of it there is room
          ? dR > runs * dt
          // and else no farther than to where he is up against it
          : dR > 0.7 && !(dR <= AS_GOOD_AS_THERE && held.current.met >= STANDS_STILL && isAtIt()))) {
          walksTo(rx, rz, WALK, dR <= AS_GOOD_AS_THERE && isAtIt() ? straightTo : heads);
          play(walk);
        }
        stand(dR > AS_GOOD_AS_THERE);
        return;
      }
      if (order === 'follow') {
        isAbout('follow');
        // form up behind the player, spread by each defender's own hash
        if (passes(null, runs)) return;
        const fx = playerState.x + Math.cos(h) * 2.6;
        const fz = playerState.z + Math.sin(h) * 2.6;
        const dF = Math.hypot(fx - ds.x, fz - ds.z);
        if (dF > 1.2) {
          walksTo(fx, fz, 3.4 * guardPaceTimes); // hustle to keep pace
          play(run);
        }
        stand(dF > AS_GOOD_AS_THERE + 1);
        return;
      }
      isAbout('watch');
      if (up && order !== 'scout') {
        // tower watch: hold the battlement and look out over it — being out
        // of ground reach IS the point of stationing up top, so no ground
        // circuit
        if (passes(post, WALK)) return;
        stepsOver();
        look(up.at.yaw);
        stand();
        return;
      }
      if (passes(null, WALK)) return;
      // active circuit (Phase 22): steady rounds — wide sweeps free-roaming,
      // tight loops when stationed; Scout doubles the sweep at a jog
      // (the merchant's camp has walls now that stop a walker: its guard's
      // rounds stay inside the yard — CAMP_GUARD_RADIUS, data/trade.ts)
      const radius = order === 'scout' ? 30 : atMerchantCamp ? CAMP_GUARD_RADIUS : station ? 6 : 15;
      const pace = order === 'scout' ? 2.1 * guardPaceTimes : 1.3;
      patrolA.current += (pace / radius) * dt;
      walksTo(ds.postX + Math.cos(patrolA.current) * radius, ds.postZ + Math.sin(patrolA.current) * radius, pace + 0.3);
      play(order === 'scout' ? run : walk);
      stand();
      return;
    }

    isAbout('fight');
    // a raider who is up on the wall with him comes before those at its foot
    const alive = enemies.filter(stillStands);
    const isLevel = (e: EnemyData) => Math.abs(feetOf(e.mob).y - ds.y) < LEVEL;
    if (loadout !== 'bow' && isUpThere(ds)) {
      target = alive.find((e) => isLevel(e) && Math.hypot(e.mob.x - ds.x, e.mob.z - ds.z) < ALONG_THE_WALL) ?? target;
    }

    // An arrow lands only on a clear sightline: a bow guard whose raider stands in range behind a wall turns to the
    // nearest raider in range he can see, and with none closes in on his own until he can — he used to stand there
    // for good (game/combat/sightline.ts)
    let going = false;
    const sees = (e: EnemyData) => inSight(guardAt(ds), feetOf(e.mob));
    let blocked = false;
    if (loadout === 'bow') {
      ({ target, blocked } = aimFor(
        target, alive, (e) => Math.hypot(e.mob.x - ds.x, e.mob.z - ds.z), range,
        sees,
      ));
    }
    const dxT = target.mob.x - ds.x;
    const dzT = target.mob.z - ds.z;
    const dT = Math.hypot(dxT, dzT) || 1;
    const inRange = dT <= range && !blocked && (loadout === 'bow' || isLevel(target));
    // A crossbowman who is up on a wall, whichever it is, stays there as long as he has somebody to shoot. On patrol he fights
    // from his post: up there he waits for whom he cannot shoot, and on the ground he goes up rather than after him, if he is
    // in sight from there. Everybody else goes down to a raider on the ground, and up to one who has come over the castle's
    // wall; so does a crossbowman who cannot see that one from where he is.
    const isOnHisWay = !!post && !!ds.climb && leadsHere(post, ds);
    const fromPost = Math.hypot(target.mob.x - ds.postX, target.mob.z - ds.postZ) < ENGAGE_RADIUS + guardEyesPlus + (isOnHisWay ? KEEPS_IN_SIGHT : 0);
    const belongs = rally ? null
      : loadout !== 'bow' ? wayToRaider(st, target.mob)
      : isUpThere(ds) && inRange ? ds.climb!.way
      : post && order === 'patrol' && fromPost && (isOnHisWay || !inRange) ? post
      : blocked || ds.climb ? wayToRaider(st, target.mob) : null;
    if (passes(belongs, runs)) return;

    if (!inRange && ds.climb && loadout === 'bow') {
      look(Math.atan2(-dxT, -dzT));
    } else if (!inRange && ds.climb) {
      // along the wall to him, and not off it
      ds.x += (dxT / dT) * runs * dt;
      ds.z += (dzT / dT) * runs * dt;
      stopAtEdge(null, ds, from, ds.y, GUARD.r);
      look(Math.atan2(-dxT, -dzT));
      play(run);
    } else if (!inRange && dT <= range && !blocked) {
      // right under him, or over him, where there is no way up or down
      look(Math.atan2(-dxT, -dzT));
    } else if (!inRange) {
      // G27 · a defender with a stabled horse assigned rides it, which is
      // what makes catching one worth the trouble: mounted patrols cover the
      // ground far faster and reach a raid before it reaches the walls
      walksTo(target.mob.x, target.mob.z, (order === 'attack' ? RUN : 2.3) * guardPaceTimes * (mounted ? 1.9 : 1));
      play(run);
      going = order === 'attack';
    } else {
      look(Math.atan2(-dxT, -dzT), 4);
      play(attack);
      // Courage (Phase 24A) weights the swing; Riposte trait adds steel;
      // a bare-fisted defender (no Armory weapon spent on them yet) hits
      // noticeably softer than one armed with sword/halberd — real reason
      // to spend that stock rather than leaving the roster unarmed.
      // Wave 11 · the expression itself moved to `defenderStrike`
      // (game/defenders.ts), term for term, so the AI reasoner's own
      // `engage_threat` action swings for exactly this and cannot drift
      // from it — see that function's comment.
      const strike = (e: EnemyData) => {
        // (and the very weapon that he was given does what it does in the player's hand: crafting/allies.ts)
        const cause = { by: 'defender', villager } as const, leap = biteOf(e, defenderStrike(villager, guardTimes * courageOf(villager, st), guardMeleePlus) * (weapon?.times ?? 1), weapon?.weapon ?? null, cause);
        ds.hp = Math.min(ds.maxHp, ds.hp + (weapon?.weapon.heal ?? 0));
        if (e.hp <= 0 && e.mob.state !== 'dying') resolveEnemyKill(e, cause);
        if (leap) leapOn(leap);
      };
      if (loadout === 'bow') {
        // G-10 · drawn as the cooldown runs out, an arrow
        // is loosed on the clip's release, at the raider it was drawn at,
        // the sightline asked again then; the cooldown runs from the draw.
        if (drawn?.at === target.id) {
          if ((drawn.t -= dt) > 0) draw.current = drawn;
          else if (sees(target)) strike(target);
        } else if (ds.attackCd <= 0) {
          ds.attackCd = cooldown;
          setCue((c) => c + 1);
          draw.current = { at: target.id, t: swing.hit };
        }
      } else if (ds.attackCd <= 0) {
        // melee is 1.8m contact range, never behind a wall in practice, so
        // it pays no sightline check
        ds.attackCd = cooldown;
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
    // (Whoever is up on a wall stays on it, and is not in the way of those at its foot.)
    const SEP_R = loadout === 'bow' ? 4.0 : 2.0;
    for (const other of ds.climb ? [] : allDefenders) {
      if (other.id === villager.id) continue;
      const os = defenderState[other.id];
      if (!os || os.state === 'downed' || os.climb) continue;
      const sx = ds.x - os.x;
      const sz = ds.z - os.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < SEP_R) {
        ds.x += (sx / sd) * (SEP_R - sd) * 0.5;
        ds.z += (sz / sd) * (SEP_R - sd) * 0.5;
      }
    }

    // (G-08 · holding a rally, neither the chase step nor the push apart takes him past its edge)
    if (rally) ({ x: ds.x, z: ds.z } = holdWithin(rally, ds.x, ds.z));
    stand(going);
  });

  // K54 · G27 gave a mounted defender the speed and the assignment but never
  // the horse — they simply moved faster with nothing under them. The mount
  // is rendered here, and the rider lifted onto its back.
  const mountId = mountOf(villager.id);
  const mountUrl = mountId ? horses[mountId]?.url : null;
  const mountAsset = mountUrl ? modelName(mountUrl) : null;

  const rides = !!mountAsset && stands === 'ground';
  // on his rounds at night, or behind the player, he has a torch in his left hand if there is no shield in it; to fight he throws it
  // away, and up on a tower a crossbowman has both hands on his weapon
  const torch = (about === 'watch' || about === 'follow') && stands !== 'climbs' && !(stands === 'post' && loadout === 'bow');
  const stance: Stance | null = rides ? SEATED : stands === 'climbs' ? HANDS_UP : stands === 'post' && loadout === 'bow' ? AT_THE_READY : null;

  return (
    <>
      <group ref={group}>
        <group position-y={rides ? SADDLE_Y : 0}>
          <RiggedFigure
            config={config} clip={clip} onReady={setRig} stance={stance}
            // G-10 · his attack clip once a swing (it holds its last frame, the stance at rest, till the next)
            loop={clip !== attack} timeScale={clip === attack ? swing.timeScale : 1} cue={cue} from={clip === attack ? swing.from : 0}
          />
          {/* the weapon the Armory armed them with (none while `loadout` is undefined), and what they wear */}
          <LoadoutGear rig={rig} who={villager.id} loadout={loadout} tier={villager.loadoutTier} gear={villager.gear} torch={torch} />
        </group>
      </group>
      {mountAsset && (
        <group ref={horse}>
          <Suspense fallback={null}>
            {/* the horse's own walk cycle runs off the rider's pace */}
            <RiggedProp assetId={mountAsset} gaitSpeed={rides ? ridePace : 0} />
          </Suspense>
        </group>
      )}
    </>
  );
}

export default function Defenders() {
  const villagers = useGameStore((s) => s.villagers).filter(guardsHome);
  return (
    <>
      {villagers.map((v) => <DefenderFigure key={v.id} villager={v} allDefenders={villagers} />)}
    </>
  );
}
