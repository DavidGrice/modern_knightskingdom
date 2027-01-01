// What the player's own people say without being spoken to: a word in passing, at their work, over their supper and on the way to bed;
// in a raid the folk's alarm, the guards' and the raiders' shouts, and a cheer when it is over; Tam's part in all of it; and the
// merchant at his stall. Who speaks with what voice, and that only one speaks at a time, is voices.ts's.
//
// Looked at BEATS times a second (Villagers.tsx). Nothing here waits its turn: what cannot be said now is not said, and every kind of
// thing has its own while before it is said again.
import { audio } from '@/lib/audio';
import { gameClock } from './clock';
import { companionCombatState } from './companion';
import { foesIn, type EnemyData } from './combat/enemyStore';
import { stillStands } from './combat/knockdown';
import { captainSpeaks, isTime, pickLine, raiderSpeaks, say, areSilent, atHand, TAM_SPEAKS, TRADER_SPEAKS, villagerSpeaks } from './voices';
import { COMPANION_ID } from './data/companion';
import { guardsHome, isEvening, isWorkingHours } from './data/villagers';
import { defenderState } from './defenders';
import { inTalk } from './encounters/folk';
import { worldEnv } from './env';
import { inPlay } from './inPlay';
import { majorEventOn } from './majorEvents';
import { agentManager } from '@/ai/core/AgentManager';
import { useGameStore, type GameState } from './store/gameStore';
import { playerState } from './playerState';
import { inWorld, type Villager } from './types';
import { villagerAt, villagerMobs } from './villagerMobs';
import { villagerCombatState } from './villagerCombat';

interface Spot { x: number; z: number }
const BEATS = 4;
/** metres: who passes the player, whose shout is meant for them, and how near a raider is who has seen them */
const PASSES = 4.5, CALLS = 30, SEES = 16;
/** seconds of play: how long it is quiet between two who pass, and before the same one says something again */
const QUIET = 14, AGAIN = 150;
/** ...between two shouts of one kind in a fight */
const ALARM = 120, SIEGE = 50, FOE = 35, SEEN = 60, FIGHTS = 45;
/** how long after the raid is beaten back the cheer comes */
const BREATH = 3;

const away = ({ x, z }: Spot): number => Math.hypot(x - playerState.x, z - playerState.z);
const nearest = <T,>(all: readonly T[], at: (one: T) => Spot | null, within: number): { one: T; at: Spot } | null => {
  let best: { one: T; at: Spot } | null = null, d = within;
  for (const one of all) {
    const spot = at(one);
    if (spot && away(spot) < d) { d = away(spot); best = { one, at: spot }; }
  }
  return best;
};

/** the guard who stands nearest to the player, on his feet */
const guardAtHand = (st: GameState, within = Infinity) => nearest(
  st.villagers.filter((v) => (st.destination === null ? guardsHome(v) : v.job === 'defender' && inWorld(v, st.destination))),
  (v) => (defenderState[v.id]?.state === 'ok' ? defenderState[v.id] : null), within);
atHand.guard = () => {
  const guard = guardAtHand(useGameStore.getState());
  return guard && { who: villagerSpeaks(guard.one), at: guard.at };
};

/** the folk about, who are up and about and nobody's guard */
const folkAbout = (st: GameState, within: number) => nearest(
  st.villagers.filter((v) => v.job !== 'defender' && inWorld(v, st.destination) && !villagerMobs[v.id]?.abed && villagerCombatState[v.id]?.state !== 'downed'), villagerAt, within);

/** The hour's greeting. */
export const helloNow = (): string => (worldEnv.night > 0.5 ? 'hello_night' : worldEnv.time < 0.5 ? 'hello_morning' : worldEnv.time < 0.75 ? 'hello_day' : 'hello_evening');

/** what somebody may say as the player comes by: what they are at, and else a word in passing */
export function inPassing(v: Villager): string[] {
  const mob = villagerMobs[v.id];
  if (mob?.sits) return isEvening(worldEnv.time) ? ['supper', 'passing'] : ['passing'];
  if (worldEnv.night > 0.5) return ['hello_night', 'sleep'];
  const works = isWorkingHours(worldEnv.time) && !mob?.arriving;
  return works ? [`work_${v.job}`, 'passing', helloNow()] : ['passing', helloNow()];
}

const met = new Map<string, number>();
/** who was near the last time: nobody speaks twice because the player stays */
let beside: string | null = null;
function passes(st: GameState, now: number): void {
  const near = folkAbout(st, PASSES), v = near?.one;
  const comes = v && v.id !== beside;
  beside = v?.id ?? null;
  if (!comes || !inPlay(st) || inTalk.with || playerState.riding || now - (met.get(v.id) ?? -Infinity) < AGAIN || !isTime('passes', QUIET, now)) return;
  const who = villagerSpeaks(v);
  if (say(who, pickLine(who, inPassing(v)), { at: near!.at })) met.set(v.id, now);
}

const raider = (e: EnemyData): boolean => !!e.raid && e.kind !== 'skeleton' && stillStands(e);
/** when they cheer that a raid is beaten back (seconds of play) */
let cheers = Infinity, fled = new Set<number>();
export const raidBeaten = (): void => { cheers = gameClock.now() / 1000 + BREATH; };
/** A fight: who cries out at it. Only what belongs to a raid at home, or to the outlaws at their camp. */
function inFight(st: GameState, now: number): void {
  const foes = foesIn(st.destination), isRaid = st.destination === null && majorEventOn() === 'raid';
  const near = foes.filter((e) => stillStands(e) && !e.mob.fleeing && away(e.mob) < CALLS);
  for (const e of foes) {
    if (!e.leads || !e.mob.fleeing || !e.who || e.mob.state === 'dying' || fled.has(e.id)) continue;
    if (fled.size > 50) fled = new Set();
    fled.add(e.id);
    say(captainSpeaks(e.who.name, e.who.look), 'flees', { at: e.mob });
  }
  const folk = isRaid ? folkAbout(st, CALLS) : null;
  if (folk && isTime('alarm', ALARM, now)) say(villagerSpeaks(folk.one), 'alarm', { at: folk.at });
  if (now > cheers) {
    cheers = Infinity;
    const who = st.destination === null && !isRaid && (folkAbout(st, CALLS) ?? guardAtHand(st, CALLS));
    if (who) { say(villagerSpeaks(who.one), 'won', { at: who.at }); return; }
  }
  if (!near.length) return;
  const seen = near.find((e) => (raider(e) || e.kind === 'bandit') && !e.leads && !e.who && e.mob.state === 'chase' && away(e.mob) < SEES);
  if (seen && isTime('sees', SEEN, now)) say(raiderSpeaks(seen.id), 'sees', { at: seen.mob });
  // (they speak of raiders: of the dead who walk by night nobody does)
  const guard = near.some((e) => e.kind !== 'skeleton') && guardAtHand(st, CALLS);
  if (guard && isTime('foe', FOE, now)) say(villagerSpeaks(guard.one), 'guard_foe', { at: guard.at });
  if (folk && isTime('siege', SIEGE, now)) say(villagerSpeaks(folk.one), 'siege', { at: folk.at });
}

/** Tam, at the player's side: what has become of him, and of whoever he fought. */
const tam = { state: 'ok', hurt: false, fought: false, night: false };
function tamSpeaks(st: GameState, now: number): void {
  const he = companionCombatState[COMPANION_ID], body = agentManager.get(COMPANION_ID)?.position;
  if (!st.companionRecruited || !he || !body) return;
  const at = { x: body.x, z: body.z }, tells = (line: string, cuts = false) => say(TAM_SPEAKS, line, { at, cuts });
  const fights = foesIn(st.destination).some((e) => stillStands(e) && !e.mob.fleeing && (e.mob.state === 'chase' || e.mob.state === 'attack') && away(e.mob) < CALLS);
  const was = { ...tam };
  Object.assign(tam, { state: he.state, hurt: he.hp < he.maxHp / 2, fought: fights, night: worldEnv.night > 0.5 });
  if (he.state !== was.state) tells(he.state === 'downed' ? 'down' : 'up', he.state === 'downed');
  else if (he.state === 'downed') return;
  else if (tam.hurt && !was.hurt) tells('hurt');
  else if (fights && !was.fought && isTime('tam foe', FIGHTS, now)) tells('foe');
  else if (fights && isTime('tam fights', FIGHTS, now)) tells('fight');
  else if (!fights && was.fought && isTime('tam won', FIGHTS, now)) tells('won');
  else if (tam.night && !was.night && !fights) tells('night');
}

let since = 0;
/** Once a frame. */
export function stepVoices(_: unknown, dt: number): void {
  since += dt;
  if (since < 1 / BEATS) return;
  since = 0;
  if (areSilent() || audio.speaking) return;
  const st = useGameStore.getState(), now = gameClock.now() / 1000;
  inFight(st, now);
  if (!audio.speaking) tamSpeaks(st, now);
  if (!audio.speaking && !majorEventOn()) passes(st, now);
}

/** A thief at the stores, and a raider at the walls. */
export const bandSays = (e: EnemyData, line: 'loot' | 'wall'): void => {
  if (raider(e) && !e.who && isTime(line, SEEN, gameClock.now() / 1000)) say(raiderSpeaks(e.id), line, { at: e.mob });
};

/** the last of the merchant's day, when he packs up */
const PACKS_UP = 0.68;
let hasMet = false;
export function traderGreets(): void {
  const line = worldEnv.time > PACKS_UP ? 'closing' : hasMet ? pickLine(TRADER_SPEAKS, ['hello', 'hello_2']) : 'hello';
  hasMet = true;
  say(TRADER_SPEAKS, line, { cuts: true, or: () => audio.play('villager', 0.8, false) });
}
/** ...over the trade, now and then, and as one leaves */
export function traderSays(line: 'sold' | 'bought' | 'poor' | 'bye' | 'road'): void {
  if (isTime(`trader ${line}`, 20, gameClock.now() / 1000)) say(TRADER_SPEAKS, line, { cuts: line === 'bye' });
}

/** test hook */
export function resetVillageVoices(): void {
  met.clear();
  beside = null;
  since = 0;
  cheers = Infinity;
  fled = new Set();
  hasMet = false;
  Object.assign(tam, { state: 'ok', hurt: false, fought: false, night: false });
}
