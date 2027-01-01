// CLN-26 · what acting on a target does: performAction, moved here whole from PlayerController.tsx (it was a function
// inside the component; it takes the five refs of the component's it used — the player's position, velocity, facing,
// footing and the talk cooldown — from `ctx`). One branch per kind of target (types.ts's InteractKind).
import * as THREE from 'three';
import { comeBy } from '../realm/challengeGates';
import { useGameStore } from '@/game/store/gameStore';
import { BUILDABLE_BY_ID, sizeFor } from '@/game/data/buildables';
import {
  EYE_HEIGHT,
} from '@/game/data/world';
import { audio } from '@/lib/audio';
import { traderGreets } from '../villageVoices';
import { worldEnv } from '@/game/env';
import { helpFor } from '@/game/ravenTower';
import { fishingState, startFishing } from '@/game/fishing';
import { ridingState, mountHorse, dismountHorse, canStable } from '@/game/riding';
import { broughtTo, ledOut } from '@/game/stalls';
import { detonate, fireEngine } from '@/game/siege';
import { playerState } from '@/game/playerState';
import { solidsHere } from '@/game/solids';
import { quintainHit } from '@/game/quintain';
import { cartState } from '@/game/carts';
import { dungeonState } from '@/game/dungeon';
import { buildingsIn } from '@/game/byWorld';
import { isBuilt } from '@/game/types';
import { KEEP_PART_BY_ID } from '@/game/data/keep';
import { KEEP_SITE_ID, siteById } from '@/game/sites/sites';
import { leaveEngine, manEngine } from '@/game/crew';
import type { HungId } from '@/game/brickwork/hallWalls';
import type { Stone } from '@/game/crafting/jewels';
import { FINDS, type FindId } from '@/game/data/finds';
import type { Target } from './types';
import { climbTargetFor } from './climb';
import { takeUp } from './wayfarers';
import { talkTo } from '../villageTalk';
import { postLadders } from '../guardPost';
import { campaignGateWorked, campaignPieceSet } from '@/game/campaign';
import { workGate } from '@/game/castleGates';
import { setAlight } from '@/game/hideoutAssault';
import { castleAct } from '@/game/castleSiege';
import { battleAct } from '@/game/lastBattle';
import { siegeAct } from '@/game/strongholdSiege';
import { bind } from '@/game/prisoners/bind';
import { talkToPrisoner } from '@/game/prisoners/fate';
import { isCaptainOut } from '@/game/combat/captain';
import { endTilt, tiltOffer } from '../tilt/lists';
import { gameClock } from '../clock';
import { doDeed } from '../wilds/deeds';

/** J49 · the most hammer swings any one piece can ask for. At the construct
 *  hold's duration (findTarget.ts) that is a bit over half a minute for the Grand Keep, and
 *  five or six seconds for a barrel. */
const CONSTRUCT_MAX_SWINGS = 26;

/** What performAction reads and moves of PlayerController's: the player's position, velocity, facing and footing, and
 *  the cooldown between two conversations. */
export interface ActionCtx {
  grounded: { current: boolean };
  pos: { current: THREE.Vector3 };
  talkCooldown: { current: number };
  vel: { current: THREE.Vector3 };
  yaw: { current: number };
}

export function performAction(ctx: ActionCtx, t: Target, st: ReturnType<typeof useGameStore.getState>) {
  const { grounded, pos, talkCooldown, vel, yaw } = ctx;
  if (t.kind === 'npc') {
    // CourtTalk decides which single bark to play (the one-time voiced
    // lore line vs. this greetSound) so the two never overlap — see its
    // own effect for the branch.
    st.openDialogue(t.id);
  } else if (t.kind === 'wayfarer') {
    takeUp(t.id);
  } else if (t.kind === 'villager') {
    // (Alric and Beda have errands until they come to live at the homestead: one that is under way then is theirs to hear of still)
    if (st.sideQuest?.npcId === t.id) st.openDialogue(t.id); else talkTo(t.id);
  } else if (t.kind === 'bind') {
    bind();
  } else if (t.kind === 'lock_up') {
    st.lockUp(t.id);
  } else if (t.kind === 'let_go') {
    st.loseLed('let go', isCaptainOut);
  } else if (t.kind === 'prisoner') {
    talkToPrisoner(Number(t.id));
  } else if (t.kind === 'deed') {
    doDeed(t.id, st);
  } else if (t.kind === 'chess') {
    st.setPanel('chess');
  } else if (t.kind === 'merchant') {
    traderGreets();
    st.setPanel('shop');
  } else if (t.kind === 'station') {
    st.openStationMenu(t.station as 'workbench' | 'forge' | 'campfire');
  } else if (t.kind === 'bed') {
    st.sleep();
  } else if (t.kind === 'horse') {
    // (nobody can ride out under the arch of a stall)
    const before = ledOut(buildingsIn(st.buildings, st.destination), solidsHere(st), pos.current);
    if (before) playerState.pendingTeleport = before;
    mountHorse(t.id);
    audio.play('whinny', 0.7);
    // Wave 7 fix · this used to `st.setCameraMode('third')`, a leftover from
    // when riding really was a chase cam. Riding has forced FIRST person
    // since L62 (see placeCamera, components/fps/cameraRig.ts, and
    // MountedHorse.tsx's own comment), so all the flip still did was
    // (a) blank the FPS viewmodel — a mounted player saw no weapon in hand
    // at all, which hid every mounted pose there is — and (b) silently
    // leave them in third person after they dismounted, whatever they had
    // chosen before. The stored preference is the player's, so mounting
    // no longer touches it; the viewmodel renders while mounted regardless
    // of it (Viewmodel.tsx), matching what the camera actually does.
    st.notify('You mount the horse. Hold {sprint} to gallop!', false, 'horse');
  } else if (t.kind === 'call_falcon') {
    st.tameFalcon();
  } else if (t.kind === 'talk_companion') {
    st.greetCompanion();
  } else if (t.kind === 'dungeon_relic') {
    // Wave 13 · direct mutation on the shared dungeonState leaf module,
    // same convention the crypt's director (game/directors/dungeonDirector.ts) already uses for room.cleared/spawned —
    // there is no store-side copy of dungeon room state to keep in sync.
    const layout = dungeonState.layout;
    const room = layout?.rooms.find((r) => String(r.index) === t.id);
    if (room && !room.relicTaken) {
      room.relicTaken = true;
      room.cleared = true;
      const bonus = 10 + layout!.rooms.length * 3;
      st.addItems({ gold: bonus }, 'grant');
      st.notify(`You open the Sealed Reliquary and find ${bonus} gold!`, true, 'coin');
      // Bugfix (2026-08-14, found while live-reverifying the reachability
      // fix in findTarget.ts): dungeon_relic is the FIRST duration>0 hold action ever
      // reachable inside findTarget()'s `if (st.destination)` block —
      // every other target there (NPC/horse/Cedric/guild hall/the
      // 'Return home' fallback itself) is duration:0 and fires instantly,
      // so there was never a frame gap between "this hold finished" and
      // "what's the next target" while the SAME key-press was still down.
      // Taking the relic removes it from consideration, so the very next
      // frame's findTarget() falls through to that same block's
      // 'travel_return' fallback — and since it is duration:0 and
      // talkCooldown is otherwise already elapsed, it fires the instant a
      // real player's E-release lags the completion by even one frame,
      // silently ejecting them from the dungeon (and any unclear rooms,
      // including the full-clear reward) the moment they pick up a relic.
      // Reusing the same talkCooldown gate every duration:0 action already
      // respects buys the player a real beat to let go of E first.
      talkCooldown.current = 0.6;
      audio.play('treasure', 0.8);
    }
  } else if (t.kind === 'dungeon_captive') {
    // Wave 48 (B9) · same shared-leaf-module mutation as dungeon_relic
    // just above, and the same anti-double-trigger grace (talkCooldown) —
    // freeing doesn't clear the room by itself (DungeonRoom.objective's own
    // doc), only walking the captive back to layout.entryPos does
    // (the crypt's 1Hz director, game/directors/dungeonDirector.ts), so
    // this branch never touches `cleared`.
    const layout = dungeonState.layout;
    const room = layout?.rooms.find((r) => String(r.index) === t.id);
    if (room && !room.captiveFreed) {
      room.captiveFreed = true;
      st.notify('The prisoner is free: lead them back to the entrance!', true, 'key');
      talkCooldown.current = 0.6;
      audio.play('treasure', 0.6);
    }
  } else if (t.kind === 'dismount') {
    // G27 · dismounting AT a built stable stables the horse: it stops
    // wandering the meadow and becomes homestead property, assignable to a
    // defender who then patrols mounted. Catching one is the ride itself —
    // you have to find it, get on it, and walk it home. Only a horse of the
    // homestead's own herd (riding.ts's canStable): a destination can be
    // claimed and a Stable placed there (none is finished there by ordinary
    // play today), and Richard's steed is not the player's to keep.
    const ridden = ridingState.horseId;
    const stable = buildingsIn(st.buildings, st.destination).find((b) => b.type === 'stable' && isBuilt(b)
      && Math.hypot(b.x - pos.current.x, b.z - pos.current.z) < 6);
    dismountHorse(pos.current.x, pos.current.z, yaw.current);
    if (ridden && stable && canStable(ridden)) {
      st.stableHorse(ridden);
      st.notify('The horse is stabled. Give it to a defender in the roster ({roster}).', true, 'horse');
    }
    // one that has a stall goes back to it, now and whenever it is brought home
    if (ridden && stable) broughtTo(ridden, stable);
    audio.play('graze', 0.5);
  } else if (t.kind === 'quintain') {
    quintainHit(t.id, ridingState.active);
  } else if (t.kind === 'examine_skeleton') {
    // Wave 34 (G6.2) · flavor text only — the lab's `hasSkeleton`/
    // `hasStandSpot` traits describe a display piece, not a mechanic, so
    // this is deliberately a repeatable notify rather than a one-time
    // state flag (loreSeen is documented as NPC voiced-lore ids; a
    // building id doesn't belong in that array).
    st.notify('These are the bones of a knight. They hang here to warn raiders.');
  } else if (t.kind === 'launch') {
    // Wave 34 (G6.2) · the springboard (oc6096b5, traits.interaction.
    // canLaunch). The lab itself flags `launchPartUncertain` — which part
    // actually launches is unclear — so this is framed as a player
    // jump-boost rather than firing a projectile from a specific part,
    // sidestepping that uncertainty entirely. Reuses the exact same
    // fall/landing physics a normal jump already has (walk's own
    // `vel.current.y = 5` on a grounded jump, game/playerPhysics/locomotion.ts), just a taller arc.
    vel.current.y = 11;
    grounded.current = false;
    st.notify('You spring into the air!');
  } else if (t.kind === 'joust') {
    const offer = tiltOffer(st);
    if (t.id === 'leave') endTilt('left');
    else if (offer?.accept) offer.accept();
    else if (offer) st.notify(offer.words);
  } else if (t.kind === 'push_cart') {
    // G-12b · a ram, or another piece that pushes (Challenge III's cannon), said as what it is
    const b = st.buildings.find((x) => x.id === t.id);
    const push = b && BUILDABLE_BY_ID[b.type]?.pushable;
    if (cartState.pushingId === t.id) {
      cartState.pushingId = null;
      st.settleCart(t.id);
      st.notify(push && !push.rams ? `You set ${push.name} down.` : 'You set the ram down.');
    } else {
      cartState.pushingId = t.id;
      cartState.hitchedId = null;
      st.notify(push && !push.rams ? `You push ${push.name}.` : 'You push the battering ram. Walk it into a gate!');
    }
  } else if (t.kind === 'hitch_cart') {
    if (cartState.hitchedId === t.id) {
      cartState.hitchedId = null;
      st.settleCart(t.id);
      st.notify('You unhitch the cart.');
    } else {
      cartState.hitchedId = t.id;
      cartState.pushingId = null;
      st.notify('The cart is hitched: it will follow you.');
    }
  } else if (t.kind === 'plot') {
    const growth = st.plots[t.id];
    if (growth === undefined) st.plantPlot(t.id);
    else if (growth === 0) st.harvestPlot(t.id);
  } else if (t.kind === 'man_engine') {
    const { x, y, z } = pos.current;
    manEngine(t.id, { x, y, z, grounded: grounded.current });
    st.notify("You take the crew's place. Look at what you want to hit, then press {attack} to shoot.");
  } else if (t.kind === 'leave_engine') {
    leaveEngine();
    st.notify('You step down.');
  } else if (t.kind === 'cannon') {
    const b = st.buildings.find((x) => x.id === t.id);
    if (b) fireEngine(b, true);
  } else if (t.kind === 'detonate') {
    const b = st.buildings.find((x) => x.id === t.id);
    if (b) detonate(b);
  } else if (t.kind === 'interior_enter') {
    st.enterInterior(t.id);
  } else if (t.kind === 'interior_exit') {
    st.exitInterior();
  } else if (t.kind === 'vigil') {
    st.keepVigil();
  } else if (t.kind === 'raven_help') {
    const help = helpFor(st, worldEnv.dayCount);
    if (help) st.sendForHelp(help.world);
  } else if (t.kind === 'lore') {
    st.openLore(t.id === 'ravens' ? 'ravens' : 'late');
  } else if (t.kind === 'chest') {
    st.openTreasureChest();
  } else if (t.kind === 'collect_taxes') {
    st.collectTaxes();
  } else if (t.kind === 'hung') {
    st.openAbilities(t.id as HungId);
  } else if (t.kind === 'campaign_gate') {
    // G-12a · a challenge ground's own drawbridge or portcullis, which its challenge waits on (game/campaign.ts)
    campaignGateWorked(st, t.id, workGate);
  } else if (t.kind === 'campaign_piece') {
    // G-14a · the next piece of Richard's jail, laid as the home bench's are
    campaignPieceSet(st, () => audio.play('brick_link', 0.5));
  } else if (t.kind === 'campaign_paint') {
    // G-14b · Richard's workbench at Challenge Ground VI: the jail's colours
    st.setPanel('paintJail');
  } else if (t.kind === 'gate') {
    // G-02 · a site's gatehouse, or a placed gate or door
    if (t.site) st.toggleSiteGate(t.site, t.id);
    else st.toggleGate(t.id);
  } else if (t.kind === 'climb') {
    // Wave 8 · up onto the wall. The position is SET, not lerped: every
    // duration-gated interaction in this game pays out at 100% of the hold
    // (interior_enter, the chest, the keep sockets), and the hold ring is
    // already the "you are climbing" feedback. What matters is where you
    // land — climbTargetFor only ever answers with a spot that is floor to
    // you too (playerPhysics/floor.ts), so gravity holds you there afterwards
    // with no pinned movement mode of its own to maintain or exit.
    const b = st.buildings.find((x) => x.id === t.id), ladder = postLadders(st).find(({ id }) => id === t.id);
    const climb = ladder ? { ...ladder.top, what: ladder.what } : b ? climbTargetFor(st, b) : null;
    if (climb) {
      pos.current.set(climb.x, climb.y + EYE_HEIGHT, climb.z);
      vel.current.y = 0;
      grounded.current = true;
      audio.play('step', 0.6);
      st.notify(`You climb onto the ${climb.what}.`);
    }
  } else if (t.kind === 'climb_down') {
    const b = st.buildings.find((x) => x.id === t.id), ladder = postLadders(st).find(({ id }) => id === t.id);
    if (ladder) {
      pos.current.set(ladder.foot.x, ladder.foot.y + EYE_HEIGHT, ladder.foot.z);
      vel.current.y = 0;
      grounded.current = true;
      audio.play('step', 0.6);
    } else if (b) {
      // step off on the ladder's OWN side of whatever it leans against,
      // rather than dropping through the wall you were standing on
      const climb = climbTargetFor(st, b);
      let fx = 0;
      let fz = 1;
      if (climb) {
        const dx = b.x - climb.x;
        const dz = b.z - climb.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.1) { fx = dx / d; fz = dz / d; }
      }
      const [lsx, lsz] = sizeFor(b.type, b.rot);
      const out = Math.max(lsx, lsz) / 2 + 0.9;
      const dx = b.x + fx * out;
      const dz = b.z + fz * out;
      pos.current.set(dx, (b.y ?? 0) + EYE_HEIGHT, dz);
      vel.current.y = 0;
      grounded.current = true;
      audio.play('step', 0.6);
    }
  } else if (t.kind === 'travel_board') {
    st.setPanel('travel');
  } else if (t.kind === 'challenge_gate') {
    st.travelTo(t.id);
    if (useGameStore.getState().destination === t.id) comeBy(t.id);
  } else if (t.kind === 'travel_return') {
    st.returnHome();
  } else if (t.kind === 'construct') {
    // J49 · one hammer swing's worth of progress. It used to top out at 8
    // swings, so a keep went up in about seven seconds — the ceiling was
    // there because the only feedback was a grey box inflating, and nobody
    // wants to watch that for long. Now the real piece rises out of the
    // ground course by course (J48), so the work can take the time the work
    // should take: a barrel is still a handful of swings, a keep is a job.
    const b = st.buildings.find((x) => x.id === t.id);
    const def = b ? BUILDABLE_BY_ID[b.type] : null;
    const swings = def ? Math.min(CONSTRUCT_MAX_SWINGS, Math.max(4, Math.round(def.buildXp / 2.5))) : 5;
    st.constructBuilding(t.id, 1 / swings);
  } else if (t.kind === 'torch') {
    setAlight(t.id); // G-16a
  } else if (t.kind === 'siege') {
    (t.id.startsWith('castle:') ? castleAct : t.id.startsWith('battle:') ? battleAct : siegeAct)(t.id); // G-16b
  } else if (t.kind === 'workshop') {
    st.setPanel('workshop');
  } else if (t.kind === 'set_part') {
    st.placeSetPart();
  } else if (t.kind === 'buy_ground') {
    st.buyLand();
  } else if (t.kind === 'draw_water') {
    // no vessel to craft and nothing to spend: the walk to the water IS the
    // cost this wave (see ROADMAP — a real bucket item/animation is later)
    st.addItems({ water_bucket: 1 }, 'grant');
    // no water sample in the extracted bank (see lib/audioCatalog.ts's SOUNDS) — the
    // soft 'graze' is what plantPlot already borrows for the same reason
    audio.play('graze', 0.5);
    st.notify('You fill a pail from the brook.');
  } else if (t.kind === 'plant_plot') {
    st.cultivatePlot(t.id);
  } else if (t.kind === 'water_plot') {
    st.waterPlot(t.id);
  } else if (t.kind === 'repair') {
    // G-05 · a site's piece, or a building
    if (t.site) st.repairSitePart(t.site, t.id);
    else st.repairBuilding(t.id);
  } else if (t.kind === 'keep_socket') {
    st.openKeepSocket(t.id, t.site);
  } else if (t.kind === 'keep_work') {
    // the same work a building site asks for, scaled by the piece
    const siteId = t.site ?? KEEP_SITE_ID;
    const partId = siteById(st, siteId)?.parts[t.id];
    const part = partId ? KEEP_PART_BY_ID[partId] : null;
    const swings = part ? Math.min(CONSTRUCT_MAX_SWINGS, Math.max(4, Math.round(part.buildXp / 2.5))) : 8;
    st.workSitePart(siteId, t.id, 1 / swings);
  } else if (t.kind === 'guild_hall') {
    st.setPanel('guild');
  } else if (t.kind === 'challenge_cedric') {
    // Wave 56 (F4): every alliance state gets the parley moment first —
    // the fight is one of the panel's own choices (Parley's Leo-sworn
    // and unsworn branches both keep "Challenge Him to Battle" alongside
    // the peaceful option), never a silent instant duel. His sworn
    // bannermen still get the war council instead (Parley branches on
    // alliance) — rebellion errands, never a fight.
    st.setPanel('parley');
    audio.playVoice('greeting_cedric', 0.85);
  } else if (t.kind === 'fishing') {
    if (fishingState.nodeId !== t.id) {
      startFishing(t.id, worldEnv.rain > 0.4);
    } else if (fishingState.phase === 'biting') {
      st.harvestNode(t.id); // grants the fish + Fishing XP + its own catch sound
      fishingState.phase = 'waiting';
      fishingState.nextEventAt = gameClock.now() + 2000 + Math.random() * 3000;
    }
  } else if (t.kind === 'dig') {
    st.digJewel(t.id as Stone);
    talkCooldown.current = 0.6;
  } else if (t.kind === 'find') {
    st.bumpErrand('find', t.id, 1);
    audio.play(FINDS[t.id as FindId].sound, 0.7);
    talkCooldown.current = 0.6; // (or the key, still down, would send whoever holds it home: see 'dungeon_relic')
  } else {
    st.harvestNode(t.id);
    if (t.kind === 'tree') audio.play('sword_swish', 0.5);
  }
}
