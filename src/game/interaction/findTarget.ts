// CLN-26 · what the player would act on if they pressed E now: findTarget, moved here whole from PlayerController.tsx
// (it was a function inside the component; it takes the two component values it used — the camera and the player's
// position — from `ctx`). The early answers of a context (inside, riding, at a destination, at an engine, at a
// cart) first; otherwise everything in reach scored by distance and facing, the best one taken.
import * as THREE from 'three';
import { useGameStore, TAX_COOLDOWN_MS } from '@/game/store/gameStore';
import { LAND_TIERS, BUILDABLES, BUILDABLE_BY_ID, heightOf, isJail, labAssetId, maxHpFor, sizeFor, spotOnPiece, standsAt } from '@/game/data/buildables';
import {
  CEDRIC_CAMP, CEDRIC_INTERACT_RANGE, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD,
  BROOK, EYE_HEIGHT, FISH_CAST_RANGE, INTERACT_RANGE, KEEP_CHEST_POS, KEEP_THRONE_POS, PLAYER_RADIUS,
  POND, RESIDENT_TALK_RANGE, SIGNPOST,
} from '@/game/data/world';
import { NPC_BY_ID, courtHere, isNpcPresent, INTERIOR_RESIDENTS } from '@/game/data/npcs';
import { BENCH_LABEL, PAINT_LABEL, campaignBenchTarget, campaignGateTarget, campaignPaints } from '@/game/campaign';
import { trialRunning } from '@/game/trials';
import { ALTAR, INTERIORS, doorLabelOf, pocketFor } from '@/game/data/interiors';
import { cedricFinalStandReady } from '@/game/cedricSiege';
import { worldEnv } from '@/game/env';
import { nameOfPlace } from '@/game/garrisons';
import { HELP_COSTS, helpFor } from '@/game/ravenTower';
import { useEnemyStore } from '@/game/combat';
import { fishingState } from '@/game/fishing';
import { ridingState, horses, horseOnOffer } from '@/game/riding';
import { falconPos, FALCON_CALL_RANGE } from '@/game/falcon';
import { agentManager } from '@/ai/core/AgentManager';
import { COMPANION_ID } from '@/game/data/companion';
import { joustNow } from '@/game/tilt/now';
import { tiltOffer } from '@/game/tilt/lists';
import { isDecided } from '@/game/tilt/rules';
import { cartState } from '@/game/carts';
import { dungeonState } from '@/game/dungeon';
import { npcMobs } from '@/game/npcMobs';
import { buildingsIn } from '@/game/byWorld';
import { isBuilt, isDoorLike, isHome, opensAs, standsOpen, type PlacedBuilding } from '@/game/types';
import { GUILD_BY_WORLD } from '@/game/data/guilds';
import { isChallengeGround } from '@/game/data/worlds';
import { MERCHANT_SPOT, merchantPresent } from '@/game/data/trade';
import { engineOf } from '@/game/data/engines';
import { labCanLaunch, labIsExplosive, labIsLadder } from '@/game/data/labCapabilities';
import { GROUNDS, GROUND_BY_ID, deedName, groundOpen, stoneOf } from '@/game/data/grounds';
import { CULTIVATED_PLOTS, MAX_PLOT_STAGE, plotStakeAt } from '@/game/data/cultivatedPlots';
import { KEEP_PART_BY_ID, maxHpForPart } from '@/game/data/keep';
import { billText, buildingBase, repairCost } from '@/game/repair';
import { KEEP_SITE_ID, siteById, siteGate, siteSocketName, siteSocketWorld, siteSockets } from '@/game/sites/sites';
import { GROW_TIME } from '@/game/store/constants';
import { cropGrowTime } from '@/game/data/derivedStats';
import { NOSE } from '@/lib/horses';
import { ownToWorld, percent } from '@/lib/math';
import { reachesStall, stallOf } from '@/game/stalls';
import { SET_PLANS, setStepCount } from '@/lib/setBuild';
import { capital, inSentence, theName } from '@/lib/words';
import { crewState } from '@/game/crew';
import { TORCH_HOLD, torchParts } from '@/game/hideoutAssault';
import { reloading } from '@/game/siege';
import { assaultState } from '@/game/assault';
import { siegeAt } from '@/game/siegeCamp';
import { castleSiege } from '@/game/castleState';
import { isGathering } from '@/game/war';
import { castleTargets } from '@/game/castleSiege';
import { battleTargets } from '@/game/lastBattle';
import { SIEGE_HOLD, siegeTargets } from '@/game/strongholdSiege';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { CHALLENGE_GATES } from '../realm/challengeGates';
import { inRealm } from '../realm/plan';
import { byASignpost, SIGNPOSTS } from '../realm/signposts';
import type { Target } from './types';
import { climbTargetFor } from './climb';
import { neighbor } from './neighbors';
import { wayfarerFrom, wayfarers } from './wayfarers';
import { chessTarget } from './chess';
import { bannerToTake, roseToDraw } from './finds';
import { homeGroundY } from '@/game/ground';
import { hungBefore } from './hung';
import { looseJewels } from './jewels';
import { captives, cellmate, letGo } from './prisoners';
import { ledOne, takesOneMore } from '@/game/prisoners/rules';
import { postLadders } from '../guardPost';
import { deedsHere } from '../wilds/deeds';

// scratch for the facing score — requested 2026-07-31: consider() runs once per interact candidate (every
// resource node, NPC and horse in range) and used to allocate a fresh Vector3 each call. Never stored past the
// statement that reads it.
const _forwardV = new THREE.Vector3();
const _considerV = new THREE.Vector3();

// Wave 35 verify-fix · man_engine/cannon/push_cart/hitch_cart all used the
// flat default INTERACT_RANGE regardless of the piece's own footprint. That
// silently worked for every engine so far because they all happened to be
// small enough — but oc6098b2 (Wave 35's own biggest single piece) is
// genuinely UNREACHABLE from every angle: its walls alone keep the player
// back past 3.4m on its SHORTER axis, let alone its longer one, so nobody
// could ever man it (live-confirmed: distAtPress pinned at 4.125m, prompt
// always null).
// oc6032b3's hitch prompt had the same shape one notch down — reachable
// from the side, but not head-on the way a player naturally approaches a
// vehicle (live-confirmed: side 2.77m worked, front/back 3.55m didn't).
//
// Rather than hand-tune a range per new piece, this grows the interact
// range to whatever the piece's OWN declared footprint demands so it is
// reachable from any facing the player might reasonably try — including
// the wider axis, not just the narrowest one a min-based fix would still
// have left half-blind. Math.max means it can only ever widen an already-
// working piece's range, never narrow it, so nothing that worked before
// this can regress.
function reachRangeFor(type: string, rot: number): number {
  const [sx, sz] = sizeFor(type, rot);
  return Math.max(INTERACT_RANGE, Math.max(sx, sz) / 2 + PLAYER_RADIUS + 0.5);
}


/** how far off the bottom of a ladder is asked about: its climb is offered from INTERACT_RANGE, the way down from its top
 *  a little farther */
const LADDER_REACH = INTERACT_RANGE + 1.6;

/** how far from the middle of a piece the door of it is offered that is told by itself (InteriorDef.door) */
const doorReach = ({ x, z }: { x: number; z: number }): number => Math.hypot(x, z) + INTERACT_RANGE;

/** How near each kind of placed piece must stand for anything it offers to be in reach, as large as the catalogue has it: as
 *  far as the farthest of its ways to be offered — its footprint, a door to go in by, a ladder. Asked first, before what the piece is or does: a
 *  homestead has hundreds of pieces, looked through on every frame, and nearly every one is too far off to matter. */
const OFFERED_FROM: ReadonlyMap<string, number> = new Map(BUILDABLES.map((b) => [b.id, Math.max(
  LADDER_REACH, reachRangeFor(b.id, 0), INTERIORS[b.id]?.enterRange ?? 0, doorReach(INTERIORS[b.id]?.door ?? { x: 0, z: 0 }),
)]));

/** What a siege engine offers (data/engines.ts tells which pieces are): one that has a place for its crew is manned
 *  first — the player goes there, turns it with their look, and looses it — and any other is fired as it stands.
 *  G-13 · At home, or at a destination (workTarget below): null for a piece that is no engine. */
function engineTarget(st: ReturnType<typeof useGameStore.getState>, b: PlacedBuilding): Target | null {
  const engine = engineOf(b.type);
  if (!engine) return null;
  const it = theName(BUILDABLE_BY_ID[b.type].name);
  if (engine.crew) return { id: b.id, kind: 'man_engine', duration: 0, actionable: true, label: `Man ${it}` };
  if (reloading(b)) return { id: b.id, kind: 'cannon', duration: 0, actionable: false, label: `${capital(it)} is reloading` };
  const hasStone = (st.inventory.stone ?? 0) >= 1;
  return {
    id: b.id, kind: 'cannon', duration: 0, actionable: hasStone,
    label: hasStone ? `Fire ${it} (1 stone)` : `${capital(it)} needs 1 stone to fire`,
  };
}

/** G-12b · the work a placed piece offers wherever it stands, at home or at a destination: its site raised (by the
 *  hammer), or a piece that pushes or hitches taken up — the target, the height it is aimed at and the reach it is
 *  offered from; null for any other piece, and for the cart already taken up. G-13 · and an engine manned or fired,
 *  which at home the sweep below offers, among the rest. G-14b · and Richard's workbench, where his jail is painted. */
function workTarget(st: ReturnType<typeof useGameStore.getState>, b: PlacedBuilding): { t: Target; y: number; range?: number } | null {
  if (!isBuilt(b)) {
    // Wave 57 (F5): a dragon-fire ruin (b.ruin) reuses this exact same
    // under-construction state — reads as "Rebuild" rather than "Build"
    // so the prompt doesn't imply this piece never existed.
    // Wave 68 · named for the piece it was, not the ruined form it lies in
    const name = BUILDABLE_BY_ID[b.ruin ? buildingBase(b, st.buildingHp[b.id]) : b.type]?.name;
    return {
      y: 1.4,
      t: {
        id: b.id, kind: 'construct', duration: 0.9, actionable: true,
        label: `${b.ruin ? 'Rebuild' : 'Build'} ${theName(name ?? 'building')} (${percent(b.built ?? 0)})`,
      },
    };
  }
  const push = BUILDABLE_BY_ID[b.type]?.pushable;
  if (push) {
    if (cartState.pushingId === b.id) return null;
    return { y: 1.6, range: reachRangeFor(b.type, b.rot), t: { id: b.id, kind: 'push_cart', duration: 0, actionable: true, label: `Push ${push.name}` } };
  }
  if (BUILDABLE_BY_ID[b.type]?.hitches) {
    if (cartState.hitchedId === b.id) return null;
    return { y: 1.6, range: reachRangeFor(b.type, b.rot), t: { id: b.id, kind: 'hitch_cart', duration: 0, actionable: true, label: 'Hitch the cart' } };
  }
  // G-14b · Richard's workbench at Challenge Ground VI: his jail painted, and painted over, there — the bench named and no
  // more while a Trial is under way, whose raiders would be on a player held by the panel
  if (b.type === 'c6_bench') {
    if (!campaignPaints(b.world ?? null, st.campaign)) return null;
    const paints = !trialRunning(b.world!);
    return { y: 0.9, t: { id: b.id, kind: 'campaign_paint', duration: 0, actionable: paints, label: paints ? PAINT_LABEL : BENCH_LABEL } };
  }
  const engine = engineTarget(st, b);
  return engine && { y: 1.0, range: reachRangeFor(b.type, b.rot), t: engine };
}

/** What findTarget reads from its caller (holdToAct, handing on PlayerController's): the camera (where the player faces)
 *  and the player's position. */
export interface TargetCtx {
  camera: THREE.Camera;
  pos: { current: THREE.Vector3 };
}

export function findTarget(ctx: TargetCtx, st: ReturnType<typeof useGameStore.getState>): Target | null {
  const { camera, pos } = ctx;
  camera.getWorldDirection(_forwardV);
  const p = pos.current;
  /** how well the player looks at a spot within `range` of him; null if he does not, or it is out of reach */
  const looksAt = (x: number, z: number, y: number, range = INTERACT_RANGE): number | null => {
    _considerV.set(x - p.x, y - p.y, z - p.z);
    const dist = Math.hypot(_considerV.x, _considerV.z);
    if (dist > range) return null;
    _considerV.normalize();
    const dot = _considerV.dot(_forwardV);
    return dot < 0.45 ? null : dot - dist * 0.05;
  };
  // inside a building: the Grand Keep's own great hall still has its
  // bespoke chest/throne interactions; every other generalised interior
  // (data/interiors.ts) offers whoever is in it, and a way back out
  if (st.interior) {
    const insideKeep = st.buildings.find((b) => b.id === st.interior)?.type === 'keep';
    if (insideKeep) {
      const [toChest, toThrone] = [KEEP_CHEST_POS, KEEP_THRONE_POS].map((at) => Math.hypot(at.x - pos.current.x, at.z - pos.current.z));
      if (toChest < INTERACT_RANGE && toChest <= toThrone) {
        return {
          id: 'keep_chest', kind: 'chest', duration: 0.8, actionable: true,
          label: st.treasureOpened ? 'Open the empty chest' : 'Open the royal treasure chest',
        };
      }
      if (toThrone < INTERACT_RANGE) {
        const ready = Date.now() - st.lastTaxAt >= TAX_COOLDOWN_MS && st.villagers.length > 0;
        return {
          id: 'keep_throne', kind: 'collect_taxes', duration: 1.2, actionable: ready,
          label: ready ? "Collect the kingdom's taxes" : 'No taxes to collect yet',
        };
      }
      const hung = hungBefore(st, p, _forwardV);
      if (hung) return hung;
      return { id: 'keep_exit', kind: 'interior_exit', duration: 0, actionable: true, label: 'Leave the Keep', aside: true };
    }
    const building = st.buildings.find((b) => b.id === st.interior);
    // Wave 45 (B3): a resident quest-giver stands at a fixed local spot
    // inside their own building type's pocket room (INTERIOR_RESIDENTS,
    // data/npcs.ts) — checked here, ahead of the plain exit fallback, the
    // same "specific stand-point, not talk-from-anywhere" gate the Keep's
    // own chest/throne above already use. `st.openDialogue` (performAction's
    // existing `kind === 'npc'` branch) needs no changes — it already
    // resolves any npc id generically, with no position/world check of its
    // own, and these residents are merged into NPC_BY_ID for exactly this.
    //
    // verify-fix (Wave 45): uses RESIDENT_TALK_RANGE (1.5m), NOT the
    // general INTERACT_RANGE (3.4m) — see that constant's own comment
    // (data/world.ts) for why. At the full 3.4m range this check covered
    // every wall of 3 of the 4 rooms from a centrally-placed resident, so
    // the "Leave" fallback right below could never win anywhere inside
    // them — a real, live-verified regression fixed here.
    // the place in a chapel where one keeps watch for a night (game/chapel.ts)
    if (building?.type === 'chapel') {
      const { x, z } = pocketFor(building.type, building.id);
      if (Math.hypot(x + ALTAR.x - p.x, z + ALTAR.z - p.z) < RESIDENT_TALK_RANGE) {
        const night = worldEnv.night > 0.45;
        return { id: 'vigil', kind: 'vigil', duration: 1.2, actionable: night, label: night ? 'Keep watch until dawn' : 'One keeps watch here by night' };
      }
    }
    const resident = building ? INTERIOR_RESIDENTS[building.type] : null;
    const pocket = building && resident ? pocketFor(building.type, building.id) : null;
    const host = pocket && { x: pocket.x + resident!.localX, z: pocket.z + resident!.localZ };
    const isBeside = !!host && Math.hypot(host.x - p.x, host.z - p.z) < (resident!.reach ?? RESIDENT_TALK_RANGE);
    // whoever has come in out of the rain, or sits behind the bars, unless the player stands beside the resident and looks at them rather
    // (and nobody behind the bars answers for the resident at whom the player looks from afar)
    const toHost = (host && looksAt(host.x, host.z, p.y - 0.4)) ?? -Infinity;
    const rather = (than: number) => (x: number, z: number, y: number) => { const score = looksAt(x, z, y); return score !== null && score > than ? score : null; };
    const guest = neighbor(st, p, rather(isBeside ? toHost : -Infinity)) ?? (building && cellmate(st, building, p.y - 0.4, rather(toHost)));
    if (guest) return guest;
    if (isBeside) return { id: resident!.npc.id, kind: 'npc', duration: 0, actionable: true, label: `Talk to ${resident!.npc.name}` };
    return {
      id: 'interior_exit', kind: 'interior_exit', duration: 0, actionable: true,
      label: `Leave ${building ? doorLabelOf(building, st.villagers) : 'the building'}`, aside: true,
    };
  }
  if (ridingState.thrown !== null) return null; // (first back on one's feet)
  // mounted: E trains at a nearby quintain, asks Richard for a joust or leaves one,
  // otherwise dismounts. Checked BEFORE the destination branch (Phase 20:
  // Richard's jousting field IS a destination now — the Tourney Grounds)
  if (ridingState.active) {
    const joust = joustNow();
    // (nobody leaves one that is decided: it is over in a moment)
    if (joust) return isDecided(joust.tilt) ? null : { id: 'leave', kind: 'joust', duration: 0.8, actionable: true, label: 'Leave the joust', aside: true };
    const richard = NPC_BY_ID.richard;
    if (Math.hypot(richard.x - pos.current.x, richard.z - pos.current.z) < INTERACT_RANGE + 1.2 && tiltOffer(st)) {
      return { id: 'richard', kind: 'joust', duration: 0, actionable: true, label: 'Joust with Richard', once: true };
    }
    for (const b of buildingsIn(st.buildings, st.destination)) {
      if (b.type !== 'quintain' || !isBuilt(b)) continue;
      if (Math.hypot(b.x - pos.current.x, b.z - pos.current.z) < INTERACT_RANGE + 1.2) {
        return { id: b.id, kind: 'quintain', duration: 0.9, actionable: true, label: 'Strike the quintain' };
      }
    }
    // (a word with somebody on the road is had from the saddle too)
    const met = wayfarerFrom(st.destination ?? null, pos.current, _forwardV, INTERACT_RANGE + 1.2);
    if (met) return met;
    return { id: 'dismount', kind: 'dismount', label: 'Dismount', duration: 0, actionable: true, aside: true };
  }
  // crewing an engine: E always steps down (firing is the attack button,
  // see crewEngine, game/playerPhysics/locomotion.ts), so nothing else competes for it
  // — not even Tam below (G-12b: he follows at 2 m, inside the 3.4 m he is
  // greeted from, so with him first E could not let go of a ram, a cart or
  // Challenge III's cannon while he stood by)
  if (crewState.engineId) {
    const eb = st.buildings.find((x) => x.id === crewState.engineId);
    return {
      id: crewState.engineId, kind: 'leave_engine', duration: 0, actionable: true, aside: true,
      label: `Step down from ${theName((eb && BUILDABLE_BY_ID[eb.type]?.name) ?? 'engine')}`,
    };
  }
  // already pushing/hitched: E always lets go, regardless of which way
  // you're currently facing (the cart follows you, so "look at it" isn't
  // a meaningful requirement the way it is for a stationary target) — at a
  // destination too (G-12b: a cart there is pushed about, and set down)
  if (cartState.pushingId) {
    const pushed = st.buildings.find((x) => x.id === cartState.pushingId);
    const push = pushed && BUILDABLE_BY_ID[pushed.type]?.pushable;
    return { id: cartState.pushingId, kind: 'push_cart', duration: 0, actionable: true, label: `Let go of ${push ? push.name : 'the cart'}`, aside: true };
  }
  if (cartState.hitchedId) {
    return { id: cartState.hitchedId, kind: 'hitch_cart', duration: 0, actionable: true, label: 'Unhitch the cart', aside: true };
  }
  let best: { t: Target; score: number } | null = null;
  const within = (at: { x: number; z: number }, range: number) => Math.hypot(at.x - p.x, at.z - p.z) <= range;
  const inReach = (b: PlacedBuilding) => within(b, (OFFERED_FROM.get(b.type) ?? LADDER_REACH) * Math.max(1, b.scale ?? 1));

  const consider = (x: number, z: number, y: number, t: Target, range = INTERACT_RANGE) => {
    const score = looksAt(x, z, y, range);
    // (and of two at one spot, what can be done: a jail that takes nobody more can still be entered)
    if (score !== null && (!best || score > best.score || (score === best.score && t.actionable && !best.t.actionable))) best = { t: { ...t, at: { x, z } }, score };
  };

  // the people of the open road, at home and in the other worlds, and what stands beside it
  for (const { x, y, z, t } of wayfarers(st.destination ?? null)) consider(x, z, y, t);
  // whoever lies beaten, and with somebody bound to lead, the jails
  for (const { x, y, z, t, range } of captives(st)) consider(x, z, y, t, range);

  // G-12b · the ground's own pieces: a site to raise, a piece to push or to hitch — what Richard's challenges ask of
  // the player there, and the Build Race's pieces — and G-13: an engine to man or fire, Challenge IV's. None could
  // be worked before (E here was only ever the way home, so a site placed at a destination stood unbuilt); anything
  // else placed away from home still answers nothing.
  // Aimed at above the piece's own base: a bake's ground is well above 0. Offered last of what is there, below.
  if (st.destination) {
    for (const b of buildingsIn(st.buildings, st.destination)) {
      if (!inReach(b)) continue;
      const w = workTarget(st, b);
      if (w) consider(b.x, b.z, (b.y ?? 0) + w.y, w.t, w.range);
    }
    // G-16a · a band's camp being stormed, in its torch phase: each tent and pile of stores not yet alight
    for (const p of torchParts(st.destination)) {
      consider(p.x, p.z, p.y + 0.9, { id: p.id, kind: 'torch', duration: TORCH_HOLD, actionable: true, label: `Set fire to ${p.name}` });
    }
    // G-16b · a besieged stronghold's siege camp: raised, the train deployed, a crew hired or the camp struck
    for (const s of [...siegeTargets(st), ...castleTargets(st), ...battleTargets(st)]) consider(s.x, s.z, s.y, s.t, s.range);
    for (const { x, y, z, t } of [...looseJewels(st), ...bannerToTake(st)]) consider(x, z, y, t);
    for (const { x, y, z, t, range } of deedsHere(st)) consider(x, z, y, t, range);
  }
  // G-14a · Richard's workbench, while his challenge waits on the next piece of the jail: before Richard himself — and
  // before it a piece of the player's own he faces and can work: the bench answers from 9.5 m about, and a site or an
  // engine he had there could not be worked until the challenge was done. While it waits on none, below, in place of
  // "Return home" alone. G-14b · and the one the jail is painted at, while his challenge waits on that
  const bench = campaignBenchTarget(st.destination, st.campaign, pos.current.x, pos.current.z);
  if (bench?.actionable) {
    const faced = (best as { t: Target } | null)?.t;
    return faced?.actionable ? faced : bench;
  }
  // Wave 25 · Tam, the companion squire, greets both at home and away, so he is looked for before the split. G-14b · a
  // player who looks at him, and has nothing else in reach — offered at the end of each branch below, after the player's own people. He was offered
  // first, however the player faced; and he follows at 2 m, inside the 3.4 m he is greeted from, so whoever he stood by
  // could not chop, build, open a gate, take the crypt's relic, raise Richard's jail or go home until he was clear of
  // him, for a word of greeting (ROADMAP.md, "with Tam beside the player every E is \"Talk to Tam\""). Looked at level
  // with the player's own chest: an Agent's height is not the ground's under it.
  const squire = st.companionRecruited ? agentManager.get(COMPANION_ID) : undefined;
  const atTam = squire ? looksAt(squire.position.x, squire.position.z, p.y - 0.4) : null, captive = letGo(st, looksAt);
  // (and whom the player leads is there as much as he is: whichever of the two he looks at)
  const along: Target | null = atTam !== null && atTam >= (captive?.score ?? -Infinity)
    ? { id: COMPANION_ID, kind: 'talk_companion', duration: 0, actionable: true, label: 'Talk to Tam', at: squire!.position } : captive?.t ?? null;
  // away visiting a template world: residents (Phase 20 — the court, their
  // horses, Cedric's camp all live out here now) take priority when within
  // reach; anywhere else in the instance, E returns home exactly as before
  if (st.destination) {
    // G-12a · courtHere: whoever stands here now, the court moved to a challenge ground included
    for (const n of courtHere(st)) {
      // Wave 53 (E5) verify-fix · isNpcPresent, not just isNpcRevealed:
      // King Leo/Queen Leonora now hide outside court hours (Npc.tsx's own
      // per-frame g.visible toggle) — without this, "Talk to King Leo"
      // could still be offered at his empty post at night. This whole
      // findTarget() call already runs every real frame (see its call site,
      // holdToAct, run from PlayerController's frame), so worldEnv.time is genuinely reactive here, unlike a
      // render-time filter — see npcs.ts's isNpcPresent doc.
      if (!isNpcPresent(n, st.completedQuests, worldEnv.time)) continue;
      const mob = npcMobs[n.id];
      const nx = mob?.x ?? n.x;
      const nz = mob?.z ?? n.z;
      if (Math.hypot(nx - pos.current.x, nz - pos.current.z) < INTERACT_RANGE) {
        return { id: n.id, kind: 'npc', duration: 0, actionable: true, label: `Talk to ${n.name}` };
      }
    }
    // only a horse that lives HERE: every horse's record exists in every
    // scene, and Richard's steed stands on ground The King's Approach has
    // too (riding.ts's horseOnOffer) — the same residency test the NPC loop
    // just above makes with `n.world`
    for (const h of Object.values(horses)) {
      if (!horseOnOffer(h, st.destination)) continue;
      if (Math.hypot(h.x - pos.current.x, h.z - pos.current.z) < INTERACT_RANGE) {
        return { id: h.id, kind: 'horse', duration: 0, actionable: true, label: 'Ride the horse' };
      }
    }
    // Cedric's camp at The Rival Castle: unsworn parleys, crown-sworn
    // fights — and his own bannermen sit the WAR COUNCIL for rebellion
    // errands (Phase 20 4b) instead of raising a hand against him
    if (
      st.destination === CEDRIC_WORLD
      && st.completedQuests.includes(CEDRIC_REVEAL_QUEST) && !st.defeatedCedric
      && !isGathering(st) && !castleSiege.on
      && !useEnemyStore.getState().enemies.some((e) => e.kind === 'cedric')
      && Math.hypot(CEDRIC_CAMP.x - pos.current.x, CEDRIC_CAMP.z - pos.current.z) < CEDRIC_INTERACT_RANGE
    ) {
      return {
        id: 'cedric', kind: 'challenge_cedric', duration: 0, actionable: true, at: CEDRIC_CAMP,
        // Wave 56 (F4): a Leo-sworn knight now gets the same parley moment
        // as an unsworn one (Parley branches the dialogue/options by
        // alliance itself) rather than a distinct pre-panel label.
        label: st.alliance === 'cedric' ? 'Take your seat at the war council'
          : cedricFinalStandReady(st) ? 'Challenge Cedric to his final stand'
          : 'Talk to Cedric the Bull',
      };
    }
    // the guild's hall there, if one has its own there
    const guild = GUILD_BY_WORLD[st.destination];
    if (guild && Math.hypot(guild.hall.x - pos.current.x, guild.hall.z - pos.current.z) < INTERACT_RANGE + 1) {
      return {
        id: guild.id, kind: 'guild_hall', duration: 0, actionable: true, at: guild.hall,
        label: `Enter the ${guild.name}${st.guild === guild.id ? ' (your guild)' : ''}`,
      };
    }
    // Wave 13 fix (2026-08-14) · a 'retrieve' room's Sealed Reliquary
    // (dungeon.ts's DungeonRoom.objective) used to be considered only in
    // the general facing-scored sweep far below findTarget — but THIS
    // block (every branch above) always returns first whenever
    // st.destination is set, which it always is while visiting the
    // dungeon ('dungeon' is set by enterDungeon() and never cleared until
    // the player leaves). That made the relic permanently unreachable.
    // Checked here instead, same distance-only test the NPC/horse checks
    // above already use (no facing requirement needed for those either).
    // G-12a · a challenge ground's gate its challenge waits on, worked from where its script says
    const gate = campaignGateTarget(st.destination, st.campaign, pos.current.x, pos.current.z);
    // (but a piece of the player's own there that they face and can work goes before it, as before the workbench)
    if (gate) {
      const faced = (best as { t: Target } | null)?.t;
      return faced && (faced.actionable || !gate.actionable) ? faced : gate;
    }
    const rose = roseToDraw(st, p.x, p.z);
    if (rose) return rose;
    if (st.destination === 'dungeon' && dungeonState.layout) {
      for (const room of dungeonState.layout.rooms) {
        if (room.objective === 'retrieve' && !room.relicTaken
          && Math.hypot(room.cx - pos.current.x, room.cz - pos.current.z) < INTERACT_RANGE) {
          return {
            id: String(room.index), kind: 'dungeon_relic', duration: 1.0, actionable: true,
            label: 'Open the Sealed Reliquary', at: { x: room.cx, z: room.cz },
          };
        }
      }
      // Wave 48 (B9) · an 'escort' room's captive, same distance-only
      // convention as the relic just above — checked at the room's own
      // (cx, cz) since the captive hasn't moved from there until freed.
      for (const room of dungeonState.layout.rooms) {
        if (room.objective === 'escort' && !room.captiveFreed
          && Math.hypot(room.cx - pos.current.x, room.cz - pos.current.z) < INTERACT_RANGE) {
          return {
            id: String(room.index), kind: 'dungeon_captive', duration: 1.0, actionable: true,
            label: 'Free the prisoner', at: { x: room.cx, z: room.cz },
          };
        }
      }
    }
    // what the sweep above found of the ground's own pieces, then the people of a settlement, and Tam; with none in reach E
    // returns home — but by Richard's workbench, which is named instead
    if (best) return (best as { t: Target }).t;
    const lives = neighbor(st, p, looksAt) ?? along;
    if (lives) return lives;
    // (in the court of the chessboard, as long as the player's own game is on)
    const chess = chessTarget(st.destination, p);
    if (chess) return chess;
    if (bench) return bench;
    // G-16b · mid-siege, home is a held act that gives the siege up: a stray E would have thrown away the siege and its
    // crews' gold
    // (and once their camp is stormed, whether a siege led to that or not, it is the attack that is given up)
    const storms = assaultState.on?.world === st.destination, siege = siegeAt(st.destination);
    if (storms || siege) {
      const what = storms || siege!.stage === 'storming' ? 'attack' : 'siege';
      return { id: 'travel_return', kind: 'travel_return', duration: SIEGE_HOLD, actionable: true, label: `Return home and give up the ${what}`, aside: true };
    }
    // (out of a place of the realm one walks, or takes to the road from its signpost: a stray E would have them back home from miles away)
    if (inRealm(st.destination)) return byASignpost(st.destination, p.x, p.z) ? { id: 'signpost', kind: 'travel_board', duration: 0, actionable: true, label: 'Look at the travel map', aside: true } : null;
    // (at a challenge ground the cannon, the gate or the person that a step of the challenge is about may be a step out of reach: home
    // is a held act there, not a slip of the key)
    return { id: 'travel_return', kind: 'travel_return', duration: isChallengeGround(st.destination) ? SIEGE_HOLD : 0, actionable: true, label: 'Return home', aside: true };
  }
  const homestead = buildingsIn(st.buildings, null);
  // a worn-out tool (durability hit 0) still works, just slower — a nudge
  // toward the workbench rather than a hard block on gathering
  const wornPenalty = (id: 'axe' | 'pickaxe' | 'fishing_rod') => ((st.durability[id] ?? 100) <= 0 ? 1.4 : 1);

  for (const n of st.nodes) {
    // (the pond is fished from anywhere along its edge, however far off its dock is)
    if (n.respawnAt !== null || (n.kind !== 'fishing' && !within(n, INTERACT_RANGE))) continue;
    const land = homeGroundY(n.x, n.z);
    // J46 · a node in a ground beyond your deed can be walked up to and
    // read, but not worked — that is what makes buying the next deed an
    // acquisition rather than a wider fence
    const gr = n.ground ? GROUND_BY_ID[n.ground] : null;
    const beyondDeed = !!gr && !groundOpen(gr, st.landTier);
    if (beyondDeed) {
      consider(n.x, n.z, land + (n.kind === 'tree' ? 1.2 : 0.8), {
        id: n.id, kind: n.kind, duration: 1, actionable: false,
        label: `You need the ${deedName(gr!.tier)} deed to gather in ${inSentence(gr!.name)}`,
      });
      continue;
    }
    if (n.kind === 'tree') {
      consider(n.x, n.z, land + 1.2, {
        id: n.id, kind: 'tree', duration: 1.6 * wornPenalty('axe'), actionable: true, label: 'Chop the tree',
      });
    } else if (n.kind === 'herb') {
      consider(n.x, n.z, land + 0.7, {
        id: n.id, kind: 'herb', duration: 1.0, actionable: true, label: 'Gather herbs',
      });
    } else if (n.kind === 'rock') {
      const hasPick = (st.inventory.pickaxe ?? 0) > 0;
      if (n.variant === 'iron') {
        const mining = st.unlocks.includes('mining');
        consider(n.x, n.z, land + 0.8, {
          id: n.id, kind: 'rock', duration: 2.2 * wornPenalty('pickaxe'), actionable: hasPick && mining,
          label: !mining ? 'You cannot mine iron yet: learn Mining first'
            : hasPick ? 'Mine the iron vein' : 'You need a pickaxe',
        });
      } else {
        consider(n.x, n.z, land + 0.8, {
          id: n.id, kind: 'rock', duration: 1.9 * wornPenalty('pickaxe'), actionable: hasPick,
          label: hasPick ? 'Mine the boulder' : 'You need a pickaxe',
        });
      }
    } else if (n.kind === 'fishing') {
      const hasRod = (st.inventory.fishing_rod ?? 0) > 0;
      const unlocked = st.unlocks.includes('fishing');
      const target: Target = !unlocked || !hasRod
        ? { id: n.id, kind: 'fishing', duration: 1, actionable: false,
            label: !unlocked ? 'You cannot fish yet: learn Fishing first' : 'You need a fishing rod' }
        : fishingState.nodeId !== n.id
          ? { id: n.id, kind: 'fishing', duration: 0.8 * wornPenalty('fishing_rod'), actionable: true, label: 'Cast your line' }
          : fishingState.phase === 'waiting'
            ? { id: n.id, kind: 'fishing', duration: 1, actionable: false, label: 'Wait until a fish bites' }
            : { id: n.id, kind: 'fishing', duration: 0.06, actionable: true, label: 'Pull in the fish!' };
      // the dock's own interact point — Wave 17 #2: tightened to
      // FISH_CAST_RANGE (was the general INTERACT_RANGE), which was
      // reaching 2.81m onto the east road tile's own rendered footprint
      // right next to the fishspot node; see world.ts's FISH_CAST_RANGE.
      consider(n.x, n.z, 0.9, target, FISH_CAST_RANGE);
      // Requested 2026-07-30: fishing shouldn't need the one specific dock
      // plank — cast from anywhere along the pond's edge instead. Reuses
      // the SAME `consider()` distance+facing check unchanged, just feeds
      // it the player's own nearest point on the pond's circle each frame
      // instead of the dock's fixed coordinate, so the same INTERACT_RANGE
      // bubble effectively wraps the whole shoreline rather than sitting
      // on one point. Everything downstream (fishingState, the rod swing,
      // the catch) still keys off the one real `fishspot` node id
      // regardless of where the cast actually started.
      const toPondX = p.x - POND.x;
      const toPondZ = p.z - POND.z;
      const distFromCenter = Math.hypot(toPondX, toPondZ) || 1;
      const edgeX = POND.x + (toPondX / distFromCenter) * POND.radius;
      const edgeZ = POND.z + (toPondZ / distFromCenter) * POND.radius;
      consider(edgeX, edgeZ, 0.9, target, FISH_CAST_RANGE);
    }
  }
  // wild horses can be ridden — the ones that live here (horseOnOffer, as
  // in the destination branch above)
  for (const h of Object.values(horses)) {
    if (!horseOnOffer(h, st.destination)) continue;
    const ride: Target = { id: h.id, kind: 'horse', duration: 0, actionable: true, label: 'Ride the horse' };
    // (in its stall it is not reached through a wall, and is seen from before it: by its head)
    const stall = h.y ? stallOf(h.id, st) : null;
    if (stall && !reachesStall(stall, p)) continue;
    const low = homeGroundY(h.x, h.z) + h.y;
    consider(h.x, h.z, low + 1.1, ride);
    const head = stall && ownToWorld({ ...h, turn: h.yaw }, 0, NOSE * 0.6);
    if (head) consider(head.x, head.z, low + 1.9, ride);
  }
  // Wave 13 · the untamed falcon can be called down and kept. A walk-up
  // range doesn't mean anything for something that never lands and is
  // never at ground level, so this feeds the SAME scored consider() the
  // rest of the interact system runs on the bird's own live position
  // (game/falcon.ts, written every frame by Wildlife.tsx) at a wider
  // range instead of a fixed spot — you have to actually be near it, and
  // looking up at it, on whatever part of its circling path it is
  // currently flying. Hidden at night to match the bird's own visibility
  // rule (Wildlife.tsx). No skill check, no minigame, same as mounting a
  // wild horse: in range and holding E is the whole of it.
  if (!st.falconTamed && worldEnv.night < 0.6) {
    consider(falconPos.x, falconPos.z, falconPos.y, {
      id: 'falcon', kind: 'call_falcon', duration: 0, actionable: true, label: 'Whistle for the falcon',
    }, FALCON_CALL_RANGE);
  }
  // (the dungeon relic's own interact check lives up in the st.destination
  // branch above — this sweep never runs while destination is set, since
  // that branch always returns first; see the Wave 13 fix comment there.)
  // L69 · the deed ladder used to live entirely in a build-menu button, so
  // the only way to learn that a ground could be bought was to find that
  // button. Every ground's boundary stone is now an interaction: walk up to
  // it and it either tells you what the deed costs or takes your gold.
  for (const g of GROUNDS) {
    const { x: sx, z: sz } = stoneOf(g);
    if (groundOpen(g, st.landTier)) {
      consider(sx, sz, 2.4, {
        id: g.id, kind: 'buy_ground', duration: 0, actionable: false,
        label: `${g.name} is yours: you can gather here`,
      });
    } else {
      // the next deed up the ladder is the one that buys this ground
      const need = LAND_TIERS[Math.min(g.tier, LAND_TIERS.length - 1)];
      const canBuyNow = st.landTier + 1 >= g.tier;
      const nextCost = LAND_TIERS[Math.min(st.landTier + 1, LAND_TIERS.length - 1)]?.cost ?? 0;
      const gold = st.inventory.gold ?? 0;
      consider(sx, sz, 2.4, {
        id: g.id, kind: 'buy_ground', duration: 0, actionable: canBuyNow && gold >= nextCost,
        label: canBuyNow
          ? (gold >= nextCost
            ? `Buy the ${LAND_TIERS[st.landTier + 1].name} deed for ${nextCost} gold: it opens ${inSentence(g.name)}`
            : `You need the ${LAND_TIERS[st.landTier + 1].name} deed for ${inSentence(g.name)}: ${nextCost} gold (you have ${gold})`)
          : `You need the ${need.name} deed for ${inSentence(g.name)}: buy ${g.tier - st.landTier} more deeds`,
      });
    }
  }

  // Wave 5 · cultivated plots. Same static-table shape as the boundary
  // stones above (these are hand-authored data, not PlacedBuildings), and
  // the same homestead-facing stake position, so the prompt appears exactly
  // where the stake you can see stands. Home-only for free: the destination
  // branch at the top of findTarget returns long before this line.
  for (const def of CULTIVATED_PLOTS) {
    const stake = plotStakeAt(def);
    const live = st.cultivatedPlots[def.id];
    if (!live) {
      consider(stake.x, stake.z, 1.2, {
        id: def.id, kind: 'plant_plot', duration: 1.2, actionable: true,
        label: `${def.plantHint} in ${inSentence(def.name)}`,
      });
      continue;
    }
    const full = live.stage >= MAX_PLOT_STAGE;
    const pails = st.inventory.water_bucket ?? 0;
    consider(stake.x, stake.z, 1.2, {
      id: def.id, kind: 'water_plot', duration: 1, actionable: !full && pails > 0,
      label: full ? `Everything in ${inSentence(def.name)} is fully grown`
        : pails > 0 ? `Water ${inSentence(def.name)} (${live.stage}/${MAX_PLOT_STAGE})`
        : `You need water for ${inSentence(def.name)}: fill a pail at the brook`,
    });
  }

  // Wave 5 · fill a pail anywhere along the brook, not at one magic plank —
  // the same trick the pond-edge fishing cast above uses, fed the player's
  // own nearest point on the brook's line instead of the pond's circle.
  {
    const bdx = BROOK.endX - BROOK.startX;
    const bdz = BROOK.endZ - BROOK.startZ;
    const len2 = bdx * bdx + bdz * bdz;
    const tt = Math.max(0, Math.min(1, ((p.x - BROOK.startX) * bdx + (p.z - BROOK.startZ) * bdz) / len2));
    consider(BROOK.startX + tt * bdx, BROOK.startZ + tt * bdz, 0.4, {
      id: 'brook', kind: 'draw_water', duration: 0.8, actionable: true,
      label: 'Fill a pail with water',
    });
  }

  // M · the workshop. A workbench with nothing on it opens the set list;
  // one with a set laid out takes the work, a piece per hold.
  for (const b of homestead) {
    if (b.type !== 'workbench' || !isBuilt(b)) continue;
    const w = st.workshop;
    if (w) {
      const total = setStepCount(w.setNum);
      consider(b.x, b.z, (b.y ?? 0) + 2.6, {
        id: b.id, kind: 'set_part', duration: 0.55, actionable: true,
        label: `Set the next piece of ${theName(SET_PLANS[w.setNum]?.name ?? 'set')} (${w.step}/${total})`,
      });
    } else {
      consider(b.x, b.z, (b.y ?? 0) + 2.6, {
        id: b.id, kind: 'workshop', duration: 0, actionable: true,
        label: 'Open the workshop',
      });
    }
  }

  // J51 · the castle foundation. Each socket is its own place to stand:
  // an empty one offers what can be raised there, a staked-out one takes
  // hammer work like any other construction site. Wave 67 (G-36): the home
  // keep is one socket site; G-15b's strongholds are drawn at their
  // destinations too, and are left out of this loop on purpose: they are a
  // band's, never the player's to raise, work, repair or open.
  const keepSite = siteById(st, KEEP_SITE_ID);
  if (keepSite) {
    const base = keepSite.y ?? 0;
    for (const sock of siteSockets(keepSite)) {
      const { x: sx, z: sz } = siteSocketWorld(keepSite, sock.id)!;
      const partId = keepSite.parts[sock.id];
      const done = (keepSite.built[sock.id] ?? 0) >= 1;
      if (!partId) {
        consider(sx, sz, base + 2.6, {
          id: sock.id, site: keepSite.id, kind: 'keep_socket', duration: 0, actionable: true,
          label: `${siteSocketName(keepSite, sock.id)}: choose what to build`,
        });
      } else if (!done) {
        const part = KEEP_PART_BY_ID[partId];
        consider(sx, sz, base + 2.6, {
          id: sock.id, site: keepSite.id, kind: 'keep_work', duration: 0.9, actionable: true,
          label: `${keepSite.ruined?.[sock.id] ? 'Rebuild' : 'Build'} ${theName(part?.name ?? 'piece')} (${percent(keepSite.built[sock.id] ?? 0)})`,
        });
      } else {
        // G-02 · the gatehouse opens and shuts, from either side, at its own height — the way a placed gate does
        const gate = siteGate(keepSite, sock.id);
        if (gate) {
          consider(sx, sz, base + 1.6, {
            id: sock.id, site: keepSite.id, kind: 'gate', duration: 1.2, actionable: true,
            label: `${gate === 'open' ? 'Close' : 'Open'} the Gatehouse`,
          });
        }
        if (keepSite.hp?.[sock.id] !== undefined && KEEP_PART_BY_ID[partId]) {
          // G-05 · a battered piece still standing: made whole for the share of its cost it has lost — beside the
          // gatehouse's Open / Close, never in its place (Wave 68's rule for a building): at its foot
          const part = KEEP_PART_BY_ID[partId];
          const max = maxHpForPart(part);
          const hp = keepSite.hp[sock.id];
          const cost = repairCost(part.cost, max - hp, max);
          consider(sx, sz, gate ? base : base + 2.6, {
            id: sock.id, site: keepSite.id, kind: 'repair', duration: 0.9, actionable: st.canAfford(cost),
            label: `Repair ${theName(part.name)} (${hp}/${max}): ${billText(cost)}`,
          });
        }
      }
    }
  }

  // the ladder at a guard's post: up to him from its foot, and down again from its top
  for (const { id, top, what, ...ladder } of postLadders(st)) {
    if (!within(ladder, LADDER_REACH)) continue;
    if (p.y - EYE_HEIGHT > ladder.y + 1.2) {
      consider(ladder.x, ladder.z, top.y, { id, kind: 'climb_down', duration: 0.8, actionable: true, label: 'Climb down' }, INTERACT_RANGE + 1.4);
    } else consider(ladder.x, ladder.z, ladder.y + 1.2, { id, kind: 'climb', duration: 1.1, actionable: true, label: `Climb to the ${what}` });
  }
  // stations open their crafting menu; beds let you sleep through the night
  for (const b of homestead) {
    if (!inReach(b)) continue;
    const def = BUILDABLE_BY_ID[b.type];
    /** looked at so high above where it stands itself: a piece may stand up on others, or on raised land */
    const stands = b.y ?? 0, offer = (up: number, t: Target, range?: number) => consider(b.x, b.z, stands + up, t, range);
    // build-then-construct (Phase 19): an unbuilt site's only interaction
    // is swinging the hammer at it — nothing else it "is" exists yet
    if (!isBuilt(b)) {
      const w = workTarget(st, b)!;
      offer(w.y, w.t);
      continue;
    }
    // Wave 68 (G-05) · a battered building still standing offers its repair, for the share of its cost it has lost —
    // beside whatever else it does, never in its place: aimed at its footing, so a wall (nothing else to offer) shows
    // it wherever it is looked at, while a damaged gate, engine, station or bed keeps its own prompt at its own height
    // and shows the repair only to a look down at its foot. (It took the building's prompt over outright at first, so a
    // player short of the bill could not open his own gate or fire his own cannon.)
    const hp = st.buildingHp[b.id];
    const baseDef = hp !== undefined ? BUILDABLE_BY_ID[buildingBase(b, hp)] : undefined;
    if (hp !== undefined && baseDef) {
      const max = maxHpFor(baseDef.id);
      const cost = repairCost(baseDef.cost, max - hp, max);
      offer(0, {
        id: b.id, kind: 'repair', duration: 0.9, actionable: st.canAfford(cost),
        label: `Repair ${theName(baseDef.name)} (${hp}/${max}): ${billText(cost)}`,
      }, reachRangeFor(b.type, b.rot));
    }
    if (b.type === 'quintain') {
      offer(1.2, {
        id: b.id, kind: 'quintain', duration: 0.9, actionable: true,
        label: ridingState.active ? 'Strike the quintain' : 'Train at the quintain',
      });
      continue;
    }
    // Wave 34 (G6.2) · the skeleton-display prop's flavor-text examine.
    // Bespoke content (the notify text is hand-written), so this checks
    // the placed piece's own id directly rather than a generic lab-trait
    // predicate — the same shape `quintain` above uses.
    if (b.type === 'oc6095-1') {
      offer(1.2, {
        id: b.id, kind: 'examine_skeleton', duration: 0.6, actionable: true,
        label: 'Look at the skeleton',
      });
      continue;
    }
    // the springboard: any piece the lab charts a real launch mechanism on
    // (traits.interaction.canLaunch) lights up here
    if (labCanLaunch(labAssetId(b.type))) {
      offer(1.4, {
        id: b.id, kind: 'launch', duration: 0, actionable: true, label: 'Launch!',
      });
      continue;
    }
    // G-12b · a piece that pushes (Buildable.pushable) offers it — before the engines below, since Challenge III's cannon
    // is one: E is its push. (It stands only at its own ground, and nothing fires a piece there — the emplacements fire
    // home's alone — so it never fires.)
    if (def?.pushable) {
      const w = workTarget(st, b);
      if (w) offer(w.y, w.t, w.range);
      continue;
    }
    // an engine, manned or fired where it stands (engineTarget)
    const engine = engineTarget(st, b);
    if (engine) {
      offer(1.0, engine, reachRangeFor(b.type, b.rot));
      continue;
    }
    // charges from `traits.explosive` — hold to light the fuse
    if (labIsExplosive(labAssetId(b.type))) {
      offer(1.0, {
        id: b.id, kind: 'detonate', duration: 1.0, actionable: true,
        label: `Light the ${def?.name ?? 'charge'}`,
      });
      continue;
    }
    if (b.type === 'farmplot') {
      const growth = st.plots[b.id];
      const label =
        growth === undefined ? 'Plant wheat'
          : growth > 0 ? `The wheat is growing (${percent(Math.max(0, 1 - growth / cropGrowTime(GROW_TIME, st)))})`
          : 'Harvest wheat';
      offer(0.5, {
        id: b.id, kind: 'plot', duration: growth === 0 ? 1.0 : 0,
        actionable: growth === undefined || growth === 0,
        label,
      });
      continue;
    }
    // a door is a small gate, and so is a window: one kind of target and one record for all (isDoorLike). But a door is opened
    // sooner than a portcullis is wound up, and a window sooner still
    if (isDoorLike(b.type)) {
      const open = standsOpen(b, st.gateOpen);
      const noun = opensAs(b.type)!, duration = { door: 0.5, window: 0.4, gate: 1.2 }[noun];
      offer(Math.min(1.6, heightOf(b.type) * 0.6), {
        id: b.id, kind: 'gate', duration, actionable: true,
        label: `${open ? 'Close' : 'Open'} the ${noun}`,
      });
      continue;
    }
    // Wave 8 · the ladder. Standing at its foot it offers the climb (and
    // says so plainly when it is leaning against nothing); standing above
    // it, it is the way back down.
    if (labIsLadder(labAssetId(b.type))) {
      // climbTargetFor looks for a floor in dozens of places, so ask it only
      // about a ladder that could actually be offered this frame
      if (!within(b, LADDER_REACH)) continue;
      const feet = p.y - EYE_HEIGHT;
      if (feet > stands + 1.2) {
        offer(heightOf(b.type), {
          id: b.id, kind: 'climb_down', duration: 0.8, actionable: true, label: 'Climb down',
        }, INTERACT_RANGE + 1.4);
      } else {
        const info: { tooHigh?: boolean } = {};
        const climb = climbTargetFor(st, b, info);
        const label = climb ? `Climb to the ${climb.what}`
          : info.tooHigh ? 'Too short to reach: set another ladder on top'
          : 'Lean this ladder against a wall to climb';
        offer(1.2, {
          id: b.id, kind: 'climb', duration: 1.1, actionable: !!climb, label,
        });
      }
      continue;
    }
    // already-engaged carts are handled as an early return above (letting
    // go / unhitching shouldn't depend on which way you happen to be
    // facing) — here we only need to offer starting one (a piece that
    // pushes is offered above, with the engines)
    if (def?.hitches) {
      const w = workTarget(st, b);
      if (w) offer(w.y, w.t, w.range);
      continue;
    }
    {
      // any building with a generalised interior (data/interiors.ts) offers
      // a door prompt once finished — the Keep is just the first of these
      const def = INTERIORS[b.type];
      if (def && isBuilt(b)) {
        // (with a prisoner at one's back the jail is for them, unless one has to go in and make room first)
        if (isJail(b.type) && ledOne(st.prisoners) && takesOneMore(b, st.prisoners)) continue;
        const enter: Target = { id: b.id, kind: 'interior_enter', duration: 0, actionable: true, label: `Enter ${doorLabelOf(b, st.villagers)}` };
        offer(2.0, enter, def.enterRange);
        if (def.door) {
          const door = spotOnPiece(standsAt(b), def.door);
          consider(door.x, door.z, door.y, enter);
        }
        continue;
      }
    }
    // the ravens' tower: word from everywhere, and help for whoever is surrounded (game/ravenTower.ts)
    if (b.type === 'raven_tower') {
      const help = helpFor(st, worldEnv.dayCount);
      consider(b.x, b.z, 1.4, help
        ? { id: b.id, kind: 'raven_help', duration: 1.2, actionable: !help.not, once: true, label: help.not ?? `Send a raven for help to ${nameOfPlace(help.world)} (${HELP_COSTS} gold)` }
        : { id: 'ravens', kind: 'lore', duration: 0, actionable: true, once: true, label: 'Ask what the ravens have brought' }, reachRangeFor(b.type, b.rot));
      continue;
    }
    if (b.type === 'scribes_house') {
      consider(b.x, b.z, 1.2, { id: 'chronicle', kind: 'lore', duration: 0, actionable: true, once: true, label: 'Read your chronicle' }, reachRangeFor(b.type, b.rot));
      continue;
    }
    if (b.type === 'bed') {
      const night = worldEnv.night > 0.45;
      offer(0.6, {
        id: b.id, kind: 'bed', duration: 1.2,
        actionable: night,
        label: night ? 'Sleep until dawn' : 'Too early to sleep',
      });
      continue;
    }
    // the stall trades as the merchant does, while one of the homestead's own people keeps it
    if (b.type === 'market_stall') {
      const staffed = st.villagers.some((v) => v.job === 'merchant' && isHome(v));
      offer(1.6, {
        id: b.id, kind: 'merchant', duration: 0, actionable: staffed,
        label: staffed ? 'Trade at the market stall' : 'The market stall needs a merchant: choose one in the roster ({roster})',
      });
      continue;
    }
    if (!def?.station) continue;
    offer(1.0, {
      id: b.id, kind: 'station', station: def.station, duration: 0,
      actionable: true, label: `Use ${theName(def.name)}`,
    });
  }
  for (const n of courtHere(st)) {
    // their day/night schedule (Phase 15) can move them well away from
    // this static spot — talk to wherever they actually are right now,
    // or the prompt lingers at their old post after they've left it
    const mob = npcMobs[n.id];
    consider(mob?.x ?? n.x, mob?.z ?? n.z, 1.3, {
      id: n.id, kind: 'npc', duration: 0, actionable: true, label: `Talk to ${n.name}`,
    });
  }
  if (merchantPresent(worldEnv.time)) {
    consider(MERCHANT_SPOT.x, MERCHANT_SPOT.z, 1.2, {
      id: 'merchant', kind: 'merchant', duration: 0, actionable: true, label: 'Trade with the merchant',
    });
  }
  consider(SIGNPOST.x, SIGNPOST.z, 1.4, {
    id: 'signpost', kind: 'travel_board', duration: 0, actionable: true, label: 'Look at the travel map',
  });
  for (const { ground, x, z } of CHALLENGE_GATES) {
    consider(x, z, 1.6, { id: ground, kind: 'challenge_gate', duration: 0, actionable: true, label: `Go to ${WORLD_DESTINATION_BY_ID[ground].name}` });
  }
  for (const { place, x, z } of SIGNPOSTS) consider(x, z, 1.4, { id: `signpost ${place}`, kind: 'travel_board', duration: 0, actionable: true, label: 'Look at the travel map' });
  // (Cedric's camp interaction moved into the destination branch above —
  // Phase 20 relocated his camp to The Rival Castle, template-05)
  return best ? (best as { t: Target }).t : neighbor(st, p, looksAt) ?? along;
}
