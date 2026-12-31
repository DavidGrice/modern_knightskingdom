// Wave 47 (B5) — rival raids against a founded settlement. Mirrors
// challengeModes.ts's Defend-the-Plot shape exactly: run-local, unsaved
// state, no store import here (SettlementRaidRunner.tsx, the component that
// ticks this every frame, imports useGameStore/useEnemyStore itself —
// mirrors ChallengeRunner.tsx's own split from challengeModes.ts).
//
// What becomes of a settlement that the player is not in is game/garrisonDays.ts's: raiders who beat its guards, or find none, lie around
// it, and take it after two days. This file has the fight in which the player drives those off (settlementSiege).
//
// Before there were guards for it, a settlement CHANGING HANDS — permanent ownership transfer to a
// rival raid — is deliberately NOT built. Two real reasons: (1) the
// instance-separation architecture only ticks home (`world===null`) enemies
// while the player is away (combat.ts's EnemyData.world doctrine), so a
// raid against a settlement can only ever be a LIVE fight the player is
// standing in — it cannot besiege a settlement left unattended, which
// undercuts the "at risk even when you're not looking" framing full
// ownership-loss would need to feel earned; (2) permanently deleting
// hand-founded content (named residents, real quest-chain prerequisites
// elsewhere) is a one-way commitment far bigger than "add rival raids"
// implies, and deserves its own dedicated design pass. What IS real and
// felt: a raid that can genuinely fail — costing a delayed yield collection
// (SETTLEMENT_RAID_YIELD_PENALTY_MS below), never a destroyed settlement.
//
// Also deliberately narrowed: no named-boss cameos (Cedric/Gilbert/Weezil)
// at a settlement raid — that flavor stays exclusive to his own home arc;
// a settlement raid reads as anonymous "rival pressure" from whichever
// house the player has NOT been leaning toward.
//
// CLN-20 · the raid's per-frame RULES — the trigger and the fight — live here
// too now (tickSettlementRaid, at the foot of the file), moved out of
// SettlementRaidRunner.tsx's frame loop. Still no store import, and none of
// the enemy store: the game store imports this module, so the frame's store
// snapshot is an argument and the enemy store comes in as `deps`.
//
// G-15a · OD-20: the outlaw bands raid a settlement too, whatever the player's standing — a neutral player's as well,
// whom neither house has reason to test. Where a house would come too, the raid is whichever's pressure is the higher
// (settlementRaidSource), and it stays theirs to its end.
import type { EnemyKind } from './data/enemies';
import { HOUSE_NAME, contestedPressure, leaningHouse } from './data/allegiance';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { worldEnv } from './env';
import { hideoutPressure, knownBand, pressureShare, raidersCalled, raidingBand, type RaidSource } from './hideouts';
import type { Hideout } from './types';
import { exposeDebug } from '@/lib/debugHooks';
import { capital, inSentence } from '@/lib/words';
import { tickWaveDefense, type WaveDeps } from './waveDefense';
import { majorEventOn, registerMajorEvent } from './majorEvents';
import { onSessionReset } from './store/sessionHooks';
import { battle } from './battleGoal';
import { pressedFor } from './war';
import { gameClock } from './clock';
import { playerState } from './playerState';

const SETTLEMENT_RAID_BASE_COOLDOWN_MS = 15 * 60_000; // real minutes, no pressure
const SETTLEMENT_RAID_MIN_COOLDOWN_MS = 6 * 60_000;   // floor at max contested pressure
const SETTLEMENT_RAID_TIME_MS = 100_000;
export const SETTLEMENT_RAID_START_HP = 120;
/** F-19 · one raider at the plot all the 100 s does not take it, two do. It was 6, set when none ever came: once they
 *  did, three mounted raiders at it took it in under 7 s, and it fell in four of five raids an invulnerable player
 *  fought there */
export const SETTLEMENT_RAID_DRAIN_PER_SEC = 1;
export const SETTLEMENT_RAID_PROXIMITY_RADIUS = 9;
export const SETTLEMENT_RAID_SPAWN_INTERVAL_S = 5;
/** Wave 47 (B5) · the real, reversible loss consequence — a failed defense
 *  pushes the settlement's own `lastCollectedAt` forward this much, delaying
 *  (never voiding) the next yield collection. Same order of magnitude as
 *  TAX_COOLDOWN_MS (gameStore.ts), not a separate invented scale. */
export const SETTLEMENT_RAID_YIELD_PENALTY_MS = 5 * 60_000;

/** The raiders lie around it, or have taken it (garrisonDays.ts): the fight begins as soon as the player comes so near to its flag
 *  (metres), by day or by night, and is over when so many of them are down, however long that takes. */
const COMES_NEAR = 45;
const TO_BEAT = { siege: { least: 5, more: 3 }, lost: { least: 8, more: 4 } } as const;
/** ...and after one that the player has lost, or left, they have to come again no sooner than this (ms of play) */
const TRY_AGAIN = 20_000;
/** the fight that is on, if it is one of those: which, how many have to be beaten, and who of them is */
export const settlementSiege: { on: 'siege' | 'lost' | null; toBeat: number; down: Set<number>; notBefore: number } = { on: null, toBeat: 0, down: new Set(), notBefore: 0 };

interface SettlementRaidState {
  active: boolean;
  destId: string | null;
  deadline: number; // gameClock.now() timestamp
  plotHp: number;
  /** G-15a · whose raid it is, from its start to its end; null (the test hook's `start`): the house the player's
   *  standing sets against him, read each frame */
  source: RaidSource | null;
  /** F-19 · whether the player has fought its raiders there: one of them felled, or struck till he broke and ran — by
   *  his own hand or by what fights for him (Tam, an engine). A band's raid merely outlasted costs the band nothing. */
  fought: boolean;
}
export const settlementRaidState: SettlementRaidState = {
  active: false, destId: null, deadline: 0, plotHp: SETTLEMENT_RAID_START_HP, source: null, fought: false,
};
onSessionReset(() => { settlementRaidState.active = false; settlementSiege.on = null; settlementSiege.notBefore = 0; battle.now = null; });
// G-04 · a major event (majorEvents.ts): none starts on top of it, and it starts on top of none
registerMajorEvent('settlementRaid', () => settlementRaidState.active);

/** G-15a · how hard a settlement is pressed, 0 to 1: by the house the player's standing has set against him
 *  (contestedPressure) or by the outlaws (hideoutPressure, as a share of its top), whichever is the higher */
function raidPressure(allegiance: number, outlaws: number): number {
  return Math.max(contestedPressure(allegiance), pressureShare(outlaws));
}

/** Interpolates base -> min cooldown by raidPressure — the more
 *  contested your standing, or the stronger the outlaws, the more often a claim gets tested. */
export function settlementRaidCooldownMs(allegiance: number, outlaws = 1): number {
  const p = raidPressure(allegiance, outlaws);
  return SETTLEMENT_RAID_BASE_COOLDOWN_MS - (SETTLEMENT_RAID_BASE_COOLDOWN_MS - SETTLEMENT_RAID_MIN_COOLDOWN_MS) * p;
}

/** Which enemy kinds (game/combat.ts's EnemyKind — kept as plain strings
 *  here rather than importing that type, the same "leaf module stays clear
 *  of combat.ts" convention arena.ts/challengeModes.ts already established)
 *  make up a house's raid, or null when neither would send one. Genuinely
 *  neutral standing (the -10..10 Unsworn band) means NEITHER house has
 *  reason to test your claims — the outlaws (G-15a) need none. */
export function settlementRaiderKinds(allegiance: number): string[] | null {
  const source = settlementRaidSource(allegiance, [], 0);
  return source && raiderKindsOf(source);
}

/** the kinds of raider each source sends to a settlement: the outlaws' are bandits, never the crown's knights */
function raiderKindsOf({ house }: RaidSource): string[] {
  // Cedric's own war party retaliates against a crown-leaning claim; the
  // crown's knights move on a traitor's claim the other way. 'mountedRaider'
  // is a plain reusable rigged-prop kind (see combat.ts's own EnemyData.
  // mountAsset — a generic asset id, not scoped to Cedric's camp), not a
  // lore-exclusive unit, so both sides fielding it is not a contradiction.
  return house === 'leo' ? ['royal', 'mountedRaider'] : ['bandit', 'mountedRaider'];
}

/** G-15a · whose raid a settlement's would be on `day`: a band's (either, by their strengths) while the outlaws press
 *  harder than the player's standing sets a house against him, else that house's — the one he has NOT been leaning
 *  toward — or null, when there is neither. */
export function settlementRaidSource(allegiance: number, hideouts: readonly Hideout[], day: number): RaidSource | null {
  if (pressureShare(hideoutPressure(hideouts)) > contestedPressure(allegiance)) return { house: null, band: raidingBand(hideouts, day) };
  const leaning = leaningHouse(allegiance);
  return leaning && { house: leaning === 'leo' ? 'cedric' : 'leo', band: null };
}

/** 3..5 live raiders at once, scaling with raidPressure. */
export function settlementRaidMaxLive(allegiance: number, outlaws = 1): number {
  return Math.round(3 + raidPressure(allegiance, outlaws) * 2);
}

export function startSettlementRaid(destId: string, source: RaidSource | null = null) {
  settlementRaidState.active = true;
  settlementRaidState.destId = destId;
  settlementRaidState.deadline = gameClock.now() + SETTLEMENT_RAID_TIME_MS;
  settlementRaidState.plotHp = SETTLEMENT_RAID_START_HP;
  settlementRaidState.source = source;
  settlementRaidState.fought = false;
  settlementSiege.on = null;
  battle.now = null;
}

/** Left mid-fight, or knocked out in it: its hostiles go at once, and it counts as a loss at whatever HP the plot was left
 *  at, same "can retry on the same ground without destination ever changing" reasoning challengeModes.ts's own Defend
 *  branch documents. */
export function abandonSettlementRaid(st: Pick<Store, 'resolveSettlementRaid'>, deps: Pick<WaveDeps, 'removeByWorld'>): void {
  const r = settlementRaidState;
  if (!r.active || !r.destId) return;
  r.active = false;
  battle.now = null;
  settlementSiege.notBefore = gameClock.now() + TRY_AGAIN;
  deps.removeByWorld(r.destId);
  st.resolveSettlementRaid(r.destId, false, r.plotHp / SETTLEMENT_RAID_START_HP);
}

type Store = ReturnType<typeof import('./store/gameStore').useGameStore.getState>;
/** what a frame of the raid reads of the game store: ONE snapshot, taken by the component at the top of its frame */
export type SettlementRaidTickStore = Pick<
  Store,
  'destination' | 'settlements' | 'allegiance' | 'war' | 'claimedWorlds' | 'hideouts' | 'notify' | 'resolveSettlementRaid' | 'hideoutBeaten'
>;
/** CLN-20 · the two values of a raid that belong to SettlementRaidRunner (one ref, for the component's lifetime) and
 *  NOT to settlementRaidState: the wave countdown (initial SETTLEMENT_RAID_SPAWN_INTERVAL_S) and whether a raid was
 *  active on the last unpaused frame (initial false). A remount while a raid is on therefore reads as a rising edge
 *  and forces the countdown to 1.5 on its first frame. */
export interface SettlementRaidRun { spawnTimer: number; wasActive: boolean }

/** The player comes to a settlement of theirs that raiders lie around, or have taken. */
function meetBesiegers(st: SettlementRaidTickStore, world: string, now: number): void {
  const claim = st.claimedWorlds[world], { siege, lost } = st.settlements[world], by = siege ?? lost;
  if (!claim || !by || now < settlementSiege.notBefore || majorEventOn()) return;
  if (Math.hypot(playerState.x - claim.x, playerState.z - claim.z) > COMES_NEAR) return;
  const source = { house: by.house, band: by.band }, { least, more } = TO_BEAT[siege ? 'siege' : 'lost'];
  startSettlementRaid(world, source);
  settlementRaidState.deadline = Infinity;
  const toBeat = Math.round(least + more * raidPressure(pressedFor(st), hideoutPressure(st.hideouts)));
  battle.now = { title: capital(inSentence(WORLD_DESTINATION_BY_ID[world].name)), words: siege ? 'Drive off the raiders' : 'Take the settlement back', have: 0, need: toBeat };
  Object.assign(settlementSiege, { on: siege ? 'siege' : 'lost', toBeat, down: new Set<number>() });
  const who = capital(raidersCalled(source, st.hideouts));
  st.notify(siege ? `${who} have surrounded your settlement. Beat ${toBeat} of them, and the others run!` : `${who} hold your settlement. Beat ${toBeat} of them, and it is yours again!`, true, 'swords');
}

/** CLN-20 · one unpaused frame of the settlement raid: SettlementRaidRunner's frame loop from the edge test on (the
 *  component keeps the clock read ahead of it; while the game is paused no frame runs, and the deadline waits too).
 *  `now` is the frame's moment by the game's clock (game/clock.ts); the trigger's cooldown, which goes on between
 *  sessions and is saved, is told by `Date.now()`.
 *
 *  The edge is tested, and `active` recorded, before anything else: a raid the trigger starts on this frame is
 *  recorded as active only on the NEXT one, which is when its countdown is set to 1.5. The fight's core is
 *  game/waveDefense.ts; what surrounds it is the raid's own — no destId stops the raid, leaving is a loss at the HP
 *  the plot was left with, a missing claim stops the raid AND clears the ground, the live cap is re-read every frame,
 *  and a loss notifies AFTER the store has resolved it. G-15a: the kinds are its source's, kept from its start (they
 *  were re-read from the player's standing every frame, and an outlaws' raid on the Unsworn would have had none) — but
 *  for one started with no source. */
export function tickSettlementRaid(
  run: SettlementRaidRun,
  st: SettlementRaidTickStore,
  dt: number,
  now: number,
  deps: WaveDeps,
) {
  const r = settlementRaidState;

  if (r.active && !run.wasActive) run.spawnTimer = 1.5; // first wave arrives quickly
  run.wasActive = r.active;

  // ---------------------------------------------------------------------
  // Trigger — only while standing at a founded settlement, at real dusk+,
  // with a real contested standing or outlaws of any strength, past the settlement's own cooldown.
  if (!r.active) {
    const destId = st.destination;
    const settlement = destId ? st.settlements[destId] : undefined;
    if (!destId || !settlement) return;
    if (settlement.siege || settlement.lost) return meetBesiegers(st, destId, now);
    if (worldEnv.night <= 0.62) return;
    const source = settlementRaidSource(pressedFor(st), st.hideouts, worldEnv.dayCount);
    if (!source) return; // genuinely Unsworn, and no outlaws about — no raid is possible
    const cooldownMs = settlementRaidCooldownMs(pressedFor(st), hideoutPressure(st.hideouts));
    if (Date.now() - (settlement.lastRaidAt ?? settlement.since) < cooldownMs) return;
    if (majorEventOn()) return; // G-04 · a raid at home (still resolving while the player is here) or its warning
    startSettlementRaid(destId, source);
    // whichever house you have NOT been leaning toward is the one testing
    // this claim — Cedric's men retaliate against a crown-leaning player,
    // the crown's knights move on a traitor's — or the outlaws, by name once their hideout is found
    const band = knownBand(source, st.hideouts);
    const who = source.house ? `${HOUSE_NAME[source.house]}'s riders` : band ? capital(band) : 'Outlaws';
    st.notify(`${who} attack your settlement at ${inSentence(WORLD_DESTINATION_BY_ID[destId].name)}!`, true, 'swords');
    return;
  }

  // ---------------------------------------------------------------------
  // Active raid
  const destId = r.destId;
  if (!destId) { r.active = false; return; }
  if (st.destination !== destId) return abandonSettlementRaid(st, deps);
  const claim = st.claimedWorlds[destId];
  if (!claim) { r.active = false; deps.removeByWorld(destId); return; }

  r.fought ||= deps.enemies().some((e) => e.world === destId && (e.mob.state === 'dying' || !!e.mob.fleeing));

  const { on, toBeat, down } = settlementSiege, theirs = deps.enemies().filter((e) => e.world === destId);
  if (on) for (const e of theirs) if (e.id !== undefined && (e.mob.state === 'dying' || e.mob.fleeing)) down.add(e.id);
  if (on && battle.now) battle.now.have = Math.min(toBeat, down.size);
  // (as many come as are still to be beaten, and no more)
  const coming = on ? toBeat - down.size - theirs.filter((e) => e.id === undefined || !down.has(e.id)).length : Infinity;

  const kinds = r.source ? raiderKindsOf(r.source) : settlementRaiderKinds(pressedFor(st));
  const held = tickWaveDefense(run, r, destId, claim, dt, now, {
    kinds: coming > 0 ? kinds as EnemyKind[] | null : null,
    maxLive: settlementRaidMaxLive(pressedFor(st), hideoutPressure(st.hideouts)),
    intervalS: SETTLEMENT_RAID_SPAWN_INTERVAL_S,
    // (what they have taken they do not lay waste)
    drainPerSec: on === 'lost' ? 0 : SETTLEMENT_RAID_DRAIN_PER_SEC,
    proximityRadius: SETTLEMENT_RAID_PROXIMITY_RADIUS,
  }, deps);
  const outcome = on && down.size >= toBeat ? 'won' : held;
  if (outcome === 'lost') {
    r.plotHp = 0;
    r.active = false;
    battle.now = null;
    deps.removeByWorld(destId);
    st.resolveSettlementRaid(destId, false, 0);
    if (on) {
      settlementSiege.notBefore = now + TRY_AGAIN;
      return st.notify(`The raiders around ${inSentence(WORLD_DESTINATION_BY_ID[destId].name)} are still there. Gather your strength, and try again.`, false, 'warn');
    }
    st.notify(`The raiders have won at ${inSentence(WORLD_DESTINATION_BY_ID[destId].name)}. Your settlement there will pay you later than usual.`, false, 'warn');
  } else if (outcome === 'won') {
    r.active = false;
    battle.now = null;
    deps.removeByWorld(destId);
    st.resolveSettlementRaid(destId, true, r.plotHp / SETTLEMENT_RAID_START_HP);
    // G-15a · the band that came is the weaker for it — F-19: if it was fought (leaving is a loss: he was there to the end)
    if (r.source?.band && r.fought) st.hideoutBeaten(r.source.band);
  }
}

// mirrors challengeModes.ts's __kkchallenges — live verification doesn't
// have to wait for real dusk + real allegiance extremity + a real cooldown
exposeDebug('__kksettlementraid', {
  state: settlementRaidState,
  cooldownMs: settlementRaidCooldownMs,
  raiderKinds: settlementRaiderKinds,
  source: settlementRaidSource,
  maxLive: settlementRaidMaxLive,
  start: startSettlementRaid,
});
