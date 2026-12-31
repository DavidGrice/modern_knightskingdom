import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MANIFEST from '@/game/data/assetManifest.json';
import { audio } from '@/lib/audio';
import { isBark } from '@/lib/audioCatalog';
import { useGameStore } from './store/gameStore';
import { barked, resetBarks, wasBarked } from './barks';
import { subtitleOf } from './subtitles';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { NPC_BY_ID, castIn, isNpcPresent } from './data/npcs';
import {
  CAMPAIGN, CAMPAIGN_BEATS, CAMPAIGN_TEXT, CUT_LINES, campaignDone, campaignRunning, destinationOpen, isBarkLine, lockReason,
} from './data/campaign';
import {
  campaignClaims, campaignGateTarget, campaignGateWorked, campaignObjective, campaignRun, tickCampaign, type CampaignDeps,
} from './campaign';
import { BUILD_CHALLENGE_ID, buildChallengeState } from './buildChallenge';
import { defendChallengeState, gatherChallengeState, joustChallengeState } from './challengeModes';
import { TRIALS, startTrial, trialOf, trialRunning } from './trials';
import type { CharacterConfig, SaveGame } from './types';

// G-12a · Richard's Challenge I: the script, its runner, its saved progress, the court it stands at its ground, the
// lock on the later grounds, and the Trials.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const GROUND = 'challenge-1';
const SCRIPT = CAMPAIGN[GROUND];
const BEATS = CAMPAIGN_BEATS[GROUND];
const ORIGIN = WORLD_DESTINATION_BY_ID[GROUND].origin;
const VOICE = new Map(MANIFEST.voices.map((v) => [v.id, v]));
const C1 = MANIFEST.voices.filter((v) => v.id.startsWith('c1')).map((v) => v.id);
const SCRIPT_LINES = SCRIPT.steps.flatMap((s) => s.lines);
const CUT1 = Object.keys(CUT_LINES).filter((l) => l.startsWith('c1'));
const ALL_QUESTS = ['knights_arms', 'squires_errand', 'forge_ahead', 'cozy_beginnings'];
const DAY = 0.45, NIGHT = 0.95;

/** a stand-in voice channel: what was asked for, in order; the line on it begins at once (its onStart) and stays until
 *  `finish` (spoken to its end: its onEnd) or `cut` (a stop: no onEnd) — but a line in `missing` never begins and is
 *  said to have failed (its onFail), and one in `slow` is on the channel loading until `begin` (a cut meanwhile: never
 *  begun, and not failed) */
function channel() {
  const said: string[] = [];
  const missing = new Set<string>();
  const slow = new Set<string>();
  let onEnd: (() => void) | undefined;
  let onBegin: (() => void) | undefined;
  const voice = {
    speaking: false,
    voiceLine: null as string | null,
    missing,
    slow,
    playVoice: (name: string, _volume: number, end?: () => void, start?: () => void, fail?: () => void) => {
      said.push(name);
      if (missing.has(name)) {
        fail?.();
        return;
      }
      Object.assign(voice, { speaking: true, voiceLine: name });
      onEnd = end;
      onBegin = start;
      if (!slow.has(name)) voice.begin();
    },
    begin: () => { const start = onBegin; onBegin = undefined; start?.(); },
    finish: () => { const end = onEnd; onEnd = undefined; Object.assign(voice, { speaking: false, voiceLine: null }); end?.(); },
    cut: () => { onEnd = onBegin = undefined; Object.assign(voice, { speaking: false, voiceLine: null }); },
  };
  return { said, voice };
}

function setup() {
  const { said, voice } = channel();
  const player = { x: ORIGIN.x, z: ORIGIN.z - 87.5 };
  const trial = { running: false };
  const deps: CampaignDeps = { player, voice, heard: wasBarked, trialRunning: () => trial.running };
  const frame = () => tickCampaign(game(), deps);
  return { said, voice, player, deps, frame, trial };
}

const at = () => game().campaign[GROUND] ?? 0;

/** does what the beat the challenge waits on asks: walks there, opens the dialogue, works the gate */
function satisfy(t: ReturnType<typeof setup>) {
  const beat = BEATS[at()];
  if (!('wait' in beat)) throw new Error('not waiting');
  const w = beat.wait;
  if ('reach' in w) Object.assign(t.player, { x: ORIGIN.x + w.reach.x, z: ORIGIN.z + w.reach.z });
  else if ('talk' in w) useGameStore.setState({ panel: 'dialogue', dialogueNpc: w.talk });
  else if ('act' in w) {
    const g = SCRIPT.gates![w.act];
    Object.assign(t.player, { x: ORIGIN.x + g.x, z: ORIGIN.z + g.z });
    const target = campaignGateTarget(game().destination, game().campaign, t.player.x, t.player.z);
    expect(target).toMatchObject({ id: w.act, kind: 'campaign_gate', actionable: true });
    campaignGateWorked(game(), target!.id, () => {});
  }
}

/** plays the whole challenge through, each line spoken to its end; returns the lines said */
function playThrough(t: ReturnType<typeof setup>) {
  for (let guard = 0; guard < 500 && !campaignDone(GROUND, game().campaign); guard++) {
    t.frame();
    if (campaignDone(GROUND, game().campaign)) break;
    const beat = BEATS[at()];
    if ('wait' in beat) satisfy(t);
    else if (t.voice.voiceLine) t.voice.finish();
  }
  return t.said;
}

beforeEach(() => {
  resetBarks();
  game().newGame(HERO);
  useGameStore.setState({ destination: GROUND });
  Object.assign(campaignRun, { ground: null, beat: -1, asked: false, failed: false });
});
afterEach(() => { vi.restoreAllMocks(); audio.barksMuted = false; });

describe('the script', () => {
  it('every line is a G-12a line of the manifest, or one of G-09\'s three of Cedric\'s at his camp', () => {
    for (const l of SCRIPT_LINES) {
      const v = VOICE.get(l);
      expect(v, l).toBeDefined();
      if (isBarkLine(l)) expect([l, v!.owner, v!.use]).toEqual([l, 'G-09', 'bark']);
      else expect([l, v!.owner, v!.use]).toEqual([l, 'G-12a', 'campaign']);
    }
    expect(SCRIPT_LINES.filter(isBarkLine)).toEqual(['c1s03t1a', 'c1s03t1b', 'c1s03t1c']);
  });

  it('says no line of another challenge, and every line of its own but the cut ones — each once', () => {
    expect(SCRIPT_LINES.every((l) => l.startsWith('c1s'))).toBe(true);
    expect(new Set(SCRIPT_LINES).size).toBe(SCRIPT_LINES.length);
    expect(SCRIPT_LINES.filter((l) => l in CUT_LINES)).toEqual([]);
    expect([...SCRIPT_LINES, ...CUT1].sort()).toEqual([...C1].sort());
    // and the 40 lines the manifest gives G-12a are exactly the cut ones and the script's own
    expect(MANIFEST.voices.filter((v) => v.owner === 'G-12a').map((v) => v.id).sort())
      .toEqual([...SCRIPT_LINES.filter((l) => !isBarkLine(l)), ...CUT1].sort());
  });

  it('each line\'s subtitle is its transcript, its white space made single and its ends trimmed, by its step\'s speaker', () => {
    for (const step of SCRIPT.steps) {
      for (const l of step.lines) {
        const text = VOICE.get(l)!.text;
        const want = text === null ? null : text.replace(/\s+/g, ' ').trim();
        if (!isBarkLine(l)) expect(CAMPAIGN_TEXT[l], l).toBe(want);
        expect(subtitleOf(l), l).toEqual(want ? { speaker: step.speaker, text: want } : null);
      }
    }
    expect(subtitleOf('c1s03t2c')).toBeNull(); // its transcript is empty
  });

  it('no line of the script is a bark, so \'mute barks\' leaves every one of them be (but G-09\'s three)', () => {
    for (const l of SCRIPT_LINES) expect(isBark(l), l).toBe(isBarkLine(l));
  });
});

describe('the runner', () => {
  it('waits on each objective\'s event, says each line in order once the channel is quiet, and saves how far it is', () => {
    const t = setup();
    expect(campaignObjective(GROUND, game().campaign)).toEqual({ name: 'Challenge I', objective: 'Listen to Richard the Strong' });
    t.frame();
    expect(t.said).toEqual(['c1s01t1a']);
    t.frame();
    expect(t.said).toEqual(['c1s01t1a']); // still being said
    t.voice.finish();
    expect(at()).toBe(0); // G-14b: done in the game's own next frame, not from the voice channel, which a pause does not stop
    t.frame();
    expect(at()).toBe(1);
    expect(game().dirty).toBe(true);
    // a line waits for the channel: a bark on it holds the next one back
    t.voice.speaking = true;
    t.voice.voiceLine = 'greeting_king';
    t.frame();
    expect(t.said).toEqual(['c1s01t1a']);
    t.voice.cut();
    for (let i = 0; i < 3; i++) { t.frame(); t.voice.finish(); t.frame(); }
    expect(t.said).toEqual(['c1s01t1a', 'c1s01t1b', 'c1s01t2a', 'c1s01t2c']);
    // the crossroads: nothing until the player is there
    for (let i = 0; i < 5; i++) t.frame();
    expect(at()).toBe(4);
    expect(campaignObjective(GROUND, game().campaign)?.objective).toMatch(/crossroads/);
    Object.assign(t.player, { x: ORIGIN.x, z: ORIGIN.z - 30 });
    t.frame();
    expect(at()).toBe(5);
    t.frame();
    expect(t.said.at(-1)).toBe('c1s01t4a');
    // the save holds it
    expect(game().toSave().campaign).toEqual({ [GROUND]: 5 });
    // a beat moves on only from where it is: a word from a beat already done (a late line's end) moves nothing
    game().advanceCampaign(GROUND, 2);
    expect(at()).toBe(5);
  });

  it('plays the whole challenge through: every line of the script in order, then it is done, and says so', () => {
    const notify = vi.spyOn(game(), 'notify');
    useGameStore.setState({ notify });
    const said = playThrough(setup());
    expect(said).toEqual(SCRIPT_LINES);
    expect(campaignDone(GROUND, game().campaign)).toBe(true);
    expect(campaignRunning(GROUND, game().campaign)).toBe(false);
    expect(notify).toHaveBeenCalledWith('Challenge I complete! Challenge Ground II is open to you.', true);
    expect(campaignObjective(GROUND, game().campaign)).toBeNull();
  });

  it('a gate is worked only from where its script says, only the gate it waits on, and only then', () => {
    const t = setup();
    const g = SCRIPT.gates!.drawbridge;
    const drawbridge = BEATS.findIndex((b) => 'wait' in b && 'act' in b.wait && b.wait.act === 'drawbridge');
    useGameStore.setState({ campaign: { [GROUND]: drawbridge } });
    expect(campaignGateTarget(GROUND, game().campaign, ORIGIN.x + g.x, ORIGIN.z + g.z - g.r - 0.5)).toBeNull();
    // (from before the gate the bridge is not to be worked: there the gate is named)
    const up = SCRIPT.gates!.portcullis;
    expect(campaignGateTarget(GROUND, game().campaign, ORIGIN.x + up.x, ORIGIN.z + up.z)).toMatchObject({ id: 'castle_gate', actionable: false });
    expect(campaignGateTarget(GROUND, game().campaign, ORIGIN.x + g.x, ORIGIN.z + g.z)?.label).toBe('Open the drawbridge');
    const played: string[] = [];
    campaignGateWorked(game(), 'portcullis', (s) => played.push(s));
    expect([at(), played]).toEqual([drawbridge, []]);
    campaignGateWorked(game(), 'drawbridge', (s) => played.push(s));
    expect([at(), played]).toEqual([drawbridge + 1, ['drawbridge']]);
    // not waiting on a gate now: the gates named, not to be worked (and not E's instant Return home, which a hold just
    // done would run into) — and nothing done
    expect(campaignGateTarget(GROUND, game().campaign, ORIGIN.x + g.x, ORIGIN.z + g.z))
      .toMatchObject({ kind: 'campaign_gate', actionable: false, duration: 1.2 });
    expect(campaignGateTarget(GROUND, { [GROUND]: BEATS.length }, ORIGIN.x + g.x, ORIGIN.z + g.z)).toBeNull();
    campaignGateWorked(game(), 'drawbridge', (s) => played.push(s));
    expect(at()).toBe(drawbridge + 1);
    t.frame();
    expect(t.said).toEqual(['c1s05t4a']);
  });

  it('a Trial under way holds the gates too: they are named, not to be worked (nor E\'s instant Return home), and working one does nothing', () => {
    const g = SCRIPT.gates!.drawbridge;
    const drawbridge = BEATS.findIndex((b) => 'wait' in b && 'act' in b.wait && b.wait.act === 'drawbridge');
    useGameStore.setState({ campaign: { [GROUND]: drawbridge } });
    const x = ORIGIN.x + g.x, z = ORIGIN.z + g.z;
    const played: string[] = [];
    buildChallengeState.active = true; // the Build Race: Challenge I's Trial
    try {
      expect(trialRunning(GROUND)).toBe(true);
      expect(campaignGateTarget(GROUND, game().campaign, x, z)).toMatchObject({ id: 'castle_gate', kind: 'campaign_gate', actionable: false });
      campaignGateWorked(game(), 'drawbridge', (s) => played.push(s));
      expect([at(), played]).toEqual([drawbridge, []]);
    } finally {
      buildChallengeState.active = false;
    }
    expect(campaignGateTarget(GROUND, game().campaign, x, z)?.label).toBe('Open the drawbridge');
    campaignGateWorked(game(), 'drawbridge', (s) => played.push(s));
    expect([at(), played]).toEqual([drawbridge + 1, ['drawbridge']]);
  });

  it('a line cut once begun is said again; one that never begins is passed; one of G-09\'s heard this session is left out', () => {
    const t = setup();
    t.frame();
    t.voice.cut(); // a court bump's line, or a greeting, cut it
    t.frame();
    t.frame();
    expect([at(), t.said]).toEqual([0, ['c1s01t1a', 'c1s01t1a']]);
    t.voice.finish();
    t.frame();
    expect(at()).toBe(1);
    t.voice.missing.add('c1s01t1b'); // its file is not there
    t.frame();
    t.frame();
    expect([at(), t.said.at(-1)]).toEqual([2, 'c1s01t1b']);
    t.frame();
    expect(t.said.at(-1)).toBe('c1s01t2a');
    t.voice.finish();
    t.said.length = 0;
    barked.add('c1s03t1b');
    const cedric = BEATS.findIndex((b) => 'line' in b && b.line === 'c1s03t1a');
    useGameStore.setState({ campaign: { [GROUND]: cedric } });
    for (let i = 0; i < 8; i++) { t.frame(); if (t.voice.voiceLine) t.voice.finish(); }
    expect(t.said).toEqual(['c1s03t1a', 'c1s03t1c']);
  });

  it("a line cut while it is still loading — a bump's line, a dialogue closed — is asked for again, never passed", () => {
    const t = setup();
    t.voice.slow.add('c1s01t1a');
    t.frame(); // asked for: on the channel, loading
    t.voice.cut();
    t.frame();
    expect([at(), t.said]).toEqual([0, ['c1s01t1a']]);
    t.frame(); // the channel quiet: asked for again
    expect([at(), t.said]).toEqual([0, ['c1s01t1a', 'c1s01t1a']]);
    t.voice.begin();
    t.voice.finish();
    t.frame();
    expect(at()).toBe(1);
  });

  it('nothing anywhere else, and a Trial under way holds the story', () => {
    const t = setup();
    useGameStore.setState({ destination: 'template-09' }); // G-14b: no ground of a challenge's (VI has one now)
    t.frame();
    useGameStore.setState({ destination: null });
    t.frame();
    useGameStore.setState({ destination: GROUND });
    t.trial.running = true;
    t.frame();
    expect(t.said).toEqual([]);
    t.trial.running = false;
    t.frame();
    expect(t.said).toEqual(['c1s01t1a']);
  });

  it('leaving mid-line holds it; back on the ground the line is said again, from its start', () => {
    const t = setup();
    t.frame();
    t.voice.finish();
    t.frame();
    t.frame();
    expect(t.said).toEqual(['c1s01t1a', 'c1s01t1b']);
    useGameStore.setState({ destination: null }); // the store's subscription stops the voice
    t.voice.cut();
    t.frame();
    expect(at()).toBe(1);
    useGameStore.setState({ destination: GROUND });
    t.frame();
    expect(t.said).toEqual(['c1s01t1a', 'c1s01t1b', 'c1s01t1b']);
  });

  it('it claims the conversations its step waits on (what CourtTalk reads to say nothing of its own) — none while a Trial holds the story', () => {
    const talk = BEATS.findIndex((b) => 'wait' in b && 'talk' in b.wait && b.wait.talk === 'king');
    useGameStore.setState({ campaign: { [GROUND]: talk } });
    expect(campaignClaims('king', GROUND, game().campaign)).toBe(true);
    expect(campaignClaims('queen', GROUND, game().campaign)).toBe(false);
    expect(campaignClaims('king', 'template-01', game().campaign)).toBe(false);
    buildChallengeState.active = true; // the Build Race: the challenge takes no conversation, the panel greets as ever
    try {
      expect(campaignClaims('king', GROUND, game().campaign)).toBe(false);
    } finally {
      buildChallengeState.active = false;
    }
    useGameStore.setState({ campaign: { [GROUND]: talk + 2 } }); // saying his lines: still his
    expect(campaignClaims('king', GROUND, game().campaign)).toBe(true);
    useGameStore.setState({ campaign: { [GROUND]: talk + 4 } });
    expect(campaignClaims('king', GROUND, game().campaign)).toBe(false);
  });

  it('a step that waits on speaking to the King waits on him, not on another', () => {
    const t = setup();
    const talk = BEATS.findIndex((b) => 'wait' in b && 'talk' in b.wait && b.wait.talk === 'king');
    useGameStore.setState({ campaign: { [GROUND]: talk }, panel: 'dialogue', dialogueNpc: 'queen' });
    t.frame();
    expect(at()).toBe(talk);
    useGameStore.setState({ dialogueNpc: 'king' });
    t.frame();
    t.frame();
    expect([at(), t.said]).toEqual([talk + 1, ['c1s04t2a']]);
  });
});

/** a stand-in Web Audio, as lib/audio.test.ts's. The audio manager is one instance, which keeps the context it made
 *  first and the sounds it has decoded: so one stand-in for the file, its record emptied before each test (and the
 *  script with no voice file at all is campaign.novoice.test.ts's, in a module of its own). */
const web = { started: [] as string[], sources: [] as { onended: null | (() => void) }[] };
class FakeContext {
  state = 'running';
  destination = {};
  resume() { return Promise.resolve(); }
  createGain() { return { gain: { value: 1 }, connect: (n: unknown) => n }; }
  createBufferSource() {
    const src = {
      buffer: null as { url: string } | null, loop: false, playbackRate: { value: 1 }, onended: null as null | (() => void),
      connect: (n: unknown) => n, start: () => { web.started.push(src.buffer!.url); web.sources.push(src); }, stop: () => {},
    };
    return src;
  }
  decodeAudioData(ab: { url: string }) { return Promise.resolve({ url: ab.url, duration: 2 }); }
}
const settle = async () => { for (let k = 0; k < 10; k++) await Promise.resolve(); };

describe('on the real voice channel', () => {
  beforeEach(() => {
    Object.assign(web, { started: [], sources: [] });
    vi.stubGlobal('window', {});
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('fetch', (url: string) => Promise.resolve({ ok: true, status: 200, arrayBuffer: () => Promise.resolve({ url }) }));
  });
  afterEach(() => { audio.stopVoice(); vi.unstubAllGlobals(); });

  it('a line whose load is overtaken (a dialogue closed while it loads) is asked for again, and said', async () => {
    const answers: (() => void)[] = [];
    const answer = () => answers.splice(0).forEach((ok) => ok());
    vi.stubGlobal('fetch', (url: string) => new Promise((ok) => {
      answers.push(() => ok({ ok: true, status: 200, arrayBuffer: () => Promise.resolve({ url }) }));
    }));
    const t = setup();
    const deps: CampaignDeps = { ...t.deps, voice: audio };
    tickCampaign(game(), deps);
    expect(audio.voiceLine).toBe('c1s01t1a'); // loading
    audio.stopVoice(); // CourtTalk's close
    answer(); // the overtaken load comes in before the runner's next frame: not spoken, and not failed
    await settle();
    expect(web.started).toEqual([]);
    tickCampaign(game(), deps);
    tickCampaign(game(), deps); // the channel quiet: asked for again, and said (decoded now)
    expect(at()).toBe(0);
    expect(web.started).toEqual(['/assets/sounds/voice/c1s01t1a.wav']);
    web.sources.at(-1)!.onended!();
    tickCampaign(game(), deps);
    expect(at()).toBe(1);
  });

  it("'mute barks' does not silence a campaign line (it does G-09's, which the script then leaves out)", async () => {
    audio.barksMuted = true;
    const t = setup();
    const deps: CampaignDeps = { ...t.deps, voice: audio };
    tickCampaign(game(), deps);
    await settle();
    expect(web.started).toEqual(['/assets/sounds/voice/c1s01t1a.wav']);
    web.sources.at(-1)!.onended!(); // spoken to its end
    tickCampaign(game(), deps);
    expect(at()).toBe(1);
    // Cedric's three, under 'mute barks': not said, and the script goes on past them
    const cedric = BEATS.findIndex((b) => 'line' in b && b.line === 'c1s03t1a');
    useGameStore.setState({ campaign: { [GROUND]: cedric } });
    for (let i = 0; i < 6; i++) { tickCampaign(game(), deps); await settle(); }
    expect(web.started.filter((u) => u.includes('c1s03t1'))).toEqual([]);
    expect(BEATS[at()]).toMatchObject({ wait: { reach: expect.anything() } });
  });

  it('no cut line is ever played, all the way through', async () => {
    const t = setup();
    const deps: CampaignDeps = { ...t.deps, voice: audio };
    for (let guard = 0; guard < 400 && !campaignDone(GROUND, game().campaign); guard++) {
      tickCampaign(game(), deps);
      await settle();
      if (campaignDone(GROUND, game().campaign)) break;
      if ('wait' in BEATS[at()]) satisfy(t);
      else if (audio.voiceLine) web.sources.at(-1)?.onended?.();
    }
    const said = web.started.map((u) => u.split('/').pop()!.replace('.wav', ''));
    expect(said).toEqual(SCRIPT_LINES);
    expect(said.filter((l) => l in CUT_LINES)).toEqual([]);
  });
});

describe('a save loaded mid-challenge', () => {
  it('loads at home with the court in its own places, and on the ground resumes at the line it was saying, said again', () => {
    const t = setup();
    const line = BEATS.findIndex((b) => 'line' in b && b.line === 'c1s04t2b');
    useGameStore.setState({ campaign: { [GROUND]: line }, completedQuests: ALL_QUESTS });
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    expect(save.campaign).toEqual({ [GROUND]: line });
    game().newGame(HERO);
    expect(game().campaign).toEqual({});
    game().loadFromSave(save);
    expect([game().destination, game().campaign]).toEqual([null, { [GROUND]: line }]);
    expect(castIn(null, game().completedQuests, game().campaign).some((n) => n.id === 'king')).toBe(false);
    expect(castIn('template-01', game().completedQuests, game().campaign).find((n) => n.id === 'king')).toBe(NPC_BY_ID.king);
    game().travelTo(GROUND);
    expect(castIn(GROUND, game().completedQuests, game().campaign).find((n) => n.id === 'king')?.world).toBe(GROUND);
    t.frame();
    expect(t.said).toEqual(['c1s04t2b']);
  });

  it('a save from before the challenge (no campaign field) starts it afresh', () => {
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    delete save.campaign;
    game().loadFromSave(save);
    expect(game().campaign).toEqual({});
  });
});

describe('the court at the ground', () => {
  const stands = Object.entries(SCRIPT.cast);

  it('while Challenge I runs there, Leo, the Queen, John and Richard stand at the ground — one each, by day and by night, revealed or not', () => {
    expect(stands.map(([id]) => id).sort()).toEqual(['john', 'king', 'queen', 'richard']);
    for (const quests of [[], ALL_QUESTS]) {
      const here = castIn(GROUND, quests, {});
      for (const [id, s] of stands) {
        const mine = here.filter((n) => n.id === id);
        expect(mine.length, id).toBe(1);
        expect([mine[0].world, mine[0].x, mine[0].z, mine[0].yaw]).toEqual([GROUND, ORIGIN.x + s.x, ORIGIN.z + s.z, s.yaw]);
        expect([isNpcPresent(mine[0], quests, DAY), isNpcPresent(mine[0], quests, NIGHT)], id).toEqual([true, true]);
        // the same def every time: what keys on it sees no change
        expect(castIn(GROUND, quests, {}).find((n) => n.id === id)).toBe(mine[0]);
      }
    }
    // the same members, the rest of the moved copy as they are
    const king = castIn(GROUND, [], {}).find((n) => n.id === 'king')!;
    expect({ ...king, world: NPC_BY_ID.king.world, x: NPC_BY_ID.king.x, z: NPC_BY_ID.king.z, yaw: NPC_BY_ID.king.yaw })
      .toEqual({ ...NPC_BY_ID.king, revealAfterQuest: undefined, courtHours: undefined });
  });

  it('are not at home meanwhile — and the override clears when it is done, when the player leaves, and on a load', () => {
    const notHere = (dest: string | null, campaign: Record<string, number>) => castIn(dest, ALL_QUESTS, campaign).map((n) => n.id);
    // the player away: everyone at his own place, the ground empty
    expect(notHere(GROUND, { [GROUND]: BEATS.length })).toEqual([]);
    expect(notHere('template-01', { [GROUND]: 3 })).toEqual(['king', 'queen', 'john']);
    expect(notHere('template-02', { [GROUND]: 3 })).toContain('richard');
    expect(notHere(null, { [GROUND]: 3 })).toEqual(notHere(null, {}));
    // a fresh game, a done challenge, every other destination: as before (presence.test.ts's golden)
    for (const dest of [null, 'template-01', 'template-02', 'template-06', 'challenge-2']) {
      expect(castIn(dest, ALL_QUESTS, { [GROUND]: BEATS.length })).toEqual(castIn(dest, ALL_QUESTS, {}).filter(() => dest !== GROUND));
    }
  });
});

describe('a later ground needs the one before it (`requires`)', () => {
  it('a fresh game: I open, II-VI locked, each saying what opens it', () => {
    const open = (id: string) => destinationOpen(id, game().visitedWorlds, game().campaign);
    expect(['challenge-1', 'challenge-2', 'challenge-3', 'challenge-4', 'challenge-5', 'challenge-6'].map(open))
      .toEqual([true, false, false, false, false, false]);
    expect(lockReason('challenge-2')).toBe("It opens once you finish Richard's Challenge I at Challenge Ground I.");
    expect(lockReason('challenge-3')).toBe("It opens once you finish Richard's Challenge II at Challenge Ground II."); // G-12b
    expect(lockReason('challenge-5')).toBe("It opens once you finish Richard's Challenge IV at Challenge Ground IV."); // G-13
    expect(lockReason('challenge-6')).toBe("It opens once you finish Richard's Challenge V at Challenge Ground V."); // G-14a
    expect(open('template-01')).toBe(true);
    // and travel refuses it, saying why
    const notify = vi.spyOn(game(), 'notify');
    useGameStore.setState({ notify, destination: null });
    game().travelTo('challenge-4');
    expect(game().destination).toBeNull();
    expect(notify).toHaveBeenCalledWith(`Challenge Ground IV is not open to you yet. ${lockReason('challenge-4')}`);
  });

  it('Challenge I done opens II; a scripted ground been to opens nothing more', () => {
    useGameStore.setState({ campaign: { [GROUND]: BEATS.length }, destination: null });
    expect(destinationOpen('challenge-2', game().visitedWorlds, game().campaign)).toBe(true);
    expect(destinationOpen('challenge-3', game().visitedWorlds, game().campaign)).toBe(false);
    game().travelTo('challenge-2');
    expect(game().destination).toBe('challenge-2');
    // G-12b · II scripted: been to is no longer enough for III (campaign23.test.ts) — G-13: nor for V, IV scripted
    // (campaign4.test.ts) — G-14a: nor for VI, V scripted (campaign5.test.ts)
    expect(destinationOpen('challenge-3', game().visitedWorlds, game().campaign)).toBe(false);
    expect(destinationOpen('challenge-5', ['challenge-4'], game().campaign)).toBe(false);
    expect(destinationOpen('challenge-6', ['challenge-5'], game().campaign)).toBe(false);
  });

  it('the grandfather rule: a save from before the lock that has been to Challenge Ground IV goes on going there', () => {
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    delete save.campaign;
    save.visitedWorlds = ['template-01', 'challenge-4'];
    game().loadFromSave(save);
    const open = (id: string) => destinationOpen(id, game().visitedWorlds, game().campaign);
    // G-13 · V no longer: it opens once Challenge IV is done (campaign4.test.ts)
    expect(['challenge-1', 'challenge-2', 'challenge-3', 'challenge-4', 'challenge-5', 'challenge-6'].map(open))
      .toEqual([true, false, false, true, false, false]);
    game().travelTo('challenge-4');
    expect(game().destination).toBe('challenge-4');
    // progress at a ground keeps it open too
    expect(destinationOpen('challenge-2', [], { 'challenge-2': 0 })).toBe(true);
  });
});

describe('the Trials', () => {
  afterEach(() => {
    buildChallengeState.active = false;
    for (const s of [gatherChallengeState, defendChallengeState, joustChallengeState]) s.active = false;
  });

  it('each ground starts its own minigame, as its own button did, with the same words', () => {
    const grounds = ['challenge-1', 'challenge-2', 'challenge-3', 'challenge-4', 'challenge-5', 'challenge-6'];
    expect(grounds.map(trialOf)).toEqual(['build', 'gather', 'defend', 'joust', 'gather', 'defend']);
    expect([trialOf(null), trialOf('template-01')]).toEqual([null, null]);
    for (const g of grounds) {
      expect(trialRunning(g)).toBe(false);
      expect(startTrial(g)).toBe(TRIALS[trialOf(g)!].toast);
      expect(trialRunning(g), g).toBe(true);
      const state = g === BUILD_CHALLENGE_ID ? buildChallengeState
        : trialOf(g) === 'gather' ? gatherChallengeState : trialOf(g) === 'defend' ? defendChallengeState : joustChallengeState;
      expect(state.active).toBe(true);
      if ('destId' in state) expect(state.destId).toBe(g);
      state.active = false;
    }
    expect(TRIALS.build.toast).toBe('The bell rings! Place and build 6 pieces in 90 seconds.');
    expect(TRIALS.gather.toast).toBe('Go! Reach 6 markers in 75 seconds.');
    expect(TRIALS.defend.toast).toBe('The banner is up! Keep your foes away from it for 90 seconds.');
    expect(TRIALS.joust.toast).toBe('Go! The first ring stands gold beside the road, in the north. After it each of the 5 is gold for 8 seconds: the sooner you are through, the better.');
  });

  it('a Gather Race at one ground is not another\'s', () => {
    startTrial('challenge-2');
    expect([trialRunning('challenge-2'), trialRunning('challenge-5')]).toEqual([true, false]);
  });
});

