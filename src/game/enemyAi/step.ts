// CLN-13 · one enemy's frame: what it does, where it goes and how it moves, decided each frame from its own state
// (data.mob) and the world's — the frame loop of Enemies.tsx's Enemy, which hands it its own refs, state and setters
// (frame.ts's EnemyFrame). In order: a mounted raider's pace measured for its horse; a fallen one's pieces flung
// apart; one on a wall-walk whose wall has gone, felled; then, outside build mode, the climb (climb.ts), the walk in
// from the road and the flight (movement.ts) each own the frame while they last; otherwise the enemy looks for what it
// has to fight (targeting.ts) and does the first of the chain below that holds — the order is the order it always was
// — then is shouldered apart from its pack, kept to the land and stopped by what is solid (as the walk in and the flight are
// too: frame.ts's holdBack). Last, its figure is stood where it is, on what is under it, and given its clip.
// G-06 · a thief's mark is the store (targeting.ts's storeFor), where he loads up (blows.ts's takeFromStore); struck
// with goods on him, he runs; and a raider at home runs by the road off the map (movement.ts's escape), battering his
// way out when shut in. G-10 · his clips are his arms' (game/combat/fightClips.ts), and a crossbow's shot or a caster's
// spell is drawn before it lands (engage.ts's swingAt): it is let go at the head of a frame he did not swing on at it.
// G-11 · knocked flat (game/combat/knockdown.ts), he does nothing but lie and get up again till he is up.
// F-19 · one sent at a claimed plot makes for its flag and keeps to it (movement.ts's plotToReach).
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { inSight, navOpen } from '@/game/navgrid';
import { bladeReaches, feetOf } from '@/game/hitbox';
import { DEATH_BARK } from '@/game/data/enemies';
import { bark } from '@/game/barks';
import { foeName } from '@/game/combat';
import { enemyArms, runClip, stanceClip } from '@/game/combat/fightClips';
import { smart } from '@/game/combat/bite';
import { knockClip, knockLift, stillDown } from '@/game/combat/knockdown';
import { JOINTS } from '@/lib/rig/joints';
import { feetOn, holdBack, isHeld, play, stand, turnsOnIt, type EnemyFrame } from './frame';
import { haulOf, gotAway } from '@/game/plunder';
import { distToPlayer, guardOnMyWall, keepInReach, markFor, nearestFighter, nearestGuard, stillStands, storeFor, tamInReach, type KeepPiece } from './targeting';
import { closeIn, dropStaleDraw, engage, rangedProfileOf, reachOf, swingAt, swingOf, swungInStance, type Draw } from './engage';
import { batterKeep, blowAtGuard, blowAtTam, blowAtVillager, fireAtPlayer, leaveTheStore, takeFromStore } from './blows';
import { climbPose } from '../raiderLadder';
import { workEngine } from './siegeEngine';
import { sought } from './sought';
import {
  breaksAndRuns, escape, flank, flee, keepToLand, makePathStep, noticesWithin, paceOf, plotToReach, raidsGoal, shoulderApart,
  lieInWait, walkIn, walkedIn, wander, FLEE_GONE,
} from './movement';
import { CLIMB_RANGE, climb, holdBattlement, ladderPull, takeTheLadder, walkwayStands } from './climb';

export type { EnemyFrame } from './frame';

const REST = 'anim_r_restpose';

/** Wave 36 (A3): how fast a mounted raider is ACTUALLY travelling, fed to its horse's own walk cycle — measured from
 *  real displacement rather than read off any one behaviour branch (chase/approach/flee/wander all move `m.x/z` by
 *  their own rules, and all of them should make the horse walk) */
function trackRidePace(f: EnemyFrame, dt: number): void {
  const m = f.data.mob;
  const pc = f.pace.current;
  const moved = Math.hypot(m.x - pc.x, m.z - pc.z) / Math.max(dt, 1 / 240);
  pc.x = m.x; pc.z = m.z;
  const want = moved > 0.4 ? Math.min(moved, 6) : 0;
  if (Math.abs(want - pc.v) > 0.55) { pc.v = want; f.setRidePace(want); }
}

/** LEGO pop-apart: fling the rig's joints outward, then despawn */
function fallApart(f: EnemyFrame, dt: number): void {
  const { data, scatter } = f;
  const m = data.mob;
  m.dieT += dt;
  const rig = f.rigRef.current;
  if (rig) {
    if (!scatter.current) {
      rig.animator.release();
      scatter.current = new Map(JOINTS.map((part) => [part, new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        2.5 + Math.random() * 2.5,
        (Math.random() - 0.5) * 4,
      )]));
      // positional (Phase 23): a mob dying across the homestead is faint,
      // and one dying in another instance entirely is silent — defenders
      // now cull night skeletons while the player is away, which used to
      // rattle bones at full volume on whatever map the player stood on
      audio.playAt(data.kind === 'skeleton' ? 'skeleton' : 'brick_collide', m.x, m.z, 0.8);
      // G-09 · through the barks' gate: a cooldown on the line, and never twice in one raid
      const line = DEATH_BARK[data.kind];
      if (line) bark('raiderFalls', { line, speaker: foeName(data), at: m, raid: data.raid, by: { n: data.id, captain: data.leads ? data.who : undefined } });
    }
    for (const [part, v] of scatter.current) {
      const joint = rig.joints[part];
      v.y -= 9 * dt;
      joint.position.addScaledVector(v, dt);
      joint.rotation.x += dt * 5;
      joint.rotation.z += dt * 4;
    }
  }
  if (m.dieT > 1.1) f.remove(data.id);
}

/** G-06 · how near a store's footprint (or home's middle, with none) a thief comes to take from it */
const STORE_REACH = 1.2;

/** G-06 · A thief struck (below his full health) drops the store and runs with what he has — with a grunt in the
 *  raiders' voice (G-09) — struck with nothing taken yet, he gives up thieving and fights like the rest. */
function struckThief(data: EnemyFrame['data']): void {
  if (!data.thief || data.mob.fleeing || data.mob.cornered || data.hp >= data.maxHp) return;
  if (haulOf(data.carried)) {
    data.mob.fleeing = true;
    bark('raiderStruck', { at: data.mob, raid: data.raid, by: { n: data.id } });
  } else data.thief = false;
}

/** He strikes at a piece that is in his way. */
function batter({ data, path }: EnemyFrame, st: GameState, piece: KeepPiece, dt: number): void {
  path.current.struck = piece;
  swingAt(data.mob, dt, piece, () => batterKeep(data, st, piece));
}

/** so near the door of the house that the player is in the foes stand and wait for them (metres) */
const AT_THE_DOOR = 3;

/** a captain who runs, or somebody out of the player's jail, and is not caught, is gone after so many seconds: from the middle of
 *  home to the map's edge it is 200 m by the road, 66 s of them */
const RUNS_FOR = 90;

/** The flight, which stands its own figure: a raider at home by the road (escape), battering his way out of the
 *  keep's walls or the player's only when his way OUT is a siege way (keepInReach, as the chain batters; never on the
 *  siege way in he held when he broke) or something bars it (`isBarred`), and gone at the world's edge — a thief's haul with him (plunder.ts's gotAway)
 *  — or, with nothing of the player's on him, as soon as he is FLEE_GONE from the player, as every fleeing enemy is
 *  gone elsewhere (flee). A band's captain, or whoever has broken out of jail, has to come all the way to the edge, so that whoever
 *  goes after one can catch up, but is gone after RUNS_FOR in any case: a raid lasts no longer than its captain. Returns whether he is gone. */
function runAway(f: EnemyFrame, st: GameState, isBarred: boolean, dt: number): boolean {
  const { data, path, enemyAtHome } = f;
  const m = data.mob;
  if (data.raid && enemyAtHome) {
    m.ranFor = (m.ranFor ?? 0) + dt;
    const was = m.state;
    const way = escape(data, path.current, dt);
    const piece = way.out && (path.current.siege || isBarred) ? keepInReach(data, st, enemyAtHome, path.current).target : null;
    // shut in, and by nothing that he could batter: the water that the player has dug. There is no getting away for him
    const isCaught = way.out && isBarred && !piece && (path.current.noWay || path.current.batters! <= dt);
    if (isCaught && data.kind !== 'cedric') {
      if (haulOf(data.carried)) st.notify('A raider cannot get away with your goods, and turns to fight!', false, 'swords');
      Object.assign(m, { fleeing: false, cornered: true });
    }
    if (piece) {
      // G-10 · battering on: the stance he was in (escape stands him in a chase each frame), so his figure goes on
      // showing his blows (engage.ts's swungInStance), not a fresh stance at rest
      if (was === 'attack') m.state = 'attack';
      batter(f, st, piece, dt);
    } else if (way.run()) { gotAway(st, data.carried); f.remove(data.id); return true; }
    const isAway = isCaught ? data.kind === 'cedric' : data.leads || data.escaped ? m.ranFor > RUNS_FOR : !haulOf(data.carried) && distToPlayer(m.x, m.z) > FLEE_GONE;
    if (isAway) { f.remove(data.id); return true; }
  } else if (flee(data, path.current, dt)) {
    f.remove(data.id);
    return true;
  }
  if (enemyAtHome) keepToLand(m);
  // (those of one jail set out at the same moment and by the same way)
  holdBack(f, dt, !!data.escaped && shoulderApart(data));
  stand(f.group.current!, m, feetOn(f, dt));
  const arms = enemyArms(data);
  play(f, m.state === 'attack' ? stanceClip('attack', arms, swungInStance(m)) : isHeld(f) ? REST : runClip(arms));
  return false;
}

export function stepEnemy(f: EnemyFrame, dt: number): void {
  const { data, path, speed, enemyAtHome } = f;
  const st = useGameStore.getState();
  const g = f.group.current;
  if (!g) return;
  const m = data.mob;
  dropStaleDraw(m);

  if (data.mountAsset) trackRidePace(f, dt);

  if (m.state === 'dying') {
    fallApart(f, dt);
    return;
  }

  // fire, venom and frost, from a jewel or an element in the weapon that struck him: the first two may be the end of him, and
  // with frost in his limbs all he does takes him longer
  const pace = smart(data, dt);
  if (!pace) return; // (he falls apart from the next frame on)
  dt *= pace;
  if (f.rigRef.current) f.rigRef.current.animator.pace = pace;

  // An UNRELATED siege hit (damageKeepPart) that knocks a raider's own piece of wall back to bare while he is up on
  // it fells him at once — the same "ladder destroyed" handling the climb itself needs (climb.ts's walkwayStands).
  // G-15b · so does a band's crossbowman whose wall is battered down under him
  if (m.elevated && !walkwayStands(st, m.postSocket ?? m.ladderSocketId, m.postSite)) {
    m.elevated = false;
    m.state = 'dying';
    m.dieT = 0;
    return; // next frame's dying branch above scatters the rig from wherever it last rendered
  }

  // G-11 · knocked flat, he lies and gets up again and does nothing else meanwhile: no blow, no draw (let go as he went
  // down), no step of his own and no shouldering apart. What moves him is the hit — a blow's knockback, at once; a
  // blast's throw, through his flight (stillDown) — kept to the land and stopped at the walls as any step of his is.
  if (stillDown(m, dt)) {
    if (enemyAtHome) keepToLand(m);
    holdBack(f, dt);
    stand(g, m, (m.elevated ? (m.postY ?? 0) : feetOn(f, dt)) + knockLift(m.knock!));
    play(f, knockClip(m.knock!, enemyArms(data)));
    return;
  }

  let isWaiting = false;
  if (!st.buildMode) {
    // where he looks for the player, how far off that is, and how far off they are to be struck: not at all while they are indoors
    const player = sought(), d = Math.hypot(player.x - m.x, player.z - m.z), open = player.isIndoors ? Infinity : d;

    // Wave 58 (H4): a raider already climbing the siege ladder ignores
    // everything else until it either reaches the top or the ladder/wall
    // is pulled out from under it — same early-return shape the walk in
    // from the road uses just below, and for the same reason (a transient
    // state that owns its own position/rotation/clip for as long as it lasts).
    if (m.state === 'climbing') {
      climb(f, g, st, dt);
      return;
    }
    // a raider walking in from the road (movement.ts's walkIn) does so until
    // he has walked in (walkedIn: at his own approach point, G-03, or close
    // enough to the homestead), or the player is already near, at
    // which point approaching clears and the normal wander/chase/attack
    // chain below takes over on the next frame. Like the flight just
    // below, it stands its own figure and returns early rather than
    // falling through to the shared tail. G-03 · and once his way in is a
    // siege way that has brought him up against the piece he is to batter
    // (keepInReach), the chain's battering takes over: walking in still,
    // he stood at a shut gate for good and the raid never ended.
    const isBarred = turnsOnIt(f, dt, (piece) => stillStands(st, piece));
    if (m.approaching) {
      if (walkedIn(m, d) || ((path.current.siege || isBarred) && keepInReach(data, st, enemyAtHome, path.current).target)) {
        m.approaching = false; // close enough — the chain below takes over next frame
      } else {
        walkIn(m, path.current, dt, speed, !!data.raid && enemyAtHome);
        // the same pack-separation nudge the shared tail applies to a
        // chase or an attack — here too, since this returns early
        holdBack(f, dt, shoulderApart(data));
        stand(g, m, feetOn(f, dt));
        play(f, isHeld(f) ? REST : runClip(enemyArms(data)));
        return;
      }
    }
    struckThief(data);
    breaksAndRuns(data, path.current, st);
    if (m.fleeing) {
      runAway(f, st, isBarred, dt);
      return;
    }
    if (m.alertT) m.alertT = Math.max(0, m.alertT - dt);

    // what it has to fight (targeting.ts), looked for in this order every frame
    const keep = keepInReach(data, st, enemyAtHome, path.current);
    const guard = nearestGuard(data, enemyAtHome);
    const tam = tamInReach(data);
    const fighter = nearestFighter(data, enemyAtHome);
    const ranged = rangedProfileOf(data);
    // G-10 · a crossbow's shot at a mark (or a caster's spell at the player) is drawn first, to its clip's release
    const drawn = (mark: string, shoots = !!data.ranged): Draw | undefined => (shoots ? { mark, release: swingOf(data).hit } : undefined);
    const store = storeFor(data, st, enemyAtHome);
    const { mark, blocked } = markFor(data, open, guard, tam, fighter, store);
    const besieger = !!data.raid && enemyAtHome;
    const pathStep = makePathStep(path.current, m, dt, besieger, data.world ?? null);
    // a guard, Tam or a villager is closed in on straight, but where something stands in between by a way round that, as the
    // player is
    const toward = (p: { x: number; z: number }, off: number) => (
      blocked || !navOpen(data.world ?? null, m.x, m.z, p.x, p.z, true) ? pathStep(p.x, p.z) : { nx: (p.x - m.x) / off, nz: (p.z - m.z) / off }
    );
    const wallGuard = guardOnMyWall(m, st);
    const ladder = ladderPull(data, enemyAtHome);
    const plot = plotToReach(m);
    // (a raider who sees nobody goes to look for the player, or for the homestead)
    const goal = d < noticesWithin(data) || (m.alertT ?? 0) > 0 ? player : besieger && !data.engine ? raidsGoal(m, player) : null;
    // G-02 · a raider battering a piece of the keep works out his way to his mark again on its timer all the while
    // (pathStep, its direction unused): a breach elsewhere, the gatehouse opened or his mark come out gives him his
    // way, and he leaves off — not once the piece in front of him is down
    // — and so does one whom something has barred from a way he thought he had (turnsOnIt), for a while; and one whose
    // ladder stands behind a shut gate, or a wall
    const foot = ladder.eligible && { x: ladder.footX, z: ladder.footZ };
    let battering = !m.elevated && (isBarred || !!path.current.siege)
      && !!keep.target && keep.d < (foot ? ladder.d : store ? store.d : Math.min(d, guard.d));
    if (battering && !isBarred) {
      const at = foot || (mark === 'store' && store) || (mark === 'def' && guard.target) || (mark === 'companion' && tam.target)
        || (mark === 'villager' && fighter.target) || goal || player;
      pathStep(at.x, at.z);
      battering = !!path.current.siege;
    }

    if (m.elevated && m.postSocket) {
      // G-15b · a band's crossbowman on his post shoots the player within a crossbow's range whose sight he has from
      // the walk — over the parapet, never through a wall (the stronghold's pieces are line of sight's solids) — and
      // otherwise holds his post: he never closes in, nor comes down
      if (ranged && open < ranged.range && inSight(feetOf(m), player, data.world ?? null)) {
        swingAt(m, dt, player, () => fireAtPlayer(data, ranged), drawn('player'));
      } else holdBattlement(m, dt);
    } else if (m.elevated) {
      // a raider up here fights only what's genuinely reachable — the ONE
      // defender posted to this SAME wall-walk (wallGuard above), or
      // the player, if they're up here too (height-gated: horizontal
      // distance alone can't tell "on the wall" from "in the courtyard
      // directly below it", per the base design's own stated payoff).
      const onWalkway = Math.abs(player.y - (m.postY ?? 0)) < 2.2;
      const playerReachable = onWalkway ? open : Infinity;
      const wg = wallGuard.target;
      if (wg && wallGuard.d <= playerReachable) {
        engage(m, dt, {
          inReach: wallGuard.d < reachOf(data),
          face: wg,
          blow: () => blowAtGuard(data, st, wg, wallGuard.id, true),
          way: () => ({ nx: (wg.x - m.x) / wallGuard.d, nz: (wg.z - m.z) / wallGuard.d }),
          pace: speed,
          draw: drawn(`def:${wallGuard.id}`),
        });
      } else if (playerReachable < Infinity) {
        engage(m, dt, {
          inReach: d < (ranged?.range ?? reachOf(data) + 0.1),
          face: ranged ? player : null,
          blow: () => fireAtPlayer(data, ranged),
          way: () => ({ nx: (player.x - m.x) / (d || 1), nz: (player.z - m.z) / (d || 1) }),
          pace: speed,
          draw: drawn('player', !!ranged),
        });
      } else {
        // nobody left to fight up here right now — hold the battlement
        holdBattlement(m, dt);
      }
    } else if (ladder.eligible && ladder.d < CLIMB_RANGE) {
      takeTheLadder(data, ladder.footX, ladder.footZ);
    } else if (battering && keep.target) {
      // (G-02 · only shut out of the keep his mark is in — G-03: or in it, or out from behind the player's own walls —
      // his route a way to a piece to batter)
      batter(f, st, keep.target, dt);
    } else if (foot) {
      // make for the ladder's own foot — G-02: by a way round, as he closes
      // in on any mark: a beeline from the keep's side ran him into the
      // very wall the ladder stands against, which now stops him (it went
      // through it before)
      closeIn(m, dt, () => pathStep(foot.x, foot.z), speed);
    } else if (store && mark === 'store') {
      // G-06 · at the store, he loads up; on his way, by a way round as to any mark (a siege way when shut off from it,
      // which the battering just above takes) — and with no way to it at all, nor a piece to batter through, he leaves
      // it rather than stand at whatever is in his way for good: for the road with what he has already taken (his load
      // still on his back), or, with nothing, to fight (blows.ts's leaveTheStore). "No way" is the route's own word,
      // given when it was worked out (makePathStep's noWay): read fresh against a route worked out before a gate shut in
      // front of him, it turned him from the store before his route could become the siege way to that gate
      if (store.d < STORE_REACH) swingAt(m, dt, store, () => takeFromStore(data, st));
      else {
        closeIn(m, dt, () => pathStep(store.x, store.z), speed);
        // (barred, and all that while with nothing before him to batter, he gets no farther either)
        const route = path.current, isAtALoss = isBarred && !route.struck && route.batters! <= dt;
        if (route.tx === store.x && route.tz === store.z && (route.noWay || isAtALoss)) leaveTheStore(data, st);
      }
    } else if (guard.target && mark === 'def') {
      const gt = guard.target;
      engage(m, dt, {
        inReach: guard.d < reachOf(data) && !blocked,
        face: gt,
        blow: () => blowAtGuard(data, st, gt, guard.id, false),
        way: () => toward(gt, guard.d),
        pace: paceOf(data, speed, guard.d),
        draw: drawn(`def:${guard.id}`),
      });
    } else if (tam.target && mark === 'companion') {
      // Wave 25: the guard's shape, one rung weaker — Tam gets fought back
      // at exactly like a sworn defender does
      const tt = tam.target;
      engage(m, dt, {
        inReach: tam.d < reachOf(data) && !blocked,
        face: tt,
        blow: () => blowAtTam(data, st, tt),
        way: () => toward(tt, tam.d),
        pace: paceOf(data, speed, tam.d),
        draw: drawn('tam'),
      });
    } else if (fighter.target && mark === 'villager') {
      // Wave 21: the same shape again, one rung weaker — a villager who
      // chose to fight gets fought back at
      const vt = fighter.target;
      engage(m, dt, {
        inReach: fighter.d < reachOf(data) && !blocked,
        face: vt,
        blow: () => blowAtVillager(data, st, vt),
        way: () => toward(vt, fighter.d),
        pace: paceOf(data, speed, fighter.d),
        draw: drawn(`vil:${vt.id}`),
      });
    } else if (open < (ranged?.range ?? reachOf(data) + 0.1) && !blocked && (ranged || bladeReaches(m.standY ?? player.y, player.y))) {
      // held at range rather than closing the last few metres (see the
      // chase just below), so — unlike melee, which already arrives
      // facing its target — a ranged attacker needs its own aim-turn here
      // (and a crew's man, who looks to his engine)
      swingAt(m, dt, ranged || data.engine ? player : null, () => fireAtPlayer(data, ranged), drawn('player', !!ranged));
    } else if (!data.engine && goal) {
      // Route AROUND structures and THROUGH real openings (makePathStep)
      // instead of steering straight at the player and letting the
      // collision solver shove us sideways — which is what used to read as
      // walking through a wall — each on its own shoulder (flank).
      isWaiting = player.isIndoors && d < AT_THE_DOOR;
      if (isWaiting) lieInWait(m, dt, player);
      else closeIn(m, dt, () => flank(pathStep(goal.x, goal.z), data, goal), paceOf(data, speed, d));
    } else if (data.engine) {
      // a crew's man chases nobody, and never wanders off
      workEngine(data, data.engine, st, dt, speed, pathStep);
    } else if (plot) {
      // F-19 · sent at a claimed plot (plotRaiders.ts), nobody near to fight: on to its flag
      closeIn(m, dt, () => flank(pathStep(plot.x, plot.z), data, plot), paceOf(data, speed, plot.d));
    } else {
      if (isHeld(f)) m.wanderT = 0; // up against something: another way
      wander(m, dt);
    }
    const isShoved = (isWaiting || m.state === 'chase' || m.state === 'attack') && shoulderApart(data);
    // Keep out of the pond and the world edge — home-only geography, same
    // enemyAtHome guard the keep and guard checks above already use
    // (Wave 18 #5: was `!st.destination`, the player's own location, until
    // home enemies started staying mounted while the player travels away —
    // see `enemyAtHome`'s own note in Enemies.tsx's Enemy for why that
    // stopped being the right question to ask). Found and fixed while building the arena
    // (requested 2026-08-03): both this pond check and the WORLD_HALF
    // clamp were previously unconditional, so an enemy spawned
    // thousands of units away at a real destination's own origin got
    // yanked back inside the home world's tiny ±200 bound every single
    // frame. A genuine pre-existing latent bug for the Sealed Crypt too
    // (DUNGEON_ORIGIN is (4200,4200)) — it just never surfaced there,
    // since a room fight is short and its own walls mask a mob's position
    // snapping around.
    if (enemyAtHome) keepToLand(m);
    holdBack(f, dt, isShoved);
  }

  // Phase 20: away from the flat homestead, enemies stand on the bake's
  // real terrain (Storm's Sister Keep duel ring, Cedric's Rival Castle
  // camp, the dungeon's own floor)
  //
  // Wave 12 · and the home branch is no longer a literal 0. This was the
  // FIRST NPC-side site the elevation prototype touched, and for a reason
  // specific to raiders: they chase whatever is within 26m of them, so a
  // player who pulls a raid and runs north takes the whole pack up the
  // hill with them, while Villagers/court NPCs/defenders stayed anchored
  // ~90m short of any terrain region and outside the (then ±56m) nav grid
  // entirely — their own hardcoded 0 was out of reach rather than merely
  // unlikely. Wave 31 converted those other sites too (Villagers.tsx,
  // Npc.tsx, Defenders.tsx, RaiderRam.tsx, Merchant.tsx, Wildlife.tsx),
  // closing the gap this comment used to describe rather than leaving it
  // — see terrainRegions.ts for the now data-driven region list.
  //
  // Wave 58 (H4) addendum #4: this tail runs unconditionally for every mob
  // that reaches it, INCLUDING a climbing raider once it transitions into
  // ordinary 'attack'/'chase' combat against its now-eligible elevated
  // defender target (the elevated branch above sets m.state='chase'/
  // 'attack' too, exactly like the ground chain does). Without the ternary
  // below, elevation would snap back to ground height the instant real
  // combat starts, since `enemyAtHome`/`destinationGroundY` know nothing
  // about a wall-walk.
  //
  // And a raider who is ON THE LADDER gets here too: in build mode, where
  // the climb — which owns his place and returns early — is skipped with
  // the rest of what he decides (and on the one frame in which he takes
  // his place at the foot of the rungs). His climb's clock stands still
  // while the player builds, so he stays at the height it has reached —
  // not on the ground under him, which is where this line used to put
  // him for as long as build mode lasted.
  stand(g, m,
    m.elevated ? (m.postY ?? 0)
      : m.state === 'climbing' ? climbPose(m.climbT ?? 0).y
      : feetOn(f, dt));

  // (who holds a battlement stands still on it, who waits at a door before that, and who gets no farther where he is)
  const still = m.elevated || isWaiting ? m.state === 'wander' : isHeld(f) && (m.state === 'wander' || m.state === 'chase');
  play(f, still ? REST : stanceClip(m.state, enemyArms(data), swungInStance(m)));
}
