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
import { CAMPAIGN, CAMPAIGN_BEATS, campaignRunning, isBarkLine, type CampaignTrigger, type GateName } from './data/campaign';
import type { Target } from './interaction/types';
import { trialRunning } from './trials';
import { exposeDebug } from '@/lib/debugHooks';

type Progress = Readonly<Record<string, number>>;

/** what one frame of the challenge needs of the store */
export interface CampaignSnapshot {
  destination: string | null;
  campaign: Progress;
  panel: string;
  dialogueNpc: string | null;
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

function met(t: CampaignTrigger, ground: string, st: CampaignSnapshot, deps: CampaignDeps): boolean {
  if ('reach' in t) {
    const { origin } = WORLD_DESTINATION_BY_ID[ground];
    return Math.hypot(deps.player.x - (origin.x + t.reach.x), deps.player.z - (origin.z + t.reach.z)) < t.reach.r;
  }
  if ('talk' in t) return st.panel === 'dialogue' && st.dialogueNpc === t.talk;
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

const GATE_LABEL: Record<GateName, string> = { drawbridge: 'Open the drawbridge', portcullis: 'Raise the portcullis' };

/** the prompt at the ground's gates while its challenge runs, to a player within reach of where its script works
 *  them: the gate it waits on, to be held open; or, while it waits on anything else — or a Trial under way holds the
 *  story, gates and all — the gates named and not to be worked. For else E there is the ground's instant "Return
 *  Home", which a hold on the drawbridge (just done, or cut short as a Trial starts) runs straight into while E is
 *  still down (holdToAct.ts keeps a completed hold from firing only the same spot's next act). */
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
