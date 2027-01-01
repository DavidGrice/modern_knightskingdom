// G-12a · the runner of Richard's challenges (data/campaign.ts holds the scripts): one frame of the challenge at the
// ground the player stands on, the gate a step waits on, and what CourtTalk and the HUD ask of it. A leaf like
// challengeModes.ts: no store import — the frame's store snapshot and the voice channel come in as arguments, from
// ChallengeRunner.tsx, which ticks it.
//
// The saved progress is a count of beats done (data/campaign.ts's beatsOf): a step's wait on its trigger, then each
// of its lines. A line is said once the voice channel is quiet (never over a greeting, a bark or another line), and is
// done when it has been spoken to its end (audio.playVoice's onEnd) — or when it cannot be had (its onFail): never had
// (its file missing) or not said at all ('mute barks' on one of G-09's lines); a line of G-09's already heard this
// session is left out. So the script never stands waiting on a line that cannot be heard, and nothing in it throws for
// want of a voice file. A line cut once begun, or while its file still loads (a greeting or a bump's line over it, a
// stop — a dialogue closed), is asked for again once the channel is quiet and said from its start, so nothing the
// player does skips a line of the story. A line spoken moves the challenge on in the frame after, never from the voice
// channel itself, which the pause menu does not stop: what a line's end sets off (the last one's, the King's ceremony)
// waits for the game to go on, and for a Trial to be over.
// Leaving the ground stops the voice (gameStore.ts's subscription) and holds the challenge where it is: back on the
// ground, the line it was saying is said again — and so is a save's, which always loads at home.
import type { BarkLine, ChallengeLine } from '@/lib/audioCatalog';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import {
  CAMPAIGN, CAMPAIGN_BEATS, PLAYER_JAIL, campaignRunning, isBarkLine,
  type CampaignColumn, type CampaignEngine, type CampaignSite, type CampaignStand, type CampaignStep, type CampaignTower,
  type CampaignTrigger, type GateName,
} from './data/campaign';
import type { Target } from './interaction/types';
import { isBuilt, type Buildable, type PlacedBuilding } from './types';
import { goesAlong } from './carts';
import { crewState } from './crew';
import { towerState } from './campaignSiege';
import { asideOf, MARCH_FROM, marchState } from './campaignMarch';
import { BUILDABLE_BY_ID, footprintsMeet, isRichards, sizeFor } from './data/buildables';
import type { JailPaint } from './data/jailSet';
import { halvesOf } from './data/fronts';
import { trialRunning } from './trials';
import { SET_PLANS, setStepCount } from '@/lib/setBuild';
import { theName } from '@/lib/words';
import { exposeDebug } from '@/lib/debugHooks';

type Progress = Readonly<Record<string, number>>;

/** what one frame of the challenge needs of the store */
export interface CampaignSnapshot {
  destination: string | null;
  campaign: Progress;
  panel: string;
  dialogueNpc: string | null;
  buildings: readonly PlacedBuilding[];
  /** G-14b · the colours Richard's Jail is painted in (a part not painted yet: null) */
  jailPaint: JailPaint;
  advanceCampaign: (ground: string, from: number) => void;
}

/** what it needs from outside: the player's place, the voice channel (lib/audio.ts's), whether G-09's session record
 *  has a line (barks.ts's wasBarked), and whether a Trial is under way at the ground (it holds the story) */
export interface CampaignDeps {
  player: { readonly x: number; readonly z: number };
  voice: {
    readonly speaking: boolean;
    readonly voiceLine: string | null;
    playVoice: (name: ChallengeLine, volume: number, onEnd?: () => void, onStart?: () => void, onFail?: () => void, anyway?: boolean) => void;
  };
  heard: (line: BarkLine) => boolean;
  trialRunning: (ground: string) => boolean;
}

/** the line being said: which ground, at which beat, whether it has been asked for, whether it has been spoken to its
 *  end, and whether it cannot be had */
export const campaignRun = { ground: null as string | null, beat: -1, asked: false, said: false, failed: false };

/** the volume the campaign's lines are said at — CourtTalk's */
const VOLUME = 0.9;

/** the beat the ground's challenge is at, while it runs there (null otherwise) */
function cursorAt(destination: string | null, campaign: Progress): number | null {
  return campaignRunning(destination, campaign) ? campaign[destination!] ?? 0 : null;
}

/** G-14b · the piece of a `type` raised on a site of the ground's, if one stands there */
function raisedOn(site: CampaignSite, ground: string, type: string, buildings: readonly PlacedBuilding[]): PlacedBuilding | undefined {
  return buildings.find((b) => b.world === ground && b.type === type && isBuilt(b) && onSite(site, ground, b.x, b.z));
}

/** whether (x, z) is within a site of the ground's */
function onSite(site: CampaignSite, ground: string, x: number, z: number): boolean {
  const { origin } = WORLD_DESTINATION_BY_ID[ground];
  return Math.hypot(x - (origin.x + site.x), z - (origin.z + site.z)) <= site.r;
}

function met(t: CampaignTrigger, ground: string, st: CampaignSnapshot, deps: CampaignDeps): boolean {
  if ('reach' in t) {
    const { origin } = WORLD_DESTINATION_BY_ID[ground];
    return Math.hypot(deps.player.x - (origin.x + t.reach.x), deps.player.z - (origin.z + t.reach.z)) < t.reach.r;
  }
  if ('talk' in t) return st.panel === 'dialogue' && st.dialogueNpc === t.talk;
  // G-12b · a piece raised at the ground (constructBuilding's last swing), on its site if it has one — a site still
  // being built, or a ruin (built 0 again), is no piece raised
  if ('build' in t) {
    return t.site ? !!raisedOn(t.site, ground, t.build, st.buildings)
      : st.buildings.some((b) => b.world === ground && b.type === t.build && isBuilt(b));
  }
  // G-12b · a piece set down (settleCart: its stored place is where it was let go; while pushed it is still where it
  // was taken up) on its site, up on the raised piece the site is on
  if ('place' in t) {
    return st.buildings.some((b) => b.world === ground && b.type === t.place && isBuilt(b) && !goesAlong(b.id)
      && (b.y ?? 0) >= t.floor && onSite(t.site, ground, b.x, b.z));
  }
  // G-13 · the engine the player mans (crew.ts) one of the ground's of that type — and, for a shot, one loosed from it
  if ('man' in t || 'fire' in t) {
    const type = 'man' in t ? t.man : t.fire;
    const crewed = st.buildings.find((b) => b.id === crewState.engineId);
    return !!crewed && crewed.world === ground && crewed.type === type && ('man' in t || crewState.loosed > 0);
  }
  // G-13 · the challenge's tower lying wrecked at the ground (campaignSiege.ts)
  if ('down' in t) return towerState.ground === ground && towerState.wrecked;
  // G-14b · the jail's three parts each in a colour of the player's
  if ('paint' in t) return Object.values(st.jailPaint).every((c) => c !== null);
  // G-14b · the jail's door shut on Cedric (campaignMarch.ts)
  if ('jailed' in t) return marchState.ground === ground && marchState.shut;
  // a gate, or a piece of the challenge's set: worked through campaignGateWorked and campaignPieceSet, from the E
  // prompts campaignGateTarget and campaignBenchTarget offer
  return false;
}

/** One frame of the challenge at the ground the player stands on (nothing anywhere else, or once it is done). */
export function tickCampaign(st: CampaignSnapshot, deps: CampaignDeps): void {
  const ground = st.destination;
  const at = cursorAt(ground, st.campaign);
  if (at === null) {
    campaignRun.ground = null;
    return;
  }
  if (deps.trialRunning(ground!)) return;
  const beat = CAMPAIGN_BEATS[ground!][at];
  if ('wait' in beat) {
    if (met(beat.wait, ground!, st, deps)) st.advanceCampaign(ground!, at);
    return;
  }
  if (campaignRun.ground !== ground || campaignRun.beat !== at) Object.assign(campaignRun, { ground, beat: at, asked: false, said: false, failed: false });
  if (!campaignRun.asked) {
    const anyway = !!CAMPAIGN[ground!].steps[beat.step].anyway;
    if (isBarkLine(beat.line) && !anyway && deps.heard(beat.line)) {
      st.advanceCampaign(ground!, at);
      return;
    }
    if (deps.voice.speaking) return;
    Object.assign(campaignRun, { asked: true, said: false, failed: false });
    const now = (what: 'said' | 'failed') => () => {
      if (campaignRun.ground === ground && campaignRun.beat === at) campaignRun[what] = true;
    };
    deps.voice.playVoice(beat.line, VOLUME, now('said'), undefined, now('failed'), anyway);
    return;
  }
  // asked for, and no longer on the channel: spoken (done), cut — once begun or while it loads (asked for again) — or
  // not to be had, missing or muted (passed)
  if (deps.voice.voiceLine === beat.line) return;
  if (campaignRun.said || campaignRun.failed) st.advanceCampaign(ground!, at);
  else campaignRun.asked = false;
}

/** the step the ground's challenge is at, while it runs there */
function stepAt(destination: string | null, campaign: Progress) {
  const at = cursorAt(destination, campaign);
  return at === null ? null : CAMPAIGN[destination!].steps[CAMPAIGN_BEATS[destination!][at].step];
}

/** G-14b · the beat the ground's challenge is at, for what the player is told and shown: the jail Cedric is to be marched
 *  into taken down again before he is in it, the one that had him raise it — its words, and its site marked as it was */
function askedAt(ground: string, at: number, buildings: readonly PlacedBuilding[]) {
  const beats = CAMPAIGN_BEATS[ground];
  const beat = beats[at];
  const gone = 'wait' in beat && 'jailed' in beat.wait && !campaignCell(ground, buildings);
  const cell = gone ? cellOf(ground) : undefined;
  return beats.find((b) => cell && 'wait' in b && b.wait === cell) ?? beat;
}

/** what the HUD shows while the challenge runs: its name and the step's objective */
export function campaignObjective(
  destination: string | null, campaign: Progress, buildings: readonly PlacedBuilding[] = [],
): { name: string; objective: string } | null {
  const at = cursorAt(destination, campaign);
  if (at === null) return null;
  const { name, steps } = CAMPAIGN[destination!];
  return { name, objective: steps[askedAt(destination!, at, buildings).step].objective };
}

/** whether the challenge has this conversation: its step waits on speaking to him, or is saying what he is met with.
 *  CourtTalk then says nothing of its own — no greeting, and his lore waits for a later meeting — so the
 *  challenge's lines are not talked over, nor cut by a Continue. Not while a Trial holds the story: the challenge takes
 *  no conversation then, so the panel speaks as it always does. */
export function campaignClaims(npcId: string, destination: string | null, campaign: Progress): boolean {
  const t = stepAt(destination, campaign)?.trigger;
  return !!t && 'talk' in t && t.talk === npcId && !trialRunning(destination!);
}

/** the site the step under way marks for a piece to be built or set down on (world metres), while the challenge
 *  runs at the ground and no Trial holds it — the ring ChallengeRunner.tsx draws there — and which piece, for what */
export interface CampaignMark { trigger: 'build' | 'place'; type: string; x: number; z: number; r: number; given?: boolean }

export function campaignMark(destination: string | null, campaign: Progress, buildings: readonly PlacedBuilding[] = []): CampaignMark | null {
  const at = cursorAt(destination, campaign);
  if (at === null || trialRunning(destination!)) return null;
  const beat = askedAt(destination!, at, buildings);
  if (!('wait' in beat)) return null;
  const w = beat.wait;
  const marked = 'build' in w && w.site ? { trigger: 'build' as const, type: w.build, site: w.site, given: w.given }
    : 'place' in w ? { trigger: 'place' as const, type: w.place, site: w.site, given: false } : null;
  if (!marked) return null;
  const { origin } = WORLD_DESTINATION_BY_ID[destination!];
  const { trigger, type, site, given } = marked;
  return { trigger, type, x: origin.x + site.x, z: origin.z + site.z, r: site.r, ...(given ? { given } : {}) };
}

/** Where the step under way is to be done (world metres), for the map: the place, the person, the site or the engine it asks for.
 *  Null while the challenge only says something, or a Trial holds it. */
export function campaignWhere(destination: string | null, campaign: Progress, buildings: readonly PlacedBuilding[]): { x: number; z: number } | null {
  const at = cursorAt(destination, campaign);
  if (at === null || trialRunning(destination!)) return null;
  const ground = destination!, beat = askedAt(ground, at, buildings);
  if (!('wait' in beat)) return null;
  const t = beat.wait, { cast, gates, bench } = CAMPAIGN[ground];
  // (the tower rolls, and an engine may have been pushed: each is where it is now)
  if ('down' in t) return towerState.ground === ground ? { x: towerState.x, z: towerState.z } : null;
  if ('man' in t || 'fire' in t) {
    const engine = buildings.find((b) => b.world === ground && b.type === ('man' in t ? t.man : t.fire));
    return engine ? { x: engine.x, z: engine.z } : null;
  }
  // (from beside the jail one sees him marched in: whoever stands before its door holds them up)
  const cell = 'jailed' in t && campaignCell(ground, buildings);
  if (cell) return asideOf(cell);
  const { origin } = WORLD_DESTINATION_BY_ID[ground];
  const spot = 'reach' in t ? t.reach : 'talk' in t ? cast[t.talk] : 'act' in t ? gates?.[t.act] : 'build' in t || 'place' in t ? t.site : bench;
  return spot ? { x: origin.x + spot.x, z: origin.z + spot.z } : null;
}

/** G-14b · the step of the ground's challenge that has the player raise the jail Cedric is marched into */
function cellOf(ground: string) {
  const beat = CAMPAIGN_BEATS[ground].find((b) => 'wait' in b && 'build' in b.wait && b.wait.given);
  return beat && 'wait' in beat && 'build' in beat.wait ? beat.wait : undefined;
}

/** G-14b · that jail, if it stands on its site */
function campaignCell(ground: string, buildings: readonly PlacedBuilding[]): PlacedBuilding | undefined {
  const cell = cellOf(ground);
  return cell && raisedOn(cell.site!, ground, cell.build, buildings);
}

/** the site the challenge waits on a `type` being built at, while it does — where evalPlacement lets that piece stand
 *  wherever the ground's claim is, so a player who claimed elsewhere on the ground before is not barred from it */
export function campaignBuildSite(
  destination: string | null, campaign: Progress, type: string, buildings: readonly PlacedBuilding[] = [],
): CampaignMark | null {
  const mark = campaignMark(destination, campaign, buildings);
  return mark && mark.trigger === 'build' && mark.type === type ? mark : null;
}

export const PUSHED_THERE = 'You are to push it to that spot, so put it down somewhere else.';

/** Whether (x, z) is on the mark that the ground's challenge has the player push a `type` to: none is built there, nor carried
 *  there from above, for as long as the challenge runs. */
export function campaignPushedTo(destination: string | null, campaign: Progress, type: string, x: number, z: number): boolean {
  return cursorAt(destination, campaign) !== null && CAMPAIGN[destination!].steps.some(({ trigger: t }) => (
    !!t && 'place' in t && t.place === type && onSite(t.site, destination!, x, z)
  ));
}

export const COMES_BY_THERE = "Richard's challenge needs this way clear. Build it farther off.";

/** how much room those who march up the road need to either side (metres) */
const FILE_WIDTH = 0.6;
/** Whether something that reaches `hx` and `hz` to either side of (x, z) would be in the way of what the ground's challenge has rolling or
 *  marching by: Cedric's tower, or a file of soldiers. Neither goes round anything. */
export function campaignComesBy(destination: string | null, campaign: Progress, x: number, z: number, hx: number, hz: number): boolean {
  if (!campaignRunning(destination, campaign)) return false;
  const { tower, column } = CAMPAIGN[destination!], { origin } = WORLD_DESTINATION_BY_ID[destination!];
  const isOn = ({ from, to }: { from: { x: number; z: number }; to: { x: number; z: number } }, along: number, across: number): boolean => {
    const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz), [ux, uz] = [dx / len, dz / len];
    const ox = x - origin.x - (from.x + to.x) / 2, oz = z - origin.z - (from.z + to.z) / 2;
    return Math.abs(ox * ux + oz * uz) < len / 2 + along + hx * Math.abs(ux) + hz * Math.abs(uz)
      && Math.abs(ox * uz - oz * ux) < across + hx * Math.abs(uz) + hz * Math.abs(ux);
  };
  const box = tower && halvesOf(tower.type);
  return (!!box && isOn(tower, box.along, box.across)) || (!!column && isOn(column, FILE_WIDTH, FILE_WIDTH));
}

/** G-14b · where a `type` is Richard's gift to raise — the site his challenge marks for it, if the materials are his —
 *  and not where the player has one up or begun there already, nor while he has the one he was given, wherever he has
 *  moved it: the gift is one */
export function campaignGift(
  destination: string | null, campaign: Progress, type: string, buildings: readonly PlacedBuilding[],
): CampaignMark | null {
  const mark = campaignBuildSite(destination, campaign, type, buildings);
  const begun = !!mark && buildings.some((b) => b.type === type
    && (b.gift || (b.world === destination && Math.hypot(b.x - mark.x, b.z - mark.z) <= mark.r)));
  return mark?.given && !begun ? mark : null;
}

/** G-14b · what placing a `type` at (x, z) costs the player: its own cost, or nothing where it is Richard's gift (the Build
 *  Bar, the build view's ghost and buildSlice's placeBuilding) */
export function placingCost(st: Pick<CampaignSnapshot, 'destination' | 'campaign' | 'buildings'>, type: string, x: number, z: number): Buildable['cost'] {
  const gift = campaignGift(st.destination, st.campaign, type, st.buildings);
  return gift && Math.hypot(x - gift.x, z - gift.z) <= gift.r ? {} : BUILDABLE_BY_ID[type]?.cost ?? {};
}

/** G-13 · the tower the ground's challenge has the player bring down, while it stands: the challenge runs there, no
 *  Trial holds it, and the step that waits on the tower has not passed (ChallengeRunner.tsx raises and rolls it) */
export function campaignTower(destination: string | null, campaign: Progress): CampaignTower | null {
  const at = cursorAt(destination, campaign);
  const tower = at === null ? undefined : CAMPAIGN[destination!].tower;
  if (!tower || trialRunning(destination!)) return null;
  return at! <= CAMPAIGN_BEATS[destination!].findIndex((b) => 'wait' in b && 'down' in b.wait) ? tower : null;
}

/** G-13 · the soldiers who march at the ground, once the step that sets them marching has had its trigger met — on
 *  every visit after, the challenge done too (they march up the road again, and stand there); not while a Trial runs
 *  there */
export function campaignColumn(destination: string | null, campaign: Progress): CampaignColumn | null {
  const script = destination ? CAMPAIGN[destination] : undefined;
  if (!script?.column || trialRunning(destination!)) return null;
  const march = script.steps.findIndex((s) => s.march);
  const beat = CAMPAIGN_BEATS[destination!].findIndex((b) => b.step === march);
  return (campaign[destination!] ?? 0) > beat ? script.column : null;
}

/** whether whatever is as wide as `r` has room at a spot of a ground, as that was laid out (challengeGrounds/room.ts) */
export type HasRoom = (x: number, z: number, r: number) => boolean;
const ANYWHERE: HasRoom = () => true;

/** how far to go for a free spot, and how far to stay from the people there, the tower's way and the soldiers' (metres) */
const ASIDE = 12, APART = 1.5;

/** Where the ground's challenge sets a thing down (world metres): on its own spot, unless something the player built is
 *  there, and then on the nearest one that is free of everything. If there is none it is its own after all, for the challenge
 *  cannot do without it. */
function setDown(ground: string, { type, x, z, rot }: CampaignEngine, buildings: readonly PlacedBuilding[], hasRoom: HasRoom): { x: number; z: number } {
  const { origin } = WORLD_DESTINATION_BY_ID[ground], own = { x: origin.x + x, z: origin.z + z }, size = sizeFor(type, rot);
  const inTheWay = (at: { x: number; z: number }) => (b: PlacedBuilding) => b.world === ground && footprintsMeet(at, size, b, sizeFor(b.type, b.rot));
  if (!buildings.some((b) => !isRichards(b.type) && inTheWay(own)(b))) return own;
  const { cast, cedric, model, engines = [], tower, column } = CAMPAIGN[ground], wide = Math.hypot(...size) / 2;
  const way = ({ from, to }: { from: { x: number; z: number }; to: { x: number; z: number } }) => {
    const n = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z));
    return Array.from({ length: n + 1 }, (_, i) => ({ x: from.x + (to.x - from.x) * i / n, z: from.z + (to.z - from.z) * i / n }));
  };
  const kept = [...Object.values(cast), ...[cedric, model].flatMap((one) => one ?? []), ...engines.filter((e) => e.type !== type), ...[tower, column].flatMap((one) => (one ? way(one) : []))]
    .filter((spot) => spot.x !== x || spot.z !== z);
  const isFree = (at: { x: number; z: number }) => !buildings.some(inTheWay(at)) && hasRoom(at.x, at.z, wide)
    && kept.every((spot) => Math.hypot(at.x - origin.x - spot.x, at.z - origin.z - spot.z) > wide + APART);
  for (let off = 0.5; off <= ASIDE; off += 0.5) {
    for (let n = 0; n < 16; n++) {
      const at = { x: own.x + off * Math.sin(n * Math.PI / 8), z: own.z + off * Math.cos(n * Math.PI / 8) };
      if (isFree(at)) return at;
    }
  }
  return own;
}

/** G-13 · what the ground's challenge stands there that does not stand there yet (none of its type is the ground's), in
 *  world metres, for the store's standPieces: all of it while the challenge runs, and once it is over what stays. Nothing
 *  while a Trial is on. */
export function campaignEnginesToStand(
  destination: string | null, campaign: Progress, buildings: readonly PlacedBuilding[], hasRoom: HasRoom = ANYWHERE,
): Omit<CampaignEngine, 'leaves'>[] {
  const engines = destination ? CAMPAIGN[destination]?.engines : undefined;
  if (!engines || trialRunning(destination!)) return [];
  const isOver = !campaignRunning(destination, campaign);
  return engines
    .filter((e) => !(isOver && e.leaves) && !buildings.some((b) => b.world === destination && b.type === e.type))
    .map((e) => ({ type: e.type, rot: e.rot, ...setDown(destination!, e, buildings, hasRoom) }));
}

/** as far from the player as something is taken away that they are not to see go (metres) */
const UNSEEN = 30;

/** The engines of the ground's challenge that are to be taken away from there now: while a Trial is on, which has the road,
 *  and once the challenge is over, as soon as the player is some way off. */
export function campaignEnginesToTake(
  destination: string | null, campaign: Progress, buildings: readonly PlacedBuilding[], player: { readonly x: number; readonly z: number },
): string[] {
  const leaving = destination ? CAMPAIGN[destination]?.engines?.filter((e) => e.leaves).map((e) => e.type) ?? [] : [];
  if (!leaving.length) return [];
  const isOn = trialRunning(destination!), isOver = !campaignRunning(destination, campaign);
  return buildings
    .filter((b) => b.world === destination && leaving.includes(b.type) && (isOn || (isOver && Math.hypot(b.x - player.x, b.z - player.z) > UNSEEN)))
    .map((b) => b.id);
}

/** the beats of the ground's challenge done, and its beat where a step that has `flag` has its first line (Infinity:
 *  none has it) */
function flagged(ground: string, campaign: Progress, flag: keyof CampaignStep): { at: number; from: number; step: number } {
  const step = CAMPAIGN[ground].steps.findIndex((s) => s[flag]);
  const from = CAMPAIGN_BEATS[ground].findIndex((b) => b.step === step && 'line' in b);
  return { at: campaign[ground] ?? 0, from: step < 0 ? Infinity : from, step };
}

/** G-14a · the jail as it stands in a world (JailModel.tsx): how many of its set's pieces are laid — as many as the
 *  `set` triggers its challenge has passed — and whether Richard's red brick shows where the next goes (from the start of
 *  the building, until the last is laid); all of it, battlements and all, while he shows what it will look like; his
 *  battlements going up as he says so, and up after. Finished where no challenge builds it, and once its own is done. */
export interface JailState { set: number; help: boolean; crown: 'none' | 'rising' | 'up' }

export function campaignJail(world: string | null, campaign: Progress): JailState {
  const script = world ? CAMPAIGN[world] : undefined;
  const beats = world ? CAMPAIGN_BEATS[world] : undefined;
  if (!script?.set || !beats) return { set: Infinity, help: false, crown: 'up' };
  const shown = flagged(world!, campaign, 'shown');
  const crown = flagged(world!, campaign, 'crown');
  const { at } = shown;
  const now = beats[at];
  if (now && 'line' in now && now.step === shown.step) return { set: Infinity, help: false, crown: 'up' };
  const set = beats.slice(0, at).filter((b) => 'wait' in b && 'set' in b.wait).length;
  return {
    set, help: at > shown.from && set < setStepCount(script.set),
    crown: at < crown.from ? 'none' : now?.step === crown.step ? 'rising' : 'up',
  };
}

/** G-14a · where Cedric stands at the ground (world metres), once the step he turns up at has had its trigger met and
 *  until the challenge is done (combat/CampaignCedric.tsx draws him) */
export function campaignCedric(destination: string | null, campaign: Progress): CampaignStand | null {
  const stand = cursorAt(destination, campaign) === null ? undefined : CAMPAIGN[destination!].cedric;
  if (!stand) return null;
  const { at, from } = flagged(destination!, campaign, 'heckled');
  const { origin } = WORLD_DESTINATION_BY_ID[destination!];
  return at >= from ? { ...stand, x: origin.x + stand.x, z: origin.z + stand.z } : null;
}

/** G-14b · Cedric's march into the jail the player raised, while the challenge waits on it — `shut` from then until it is
 *  done: he stands behind its bars and Storm before it (campaignMarch.ts; combat/CampaignMarch.tsx draws them). None with
 *  no jail on its site: one taken down before he is in it is raised again, and he is marched to that. */
export function campaignMarch(
  destination: string | null, campaign: Progress, buildings: readonly PlacedBuilding[],
): { jail: PlacedBuilding; shut: boolean } | null {
  const at = cursorAt(destination, campaign);
  if (at === null) return null;
  const from = CAMPAIGN_BEATS[destination!].findIndex((b) => 'wait' in b && 'jailed' in b.wait);
  const jail = from >= 0 && at >= from ? campaignCell(destination!, buildings) : undefined;
  return jail ? { jail, shut: at > from } : null;
}

/** G-14b · where the finished jail stands to be painted at the ground (world metres), until the player's own is up */
export function campaignModel(
  destination: string | null, campaign: Progress, buildings: readonly PlacedBuilding[] = [], hasRoom: HasRoom = ANYWHERE,
): CampaignStand | null {
  const at = cursorAt(destination, campaign);
  const model = at === null ? undefined : CAMPAIGN[destination!].model;
  if (!model || at! > CAMPAIGN_BEATS[destination!].findIndex((b) => 'wait' in b && 'build' in b.wait)) return null;
  return { ...model, ...setDown(destination!, { type: PLAYER_JAIL, x: model.x, z: model.z, rot: 2 }, buildings, hasRoom) };
}

/** G-14b · whether the jail can be painted at the ground's workbench: once its challenge asks for it, and ever after */
export function campaignPaints(ground: string | null, campaign: Progress): boolean {
  const from = ground && CAMPAIGN_BEATS[ground] ? CAMPAIGN_BEATS[ground].findIndex((b) => 'wait' in b && 'paint' in b.wait) : -1;
  return from >= 0 && (campaign[ground!] ?? 0) >= from;
}

/** G-14a · the prompt before the jail while its challenge runs, to a player within reach of where its pieces are laid: the
 *  next piece, to be held into place as the home bench's are, while the challenge waits on it; or, while it waits on
 *  anything else — or a Trial holds the story — the workbench named and not to be worked, for else E there is the
 *  ground's instant "Return home" (as at the gates, below). G-14b · at Challenge VI's the jail is painted there, from
 *  a panel; and about the site it has him raise his own on, the jail named so too — once it stands, from anywhere he may
 *  watch Cedric marched to it from: he is told to stand clear of its door, and E there was the way home. */
export function campaignBenchTarget(destination: string | null, campaign: Progress, x: number, z: number): Target | null {
  const at = cursorAt(destination, campaign);
  const script = at === null ? undefined : CAMPAIGN[destination!];
  if (!script?.bench) return null;
  const { origin } = WORLD_DESTINATION_BY_ID[destination!];
  const beats = CAMPAIGN_BEATS[destination!];
  const beat = beats[at!];
  if (Math.hypot(x - (origin.x + script.bench.x), z - (origin.z + script.bench.z)) >= script.bench.r) {
    const cell = cellOf(destination!);
    const asked = beats.findIndex((b) => 'wait' in b && b.wait === cell);
    const about = at! > asked ? MARCH_FROM + WORKED_FROM : CELL_REACH;
    return cell && at! >= asked && Math.hypot(x - (origin.x + cell.site!.x), z - (origin.z + cell.site!.z)) < cell.site!.r + about
      ? { id: cell.build, kind: 'campaign_paint', duration: 0, actionable: false, label: BUILDABLE_BY_ID[cell.build].name } : null;
  }
  if (!script.set) {
    const paints = 'wait' in beat && 'paint' in beat.wait && !trialRunning(destination!);
    return { id: 'campaign_bench', kind: 'campaign_paint', duration: 0, actionable: paints, label: paints ? PAINT_LABEL : BENCH_LABEL };
  }
  const waits = 'wait' in beat && 'set' in beat.wait && !trialRunning(destination!);
  return {
    id: script.set, kind: 'campaign_piece', duration: 0.55, actionable: waits,
    label: waits
      ? `Set the next piece of ${theName(SET_PLANS[script.set].name)} (${campaignJail(destination, campaign).set}/${setStepCount(script.set)})`
      : BENCH_LABEL,
  };
}

/** G-14b · the workbench's own prompt where the jail is painted (findTarget.ts's workTarget: painted over, later) */
export const PAINT_LABEL = "Paint Richard's Jail";
/** and while there is nothing to do at it */
export const BENCH_LABEL = "Richard's workbench";
/** G-14b · as far off as anything is worked (world.ts's INTERACT_RANGE), and metres past a jail's site that it is named
 *  from: half the jail's length, and that */
const WORKED_FROM = 3.4;
const CELL_REACH = 2.4 + WORKED_FROM;

/** performAction's: the next piece of the challenge's set laid — the challenge on, if it was waiting on one (and no
 *  Trial holds it). It costs nothing: the bricks are Richard's. */
export function campaignPieceSet(st: Pick<CampaignSnapshot, 'destination' | 'campaign' | 'advanceCampaign'>, play: () => void): void {
  const at = cursorAt(st.destination, st.campaign);
  if (at === null || trialRunning(st.destination!)) return;
  const beat = CAMPAIGN_BEATS[st.destination!][at];
  if (!('wait' in beat) || !('set' in beat.wait)) return;
  play();
  st.advanceCampaign(st.destination!, at);
}

const GATE_LABEL: Record<GateName, string> = { drawbridge: 'Open the drawbridge', portcullis: 'Raise the portcullis' };

/** the prompt at the ground's gates while its challenge runs, to a player within reach of where its script works
 *  the one it waits on: that gate, to be held open; or, within reach of either while it waits on anything else — or a Trial
 *  under way holds the story, gates and all — the gates named and not to be worked. For else E there is the ground's instant
 *  "Return Home", which a hold on the drawbridge cut short (as a Trial starts) runs straight into while E is still down
 *  (holdToAct.ts keeps only a completed hold from firing an instant act). */
export function campaignGateTarget(destination: string | null, campaign: Progress, x: number, z: number): Target | null {
  const at = cursorAt(destination, campaign);
  const gates = at === null ? undefined : CAMPAIGN[destination!].gates;
  if (!gates) return null;
  const { origin } = WORLD_DESTINATION_BY_ID[destination!];
  const isBy = (gate: GateName) => onSite(gates[gate], destination!, x, z);
  const beat = CAMPAIGN_BEATS[destination!][at!], act = 'wait' in beat && 'act' in beat.wait && !trialRunning(destination!) ? beat.wait.act : null;
  if (act && isBy(act)) {
    return { id: act, kind: 'campaign_gate', duration: 1.2, actionable: true, label: GATE_LABEL[act], at: { x: origin.x + gates[act].x, z: origin.z + gates[act].z } };
  }
  return isBy('drawbridge') || isBy('portcullis') ? { id: 'castle_gate', kind: 'campaign_gate', duration: 1.2, actionable: false, label: 'The castle gate' } : null;
}

/** Whether the bridge of a ground's castle is down, and its gate up, as its challenge has it. Where the player works them,
 *  each is once they have; where a step `opens` the castle, both are from then on. They are where neither is so, and once the
 *  challenge is done. */
export function campaignGates(ground: string, campaign: Progress): Record<GateName, boolean> {
  const beats = CAMPAIGN_BEATS[ground] ?? [], at = campaign[ground] ?? 0;
  const from = (what: (beat: (typeof beats)[number]) => boolean) => { const n = beats.findIndex(what); return n < 0 || at > n; };
  const opened = (gate: GateName) => (
    from((beat) => 'wait' in beat && 'act' in beat.wait && beat.wait.act === gate) && from((beat) => 'wait' in beat && !!CAMPAIGN[ground].steps[beat.step].opens)
  );
  return { drawbridge: opened('drawbridge'), portcullis: opened('portcullis') };
}

/** performAction's: the gate worked — its sound, and the challenge on, if it was waiting on that gate (and no Trial
 *  holds it) */
export function campaignGateWorked(
  st: Pick<CampaignSnapshot, 'destination' | 'campaign' | 'advanceCampaign'>, gate: string, play: (name: GateName) => void,
): void {
  const at = cursorAt(st.destination, st.campaign);
  if (at === null || trialRunning(st.destination!)) return;
  const beat = CAMPAIGN_BEATS[st.destination!][at];
  if (!('wait' in beat) || !('act' in beat.wait) || beat.wait.act !== gate) return;
  play(beat.wait.act);
  st.advanceCampaign(st.destination!, at);
}

// test hook (window.__kkcampaign): the line being said
exposeDebug('__kkcampaign', campaignRun);
