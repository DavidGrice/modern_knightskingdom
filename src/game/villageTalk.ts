// A talk with one's own people, at the homestead and in the settlements. Somebody tells first what has happened to them there
// (chronicle.ts, data/happenings.ts), then what the player could do for them, and then of this and that (data/villageTalk.ts):
// nothing that is not so, and the same all day. The window and the pages are those of the road (encounters/talk.ts).
//
// Whoever is talked to stands still and looks at the player: components/world/Villagers.tsx and Defenders.tsx ask for that on
// every frame (`inTalkWith`). A raid, a dragon or somebody to run from ends the talk (`stepVillageTalk`).
import { agentManager } from '@/ai/core/AgentManager';
import { audio } from '@/lib/audio';
import { hashId, mulberry32 } from '@/lib/rng';
import { aName, spokenName } from '@/lib/words';
import { bedFor, isHut } from './beds';
import { newsIn } from './chronicle';
import { gameClock } from './clock';
import { BUILDABLE_BY_ID } from './data/buildables';
import { isMerry } from './data/feast';
import { HAPPENINGS } from './data/happenings';
import { KEEP_PART_BY_ID } from './data/keep';
import { villagerConfig } from './data/villagerLooks';
import { isBedtime, isWorkingHours, JOB_BY_ID, JOB_NODE_KIND, livesIn } from './data/villagers';
import { TOPICS, type Life, type Saying } from './data/villageTalk';
import { guardState } from './allies';
import { inTalk } from './encounters/folk';
import { closeTalk, openTalk, sayings } from './encounters/talk';
import type { Choice } from './encounters/types';
import { nameOfWorld } from './encounters/ways';
import { seasonOf, worldEnv } from './env';
import { feastNow } from './feast/now';
import { isBetween } from './guardPost';
import { majorEventOn, type MajorEvent } from './majorEvents';
import { buildingBase } from './repair';
import { siteById, siteRuinIn } from './sites/sites';
import { useGameStore, type GameState } from './store/gameStore';
import { eatsHere, hasSeat, hearth, isFed, isServed, nextMeal, tavernAt } from './supper';
import { inWorld, isBuilt, type Villager } from './types';
import { villagerCombatState } from './villagerCombat';
import { villagerMobs } from './villagerMobs';
import { areThere, isTime, pickLine, say, villagerSpeaks } from './voices';
import { lineOf, wordsOfLine } from './data/voiceLines';
import { FEAST, workSignals } from './workSignal';

/** so many things somebody has to say at one time */
const AT_A_TIME = 4;
/** what somebody does as they begin to talk, and at the player's answers, and for how long (ms) */
const HELLO = { clips: ['anim_r_greet1', 'anim_r_greet2'], lasts: 1800 }, PLEASED = { clips: ['anim_c_pleased'], lasts: 2400 };
/** what they are at who have no time to talk */
const IN_DANGER: ReadonlySet<string | null> = new Set(['flee_to_safety', 'take_cover', 'engage_threat_villager']);
/** what keeps nobody busy but the homestead; the others are where the player is, and so is whoever they talk to */
const AT_HOME: ReadonlySet<MajorEvent> = new Set<MajorEvent>(['raid', 'cedricSiege', 'cedricFinalStand', 'dragon', 'blackDragon']);

/** somebody of the same place they get on with best; whoever has only just come knows nobody yet, and nobody them */
function friendOf(who: Villager, { villagers, chronicle }: GameState): Villager | null {
  const came = new Set(newsIn(chronicle, worldEnv.dayCount).flatMap((h) => (h.kind === 'newcomer' || h.kind === 'wonOver' ? [h.name] : [])));
  const known = came.has(who.name) ? [] : villagers.filter((v) => v.id !== who.id && livesIn(v) === livesIn(who) && !came.has(v.name));
  // (whoever comes after makes no old friend a stranger, unless they get on better still)
  const liking = (v: Villager) => mulberry32(hashId(`${who.id}+${v.id}`))();
  return known.reduce<Villager | null>((best, v) => (best && liking(best) >= liking(v) ? best : v), null);
}

/** a piece that lies in ruins, by the name people use for it: one of the player's buildings, or one of a castle's */
function ruinIn(world: string | null, st: GameState): string | null {
  const fallen = st.buildings.find((b) => b.ruin && !b.built && inWorld(b, world));
  if (fallen) return spokenName(BUILDABLE_BY_ID[buildingBase(fallen, st.buildingHp[fallen.id])]?.name ?? 'building');
  const rubble = siteRuinIn(st, world), site = rubble && siteById(st, rubble.site);
  return site && !site.built[rubble.socket] ? spokenName(KEEP_PART_BY_ID[site.parts[rubble.socket]].name) : null;
}

/** how somebody lives at this moment: all that they may speak of */
export function lifeOf(who: Villager, st: GameState = useGameStore.getState()): Life {
  const world = livesIn(who), there = st.buildings.filter((b) => inWorld(b, world)), bed = bedFor(who, st), { time } = worldEnv, kind = JOB_NODE_KIND[who.job];
  const house = villagerMobs[who.id]?.indoors, tavern = eatsHere(who) ? tavernAt(st.buildings) : null;
  // (they have had their supper of the day as the horn is blown, but nobody gives thanks for it on the way to the table)
  const feast = eatsHere(who) ? feastNow()?.part : undefined;
  return {
    who,
    friend: friendOf(who, st),
    ruin: ruinIn(world, st),
    sleeps: who.job === 'defender' ? null : !bed ? 'none' : bed.owner !== who.id ? null : isHut(bed) ? 'hut' : 'bed',
    supper: !eatsHere(who) || feast === 'comes' || !isServed(st.buildings) ? null : isFed(who) ? 'fed' : nextMeal(st.inventory) ? null : 'wanting',
    seat: hasSeat(who, st) || !!villagerMobs[who.id]?.sits,
    has: (type) => there.some((b) => b.type === type && isBuilt(b)),
    toBuild: there.some((b) => !isBuilt(b)) || !!siteRuinIn(st, world),
    finds: !kind || st.nodes.some((n) => n.kind === kind && inWorld(n, world)),
    season: seasonOf(worldEnv.dayCount),
    rain: worldEnv.rain,
    mist: worldEnv.mist,
    indoors: !!house,
    tavern: !tavern ? null : house === tavern.id ? 'in' : 'there',
    feast: feast === 'eats' && workSignals[who.id]?.kind === FEAST ? 'on' : eatsHere(who) && hearth(st.buildings) && !isMerry(st.chronicle, worldEnv.dayCount) ? 'missed' : null,
    hour: isWorkingHours(time) ? 'day' : isBedtime(time) ? 'night' : 'evening',
  };
}

/** What somebody says of the last thing that happened to those who live where they do, or that they have heard of from a
 *  settlement; null if that is no news any more. */
function newsBy(who: Villager, { chronicle }: GameState): Saying | null {
  const world = livesIn(who), place = nameOfWorld(world);
  for (const h of newsIn(chronicle, worldEnv.dayCount)) {
    const told = HAPPENINGS[h.kind];
    if (!told) continue; // (written by a newer game than this one)
    const { village, guard, self, road, settlement } = told;
    if (self && world === null && h.name === who.name) return self(h);
    if (guard && world === null && who.job === 'defender') return guard(h);
    if (settlement ? h.name === place : world === null) return village[hashId(`${who.id}:${h.day}`) % village.length](h);
    if (settlement && road) return { says: road(h) };
  }
  return null;
}

/** All that somebody has to say today, in the order in which they do. */
export function wordsOf(who: Villager, st: GameState = useGameStore.getState()): Saying[] {
  const life = lifeOf(who, st), rnd = mulberry32(hashId(`${who.id}:${worldEnv.dayCount}`)), news = newsBy(who, st);
  // (every topic has its two rolls whether there is anything to say of it now or not: the others stay what they were)
  const topics = Object.values(TOPICS).map((tell) => ({ sayings: tell(life), rank: rnd(), which: rnd() }))
    .flatMap(({ sayings, rank, which }) => (sayings.length ? [{ rank, saying: sayings[Math.floor(which * sayings.length)] }] : []))
    .sort((a, b) => Number(!!b.saying.wish) - Number(!!a.saying.wish) || a.rank - b.rank);
  return [...(news ? [news] : []), ...topics.map((t) => t.saying)].slice(0, AT_A_TIME);
}

/** Whether somebody can be talked to now: up, and with nothing worse to see to. */
export function hasTime(v: Villager): boolean {
  const mob = villagerMobs[v.id], event = majorEventOn();
  if (event && (livesIn(v) === null || !AT_HOME.has(event))) return false;
  if (v.job === 'defender') {
    const ds = guardState(v);
    return ds?.state === 'ok' && !ds.busy && !isBetween(ds);
  }
  return !mob?.abed && villagerCombatState[v.id]?.state !== 'downed' && !IN_DANGER.has(agentManager.get(v.id)?.bb.currentActionId ?? null);
}

/** seconds of play after which one is greeted anew */
const HELLO_AGAIN = 90;
let talking: string | null = null, gesture = { clip: '', until: 0 };
function gestures(who: Villager, { clips, lasts }: typeof HELLO): void {
  gesture = { clip: clips[hashId(who.id) % clips.length], until: gameClock.now() + lasts };
}

const LEAVE: Choice = { words: 'Keep well.', mark: 'hand' };

/** what they are, under their name in the window */
export const whatIs = ({ job }: Villager): string => (job === 'idle' ? 'without work yet' : aName(JOB_BY_ID[job].label.toLowerCase()));

export function talkTo(id: string): void {
  const st = useGameStore.getState(), who = st.villagers.find((v) => v.id === id);
  if (!who || !hasTime(who)) return;
  const words = wordsOf(who, st), { hour } = lifeOf(who, st), { time } = worldEnv, name = st.character?.name;
  const hello = `${hour === 'night' ? 'A late hour to be out' : time < 0.5 ? 'Good morning' : time < 0.75 ? 'Good day' : 'Good evening'}${name ? `, ${name}` : ''}.`;
  // (who has said good day a moment ago has something else to say, if it can be heard)
  const voice = villagerSpeaks(who), says = lineOf(voice.voice, hello), again = areThere() && !isTime(`hello ${id}`, HELLO_AGAIN, gameClock.now() / 1000);
  const line = again ? pickLine(voice, ['passing', `work_${who.job}`]) ?? says : says, greets = line === says ? hello : wordsOfLine(voice.voice, line!)!;
  talking = id;
  gestures(who, HELLO);
  say(voice, line, { words: null, cuts: true, or: () => audio.play('villager', 0.8, false) });
  openTalk({ id: who.id, name: who.name, what: whatIs(who), look: villagerConfig(who) }, sayings(words, greets, LEAVE, () => gestures(who, PLEASED)), '0', `At ${nameOfWorld(livesIn(who))}`);
}

/** Somebody whom the player is talking to, and the gesture that they make, if they make one just now; null for everybody else. */
export const inTalkWith = (id: string): { clip: string | null } | null => (
  inTalk.with === id ? { clip: gameClock.now() < gesture.until ? gesture.clip : null } : null
);

/** Once a frame: a talk with one of the player's own people is over when they are gone, or have no time any more. */
export function stepVillageTalk(): void {
  if (!talking || inTalk.with !== talking) return;
  const who = useGameStore.getState().villagers.find((v) => v.id === talking);
  if (!who || !hasTime(who)) closeTalk();
}
