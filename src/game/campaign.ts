// G-12a · the runner of Richard's challenges (data/campaign.ts holds the scripts): one frame of the challenge at the
// ground the player stands on, the gate a step waits on, and what DialoguePanel and the HUD ask of it. A leaf like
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
// player does skips a line of the story.
// Leaving the ground stops the voice (gameStore.ts's subscription) and holds the challenge where it is: back on the
// ground, the line it was saying is said again — and so is a save's, which always loads at home.
import type { BarkLine, ChallengeLine } from '@/lib/audioCatalog';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import {
  CAMPAIGN, CAMPAIGN_BEATS, campaignRunning, isBarkLine,
  type CampaignColumn, type CampaignEngine, type CampaignSite, type CampaignTower, type CampaignTrigger, type GateName,
} from './data/campaign';
import type { Target } from './interaction/types';
import { isBuilt, type PlacedBuilding } from './types';
import { cartState } from './carts';
import { crewState } from './crew';
import { towerState } from './campaignSiege';
import { trialRunning } from './trials';
import { exposeDebug } from '@/lib/debugHooks';

type Progress = Readonly<Record<string, number>>;

/** what one frame of the challenge needs of the store */
export interface CampaignSnapshot {
  destination: string | null;
  campaign: Progress;
  panel: string;
  dialogueNpc: string | null;
  buildings: readonly PlacedBuilding[];
  advanceCampaign: (ground: string, from: number) => void;
}

/** what it needs from outside: the player's place, the voice channel (lib/audio.ts's), whether G-09's session record
 *  has a line (barks.ts's wasBarked), and whether a Trial is under way at the ground (it holds the story) */
export interface CampaignDeps {
  player: { readonly x: number; readonly z: number };
  voice: {
    readonly speaking: boolean;
    readonly voiceLine: string | null;
    playVoice: (name: ChallengeLine, volume: number, onEnd?: () => void, onStart?: () => void, onFail?: () => void) => void;
  };
  heard: (line: BarkLine) => boolean;
  trialRunning: (ground: string) => boolean;
}

/** the line being said: which ground, at which beat, whether it has been asked for, and whether it cannot be had */
export const campaignRun = { ground: null as string | null, beat: -1, asked: false, failed: false };

/** the volume the campaign's lines are said at — DialoguePanel's */
const VOLUME = 0.9;

/** the beat the ground's challenge is at, while it runs there (null otherwise) */
function cursorAt(destination: string | null, campaign: Progress): number | null {
  return campaignRunning(destination, campaign) ? campaign[destination!] ?? 0 : null;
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
    return st.buildings.some((b) => b.world === ground && b.type === t.build && isBuilt(b)
      && (!t.site || onSite(t.site, ground, b.x, b.z)));
  }
  // G-12b · a piece set down (settleCart: its stored place is where it was let go; while pushed it is still where it
  // was taken up) on its site, up on the raised piece the site is on
  if ('place' in t) {
    return st.buildings.some((b) => b.world === ground && b.type === t.place && isBuilt(b)
      && cartState.pushingId !== b.id && cartState.hitchedId !== b.id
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
  return false; // a gate: worked through campaignGateWorked, from the E prompt campaignGateTarget offers
}

/** One frame of the challenge at the ground the player stands on (nothing anywhere else, or once it is done). */
export function tickCampaign(st: CampaignSnapshot, deps: CampaignDeps): void {
  const ground = st.destination;
  const at = cursorAt(ground, st.campaign);
  if (at === null || deps.trialRunning(ground!)) {
    campaignRun.ground = null;
    return;
  }
  const beat = CAMPAIGN_BEATS[ground!][at];
  if ('wait' in beat) {
    if (met(beat.wait, ground!, st, deps)) st.advanceCampaign(ground!, at);
    return;
  }
  if (campaignRun.ground !== ground || campaignRun.beat !== at) Object.assign(campaignRun, { ground, beat: at, asked: false, failed: false });
  if (!campaignRun.asked) {
    if (isBarkLine(beat.line) && deps.heard(beat.line)) {
      st.advanceCampaign(ground!, at);
      return;
    }
    if (deps.voice.speaking) return;
    Object.assign(campaignRun, { asked: true, failed: false });
    deps.voice.playVoice(beat.line, VOLUME, () => st.advanceCampaign(ground!, at), undefined, () => {
      if (campaignRun.ground === ground && campaignRun.beat === at) campaignRun.failed = true;
    });
    return;
  }
  // asked for, and no longer on the channel: spoken (onEnd has moved it on already), cut — once begun or while it
  // loads (asked for again) — or not to be had, missing or muted (passed)
  if (deps.voice.voiceLine === beat.line) return;
  if (campaignRun.failed) st.advanceCampaign(ground!, at);
  else campaignRun.asked = false;
}

/** the step the ground's challenge is at, while it runs there */
function stepAt(destination: string | null, campaign: Progress) {
  const at = cursorAt(destination, campaign);
  return at === null ? null : CAMPAIGN[destination!].steps[CAMPAIGN_BEATS[destination!][at].step];
}

/** what the HUD shows while the challenge runs: its name and the step's objective */
export function campaignObjective(destination: string | null, campaign: Progress): { name: string; objective: string } | null {
  const step = stepAt(destination, campaign);
  return step ? { name: CAMPAIGN[destination!].name, objective: step.objective } : null;
}

/** whether the challenge has this conversation: its step waits on speaking to him, or is saying what he is met with.
 *  DialoguePanel then says nothing of its own — no greeting, and his lore waits for a later meeting — so the
 *  challenge's lines are not talked over, nor cut by a Continue. Not while a Trial holds the story: the challenge takes
 *  no conversation then, so the panel speaks as it always does. */
export function campaignClaims(npcId: string, destination: string | null, campaign: Progress): boolean {
  const t = stepAt(destination, campaign)?.trigger;
  return !!t && 'talk' in t && t.talk === npcId && !trialRunning(destination!);
}

/** the site the step under way marks for a piece to be built or set down on (world metres), while the challenge
 *  runs at the ground and no Trial holds it — the ring ChallengeRunner.tsx draws there — and which piece, for what */
export interface CampaignMark { trigger: 'build' | 'place'; type: string; x: number; z: number; r: number }

export function campaignMark(destination: string | null, campaign: Progress): CampaignMark | null {
  const at = cursorAt(destination, campaign);
  if (at === null || trialRunning(destination!)) return null;
  const beat = CAMPAIGN_BEATS[destination!][at];
  if (!('wait' in beat)) return null;
  const w = beat.wait;
  const marked = 'build' in w && w.site ? { trigger: 'build' as const, type: w.build, site: w.site }
    : 'place' in w ? { trigger: 'place' as const, type: w.place, site: w.site } : null;
  if (!marked) return null;
  const { origin } = WORLD_DESTINATION_BY_ID[destination!];
  return { trigger: marked.trigger, type: marked.type, x: origin.x + marked.site.x, z: origin.z + marked.site.z, r: marked.site.r };
}

/** the site the challenge waits on a `type` being built at, while it does — where evalPlacement lets that piece stand
 *  wherever the ground's claim is, so a player who claimed elsewhere on the ground before is not barred from it */
export function campaignBuildSite(destination: string | null, campaign: Progress, type: string): CampaignMark | null {
  const mark = campaignMark(destination, campaign);
  return mark && mark.trigger === 'build' && mark.type === type ? mark : null;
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

/** G-13 · the engines the ground's challenge stands there that do not stand there yet (none of their type is the
 *  ground's: one blown apart is stood again), while it runs and no Trial holds it — in world metres, for the store's
 *  standPieces */
export function campaignEnginesToStand(destination: string | null, campaign: Progress, buildings: readonly PlacedBuilding[]): CampaignEngine[] {
  const engines = cursorAt(destination, campaign) === null ? undefined : CAMPAIGN[destination!].engines;
  if (!engines || trialRunning(destination!)) return [];
  const { origin } = WORLD_DESTINATION_BY_ID[destination!];
  return engines
    .filter((e) => !buildings.some((b) => b.world === destination && b.type === e.type))
    .map((e) => ({ ...e, x: origin.x + e.x, z: origin.z + e.z }));
}

const GATE_LABEL: Record<GateName, string> = { drawbridge: 'Open the drawbridge', portcullis: 'Raise the portcullis' };

/** the prompt at the ground's gates while its challenge runs, to a player within reach of where its script works
 *  them: the gate it waits on, to be held open; or, while it waits on anything else — or a Trial under way holds the
 *  story, gates and all — the gates named and not to be worked. For else E there is the ground's instant "Return
 *  Home", which a hold on the drawbridge cut short (as a Trial starts) runs straight into while E is still down
 *  (holdToAct.ts keeps only a completed hold from firing an instant act). */
export function campaignGateTarget(destination: string | null, campaign: Progress, x: number, z: number): Target | null {
  const at = cursorAt(destination, campaign);
  const gates = at === null ? undefined : CAMPAIGN[destination!].gates;
  if (!gates) return null;
  const { origin } = WORLD_DESTINATION_BY_ID[destination!];
  if (Math.hypot(x - (origin.x + gates.x), z - (origin.z + gates.z)) >= gates.r) return null;
  const beat = CAMPAIGN_BEATS[destination!][at!];
  if ('wait' in beat && 'act' in beat.wait && !trialRunning(destination!)) {
    return { id: beat.wait.act, kind: 'campaign_gate', duration: 1.2, actionable: true, label: GATE_LABEL[beat.wait.act] };
  }
  return { id: 'castle_gate', kind: 'campaign_gate', duration: 1.2, actionable: false, label: 'The castle gate' };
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
