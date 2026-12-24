import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import MANIFEST from '@/game/data/assetManifest.json';
import { audio } from '@/lib/audio';
import { SET_PLANS, setOwning } from '@/lib/setBuild';
import { useGameStore } from './store/gameStore';
import { useAppStore } from './store/appStore';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { BUILDABLES, BUILDABLE_BY_ID, buildableHere, isJail } from './data/buildables';
import { JAIL_PAINTED, JAIL_PLAN, JAIL_SET, JAIL_UNPAINTED } from './data/jailSet';
import { EYE_HEIGHT, INTERACT_RANGE, NPC_KING } from './data/world';
import { DEEDS } from './data/achievements';
import { RANKS } from './data/ranks';
import { castIn } from './data/npcs';
import { playerState, resetPlayerState } from './playerState';
import { mountedRegion, mountedRoot } from './templateGround';
import {
  CAMPAIGN, CAMPAIGN_BEATS, CAMPAIGN_TEXT, CUT_LINES, JAIL_UNLOCK, PLAYER_JAIL, campaignDone, destinationOpen, givenBy, isBarkLine,
  lockReason,
} from './data/campaign';
import {
  campaignBenchTarget, campaignGift, campaignJail, campaignMarch, campaignMark, campaignModel, campaignObjective, campaignPaints,
  campaignRun, placingCost, tickCampaign, type CampaignDeps,
} from './campaign';
import { MARCH_SECONDS, clearMarch, jailDoor, marchAt, marchState, stepMarch } from './campaignMarch';
import { barked, resetBarks, wasBarked } from './barks';
import { subtitleOf } from './subtitles';
import { findTarget } from './interaction/findTarget';
import { holdToAct, type HoldCtx } from './interaction/holdToAct';
import { standBeforeKing } from './playerPhysics/locomotion';
import { defendChallengeState, isDefendChallenge } from './challengeModes';
import { TRIALS, startTrial, trialOf, trialRunning } from './trials';
import BuildBar, { pieceLock } from '@/components/hud/BuildBar';
import HUD from '@/components/hud/HUD';
import PaintJailPanel from '@/components/hud/PaintJailPanel';
import { placeCamera } from '@/components/fps/cameraRig';
import { agentManager } from '@/ai/core/AgentManager';
import { resetCompanionAgentSync, syncCompanionAgent } from '@/ai/sync/companionSync';
import { COMPANION_ID } from './data/companion';
import type { CharacterConfig, PlacedBuilding, SaveGame } from './types';

// G-14b · Richard's Challenge VI and the Knighthood. The goldens first: the three ranks' ceremonies, what a rank crossed
// sets off, the deeds, the jails in the Build Bar, Challenge V's jail beat by beat, VI's Trial, its lines' owner and its
// travel lock, as they were before this wave (written and run on the base), each with what this wave changed in it on
// purpose said where it changed.

// a server render reads a store's initial state: the bar and the HUD here read the store as it stands
vi.mock('@/game/store/gameStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/game/store/gameStore')>();
  const store = real.useGameStore;
  return { ...real, useGameStore: Object.assign((pick: (s: ReturnType<typeof store.getState>) => unknown) => pick(store.getState()), store) };
});

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const V = 'challenge-5';
const VI = 'challenge-6';
let notes: string[] = [];
let sounds: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(audio, 'play').mockImplementation(((name: string) => { sounds.push(name); return null; }) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], notify: (m: string) => { notes.push(m); } } as never);
  resetBarks();
  Object.assign(campaignRun, { ground: null, beat: -1, asked: false, failed: false });
  clearMarch();
  notes = [];
  sounds = [];
});
afterEach(() => {
  vi.runAllTimers();
  useGameStore.setState({ ceremony: null });
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetPlayerState();
  audio.barksMuted = false;
});

/** the HUD's ceremony banner as it is drawn now, its words alone */
const banner = () => renderToStaticMarkup(createElement(HUD, {})).match(/<div class="ceremony-banner"[^>]*>(.*?)<\/div><\/div>/)?.[1]
  .replace(/<[^>]+>/g, '|').replace(/\|+/g, '|') ?? null;

/** who was asked to play what, and when (seconds from now), as the ceremony runs its whole length */
function staged(seconds = 6) {
  const acts: string[] = [];
  let { npcGreetSeq, emote } = game();
  for (let t = 0; t <= seconds * 10; t++) {
    const st = game();
    if (st.npcGreetSeq !== npcGreetSeq) acts.push(`${(t / 10).toFixed(1)} ${st.npcGreetId} ${st.npcGreetClip}`);
    if (st.emote !== emote) acts.push(`${(t / 10).toFixed(1)} player ${st.emote!.clip}`);
    ({ npcGreetSeq, emote } = st);
    if (!st.ceremony && !acts.at(-1)?.includes('over')) acts.push(`${(t / 10).toFixed(1)} over`);
    vi.advanceTimersByTime(100);
  }
  return acts;
}

/** one tile of the Build Bar, searched by name: its class, its title, and whether it is there at all */
const tile = (id: string, destination: string | null) => {
  const b = BUILDABLE_BY_ID[id];
  useGameStore.setState({ destination });
  const all = BUILDABLES.filter((x) => x.category === b.category && buildableHere(x, destination));
  return all.includes(b);
};

describe('golden: before this wave (and what it changed on purpose)', () => {
  it.each(['Knight', 'Paladin', 'Marshal'] as const)(
    'the ceremony for a %s: before the King at The King\'s Approach, his two clips, the player\'s wave, the banner, the notice', (rank) => {
      const before = { xp: { ...game().xp }, perks: game().perks, unlocks: game().unlocks };
      useGameStore.setState({ destination: V, panel: 'inventory', cameraMode: 'fps' });
      game().beginCeremony(rank);
      expect([game().destination, game().ceremony, game().panel, game().cameraMode]).toEqual(['template-01', { rank }, 'none', 'third']);
      expect(playerState.pendingTeleport).toEqual({ x: NPC_KING.x, z: NPC_KING.z - 2.4, yaw: Math.PI });
      expect(sounds).toEqual(['canter', 'horn']);
      expect(banner()).toBe(`|${rank}|King Leo bestows the honor upon you`);
      expect(staged()).toEqual([
        '0.6 king anim_r_gesturepullsword', '2.6 king anim_r_congratulate', '2.7 player anim_r_regalwave', '5.2 over',
      ]);
      expect(notes.at(-1)).toBe(`You are now a ${rank} — ${RANKS.find((r) => r.name === rank)!.title}!`);
      expect([game().ceremony, banner(), game().destination]).toEqual([null, null, 'template-01']);
      // it gives nothing of its own: the rank is worked out from the skills, and was won before it
      expect({ xp: game().xp, perks: game().perks, unlocks: game().unlocks }).toEqual(before);
    });

  it('a rank crossed: below Knight a horn and a notice; from Knight the ceremony, and the perk offered when it is over', () => {
    // a Squire's skills with the quest a Knight needs: one skill's level more, and he is one
    useGameStore.setState({ completedQuests: ['knights_arms'] });
    const spy = vi.spyOn(game(), 'beginCeremony');
    useGameStore.setState({ beginCeremony: spy as never });
    const steps: string[] = [];
    for (let i = 0; i < 400 && spy.mock.calls.length < 2; i++) {
      const n = notes.length;
      game().addXp('mining', 400);
      game().addXp('farming', 400);
      steps.push(...notes.slice(n).filter((x) => /^You are now/.test(x)));
      steps.push(...spy.mock.calls.slice(steps.filter((x) => x.startsWith('ceremony')).length).map(([r]) => `ceremony ${r}`));
      vi.advanceTimersByTime(6000);
      const late = notes.slice(n).filter((x) => /^A new strength/.test(x));
      if (late.length) steps.push(`${late.length} perk offered`);
    }
    expect(steps).toMatchInlineSnapshot(`
      [
        "You are now a Laborer — a hard worker of the realm!",
        "1 perk offered",
        "You are now a Squire — sworn to service!",
        "1 perk offered",
        "ceremony Knight",
        "1 perk offered",
      ]
    `);
  });

  it('the deeds', () => {
    expect(DEEDS.map((d) => d.id)).toEqual([
      'first_wood', 'cozy', 'ten_pieces', 'ironclad', 'angler', 'harvest', 'first_blood', 'armed', 'sharpshooter', 'wealthy', 'level10',
      'keep', 'paladin', 'treasury', 'cedric_jailed', 'storm_first_win', 'dragon_omen', 'flame_stone', 'sky_sting', 'black_flame',
      'black_sting', 'bull_siege', 'bull_routed',
      'knight_of_court', // CHANGED: the last, new
    ]);
    // one is granted once, however often they are looked at
    useGameStore.setState({ dragonSeen: true });
    game().checkDeeds();
    game().checkDeeds();
    expect([game().deeds, notes]).toEqual([['dragon_omen'], ['🐉 Deed accomplished: The Omen!']]);
  });

  it('the jails: the Jail Cell and the Jail Tower in the Build Bar everywhere, locked by the Guarded Treasury; Challenge V\'s in none', () => {
    expect(BUILDABLES.filter((b) => isJail(b.id)).map((b) => b.id)).toEqual(['oc6094-2', 'oc6094b5', 'c5_jail', 'c6_jail']); // CHANGED: the player's own
    for (const at of [null, V, VI]) expect(['oc6094-2', 'oc6094b5', 'c5_jail'].map((id) => tile(id, at))).toEqual([true, true, false]);
    expect(['oc6094-2', 'oc6094b5', 'c5_jail'].map((id) => [setOwning(id), BUILDABLE_BY_ID[id].requiresUnlock, BUILDABLE_BY_ID[id].cost])).toEqual([
      ['6094', 'smithing', { stone: 12, iron_bar: 2 }], ['6094', 'smithing', { stone: 20, wood: 6, iron_bar: 3 }], [null, undefined, {}],
    ]);
    expect(SET_PLANS['6094'].name).toBe('Guarded Treasury');
    expect(renderToStaticMarkup(createElement(BuildBar))).toContain('build-item');
  });

  it('Challenge V\'s jail, beat by beat', () => {
    const at = (n: number) => { const j = campaignJail(V, { [V]: n }); return `${j.set === Infinity ? 'all' : j.set}${j.help ? '+' : ''}${j.crown[0]}`; };
    expect(Array.from({ length: CAMPAIGN_BEATS[V].length + 1 }, (_, n) => at(n)).join(' ')).toMatchInlineSnapshot(`"0n 0n 0n 0n allu 0+n 0+n 0+n 0+n 0+n 1+n 1+n 1+n 1+n 2+n 3+n 3+n 3+n 3+n 3+n 4+n 4+n 4+n 4+n 5+n 6+n 6+n 6+n 7+n 8r 8u 8u 8u 8u 8u 8u"`);
    expect(campaignJail(null, {})).toEqual({ set: Infinity, help: false, crown: 'up' });
  });

  it('Challenge Ground VI runs Defend the Plot as its Trial (unchanged)', () => {
    expect([trialOf(VI), isDefendChallenge(VI)]).toEqual(['defend', true]);
    try {
      expect(startTrial(VI)).toBe(TRIALS.defend.toast);
      expect([trialRunning(VI), defendChallengeState.destId]).toEqual([true, VI]);
    } finally {
      defendChallengeState.active = false;
    }
  });

  it('the 17 lines of challenge 6 are G-14b\'s, the campaign\'s, and each has words', () => {
    const own = MANIFEST.voices.filter((v) => v.owner === 'G-14b');
    expect(own.map((v) => v.id)).toEqual([
      'c6s01t1a', 'c6s01t2a', 'c6s01t2b', 'c6s01t2c', 'c6s01t3a', 'c6s01t3b', 'c6s02t1a', 'c6s02t1b', 'c6s02t3b', 'c6s03t1a', 'c6s03t1b',
      'c6s03t2a', 'c6s03t2b', 'c6s03t3a', 'c6s05t5b', 'c6s05t5c', 'c6s05t5d',
    ]);
    expect(own.every((v) => v.use === 'campaign' && !!v.text?.trim())).toBe(true);
    expect(MANIFEST.voices.filter((v) => v.id.startsWith('c6s')).length).toBe(17);
  });

  it('VI opens once Challenge V is done (unchanged)', () => {
    expect(destinationOpen(VI, [V], { [V]: CAMPAIGN_BEATS[V].length - 1 })).toBe(false);
    expect(destinationOpen(VI, [], { [V]: CAMPAIGN_BEATS[V].length })).toBe(true);
    expect(lockReason(VI)).toBe("Opens once you finish Richard's Challenge V at Challenge Ground V.");
  });

  it('a save holds every field it did, and the new ones', () => {
    const save = game().toSave() as SaveGame;
    expect(Object.keys(save).length).toBe(74); // base: 72 — CHANGED: and the jail's colours; and, G-15a, the outlaws' hideouts
    expect(Object.keys(save)).toContain('jailPaint');
  });
});

const SCRIPT = CAMPAIGN[VI];
const BEATS = CAMPAIGN_BEATS[VI];
const O = WORLD_DESTINATION_BY_ID[VI].origin;
const LINES = SCRIPT.steps.flatMap((s) => s.lines);
const BARK = 'c1s03t1b';
const VOICE = new Map(MANIFEST.voices.map((v) => [v.id, v]));
const at = () => game().campaign[VI] ?? 0;
const lineBeat = (line: string) => BEATS.findIndex((b) => 'line' in b && b.line === line);
const waitBeat = (key: string) => BEATS.findIndex((b) => 'wait' in b && key in b.wait);
const TITLE = "Knight of Leo's Court";
const BUILD = SCRIPT.steps.flatMap((s) => (s.trigger && 'build' in s.trigger ? [s.trigger] : []))[0];
const SITE = { x: O.x + BUILD.site!.x, z: O.z + BUILD.site!.z, r: BUILD.site!.r };
const jailAt = (x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding =>
  ({ id: 'jail', type: PLAYER_JAIL, x, z, y: 0, rot: 0, built: 1, world: VI, ...over });
const FAR = { x: O.x, z: O.z - 100 };
/** the march's own frames, as CampaignMarch.tsx runs them, for `seconds` */
const run = (seconds: number, player = FAR, held = false, cue: Parameters<typeof stepMarch>[5] = () => {}) => {
  for (let i = 0; i < Math.round(seconds / 0.05); i++) {
    stepMarch(game().destination, campaignMarch(game().destination, game().campaign, game().buildings), player, held, 0.05, cue);
  }
};

/** a stand-in voice channel (campaign5.test.ts's): what was asked for, in order, and which were asked for whatever 'mute
 *  barks' has to say */
function setup() {
  const said: string[] = [];
  const anyway: string[] = [];
  let onEnd: (() => void) | undefined;
  const voice = {
    speaking: false,
    voiceLine: null as string | null,
    playVoice: (name: string, _volume: number, end?: () => void, _start?: () => void, _fail?: () => void, always?: boolean) => {
      said.push(name);
      if (always) anyway.push(name);
      Object.assign(voice, { speaking: true, voiceLine: name });
      onEnd = end;
    },
    finish: () => { const end = onEnd; onEnd = undefined; Object.assign(voice, { speaking: false, voiceLine: null }); end?.(); },
  };
  const player = { x: O.x, z: O.z - 117.5 };
  const deps: CampaignDeps = { player, voice, heard: wasBarked, trialRunning };
  useGameStore.setState({ destination: VI });
  return { said, anyway, voice, player, deps, frame: () => tickCampaign(game(), deps) };
}
type Run = ReturnType<typeof setup>;
/** whatever the beat waits on, done: walked to, painted through the store's own action, the jail raised on its site, the
 *  march run on its own clock */
function meet(t: Run) {
  const beat = BEATS[at()];
  if (!('wait' in beat)) return;
  const w = beat.wait;
  if ('reach' in w) Object.assign(t.player, { x: O.x + w.reach.x, z: O.z + w.reach.z });
  else if ('paint' in w) for (const p of ['door', 'window', 'battlements'] as const) game().paintJail(p, 22);
  else if ('build' in w) useGameStore.setState({ buildings: [jailAt(SITE.x, SITE.z)] });
  else run(1);
}
function play(t: Run, until = () => campaignDone(VI, game().campaign)) {
  for (let guard = 0; guard < 400 && !until(); guard++) {
    t.frame();
    if (until()) break;
    if ('line' in BEATS[at()]) {
      if (t.voice.voiceLine) t.voice.finish();
    } else meet(t);
  }
  return t.said;
}

describe('the script', () => {
  it('every line is a G-14b line of the manifest, of challenge 6, each once — but the one behind the bars, G-09\'s', () => {
    expect(LINES.filter((l) => !l.startsWith('c6s'))).toEqual([BARK]);
    for (const l of LINES.filter((x) => x !== BARK)) expect([l, VOICE.get(l)?.owner, VOICE.get(l)?.use, isBarkLine(l)]).toEqual([l, 'G-14b', 'campaign', false]);
    expect(isBarkLine(BARK)).toBe(true);
    expect(new Set(LINES).size).toBe(LINES.length);
  });

  it('with the cut ones, the challenge\'s 17 exactly; its own in the original\'s order', () => {
    const own = LINES.filter((l) => l !== BARK);
    const cut = Object.keys(CUT_LINES).filter((l) => l.startsWith('c6s'));
    expect([own.length, cut.length]).toEqual([9, 8]);
    expect([...own, ...cut].sort()).toEqual(MANIFEST.voices.filter((v) => v.id.startsWith('c6s')).map((v) => v.id).sort());
    expect(own).toEqual([...own].sort());
  });

  it('each line\'s subtitle is its transcript, its white space made single and its ends trimmed, by its step\'s speaker', () => {
    for (const step of SCRIPT.steps) {
      for (const l of step.lines) {
        const want = VOICE.get(l)!.text!.replace(/\s+/g, ' ').trim();
        if (l !== BARK) expect(CAMPAIGN_TEXT[l], l).toBe(want);
        expect(subtitleOf(l), l).toEqual({ speaker: step.speaker, text: want });
      }
    }
    expect(CAMPAIGN_TEXT.c6s05t5b).toContain('You have competed all the challenges'); // the original's own word
    expect(SCRIPT.steps.filter((s) => s.lines.length && s.speaker !== 'Richard the Strong').flatMap((s) => s.lines)).toEqual([BARK]);
  });
});

describe('the runner on VI', () => {
  it('plays it through: every line in order, the jail given, then done — the notice, the deed and the King\'s ceremony', () => {
    expect(play(setup())).toEqual(LINES);
    expect([at(), campaignObjective(VI, game().campaign)]).toEqual([BEATS.length, null]);
    expect(notes.filter((n) => /^(Richard's Jail|Challenge VI|🎖️)/.test(n))).toEqual([
      "Richard's Jail is yours: the Build Bar has it ({build}).", 'Challenge VI complete!', '🎖️ Deed accomplished: Knight of Leo’s Court!',
    ]);
    expect([game().ceremony, game().destination]).toEqual([{ title: TITLE }, 'template-01']);
  });

  it('Cedric\'s line behind the bars is said though this session has heard it, and though barks are muted', () => {
    barked.add(BARK);
    const t = setup();
    play(t);
    expect(t.said).toEqual(LINES);
    expect(t.anyway).toEqual([BARK]);
    // the same line in Challenge I stays a bark: left out once heard
    const I = 'challenge-1';
    const was = CAMPAIGN_BEATS[I].findIndex((b) => 'line' in b && b.line === BARK);
    useGameStore.setState({ destination: I, ceremony: null, campaign: { [I]: was } });
    t.frame();
    expect([game().campaign[I], t.said.length]).toEqual([was + 1, LINES.length]);
  });

  it('a save loaded at the painting, the door done: the colour kept, the other two still waited for, nothing said twice', () => {
    play(setup(), () => at() === waitBeat('paint'));
    game().paintJail('door', 30);
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    game().newGame(HERO);
    expect(game().jailPaint).toEqual(JAIL_UNPAINTED);
    game().loadFromSave(save);
    expect([game().destination, game().jailPaint]).toEqual([null, { door: 30, window: null, battlements: null }]);
    const t = setup();
    for (let i = 0; i < 5; i++) t.frame();
    expect([at(), t.said]).toEqual([waitBeat('paint'), []]);
    game().paintJail('battlements', 26);
    t.frame();
    expect(at()).toBe(waitBeat('paint'));
    game().paintJail('window', 30);
    t.frame();
    expect(at()).toBe(waitBeat('paint') + 1);
    expect(play(t)).toEqual(LINES.slice(LINES.indexOf('c6s02t1b')));
  });

  it('a save loaded at the placing, and one in the middle of the march: each goes on from there, the march begun again', () => {
    const left = [BARK, 'c6s05t5b', 'c6s05t5d'];
    play(setup(), () => at() === waitBeat('build'));
    const placing = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    useGameStore.setState({ buildings: [jailAt(SITE.x, SITE.z)] });
    setup().frame();
    expect(at()).toBe(waitBeat('jailed'));
    run(6);
    expect(marchState.t).toBeCloseTo(6, 1);
    const marching = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;

    game().loadFromSave(placing);
    expect([at(), game().unlocks.includes(JAIL_UNLOCK), marchState.t]).toEqual([waitBeat('build'), true, 0]);
    expect(play(setup())).toEqual(left);

    vi.runAllTimers();
    game().loadFromSave(marching);
    expect([at(), marchState.t, marchState.ground]).toEqual([waitBeat('jailed'), 0, null]);
    const t = setup();
    t.frame();
    expect(at(), 'not passed by the last session\'s').toBe(waitBeat('jailed'));
    expect(play(t)).toEqual(left);
  });

  it('a Trial under way holds it: nothing said, nothing painted at the bench, no site marked', () => {
    useGameStore.setState({ campaign: { [VI]: waitBeat('paint') }, destination: VI });
    const bench = { x: O.x + SCRIPT.bench!.x, z: O.z + SCRIPT.bench!.z };
    expect(campaignBenchTarget(VI, game().campaign, bench.x, bench.z)!.actionable).toBe(true);
    try {
      startTrial(VI);
      expect(campaignBenchTarget(VI, game().campaign, bench.x, bench.z)).toMatchObject({ actionable: false, label: "Richard's workbench" });
      expect(campaignMark(VI, { [VI]: waitBeat('build') })).toBeNull();
      const t = setup();
      useGameStore.setState({ campaign: {} });
      t.frame();
      expect(t.said).toEqual([]);
    } finally {
      defendChallengeState.active = false;
    }
  });

  it('a line that ends under a Trial counts once the Trial is over, not said again — the last, and the ceremony with it', () => {
    const t = setup();
    play(t, () => at() === BEATS.length - 1);
    t.frame();
    expect(t.voice.voiceLine).toBe('c6s05t5d');
    try {
      startTrial(VI);
      t.voice.finish();
      t.frame();
      expect([at(), game().ceremony, game().destination]).toEqual([BEATS.length - 1, null, VI]);
    } finally {
      defendChallengeState.active = false;
    }
    t.frame();
    expect([at(), game().ceremony, t.said]).toEqual([BEATS.length, { title: TITLE }, LINES]);
  });

  it('the last line ending under the pause menu: the King waits for the game to go on, and is seen', () => {
    const t = setup();
    play(t, () => at() === BEATS.length - 1);
    t.frame();
    useGameStore.setState({ paused: true }); // (no frame of the runner's then: ChallengeRunner.tsx)
    t.voice.finish();
    vi.advanceTimersByTime(10_000);
    expect([at(), game().ceremony, game().destination]).toEqual([BEATS.length - 1, null, VI]);
    useGameStore.setState({ paused: false });
    t.frame();
    expect([at(), game().ceremony, game().destination, t.said.at(-1)]).toEqual([BEATS.length, { title: TITLE }, 'template-01', 'c6s05t5d']);
  });

  it('the last line ending in Photo Mode: it is left, as the build view is, and the banner is there', () => {
    const t = setup();
    play(t, () => at() === BEATS.length - 1);
    useGameStore.setState({ photoMode: true });
    play(t);
    expect([game().ceremony, game().photoMode]).toEqual([{ title: TITLE }, false]);
    expect(banner()).toContain('Knight of Leo');
  });

  it('one horn as it ends, the ceremony\'s own', () => {
    play(setup());
    expect(sounds.filter((s) => s === 'horn')).toHaveLength(1);
  });
});

describe('the paint', () => {
  it('saved, loaded, and none on a save from before it', () => {
    expect(game().jailPaint).toEqual(JAIL_UNPAINTED);
    expect(game().jailPaint).not.toBe(JAIL_UNPAINTED);
    game().paintJail('window', 22);
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    expect(save.jailPaint).toEqual({ door: null, window: 22, battlements: null });
    delete save.jailPaint;
    game().loadFromSave(save);
    expect(game().jailPaint).toEqual(JAIL_UNPAINTED);
    expect(game().jailPaint).not.toBe(JAIL_UNPAINTED);
  });

  it('a colour of the save\'s palette alone, a dye\'s once its row is open; painted over, and with the colour it has', () => {
    game().paintJail('door', 80); // Royal Purples, not opened
    expect(game().jailPaint.door).toBeNull();
    useGameStore.setState({ dyes: ['tyrian'] });
    game().paintJail('door', 80);
    game().paintJail('door', 80);
    expect(game().jailPaint.door).toBe(80);
    game().paintJail('door', 18);
    expect(game().jailPaint.door).toBe(18);
  });

  it('the three things painted are parts the jail has: the door\'s leaf, the barred window, all six battlements', () => {
    const parts = [...JAIL_PLAN.modules, JAIL_PLAN.after!].flatMap((m) => m.steps.map((s) => s.name));
    const painted = Object.values(JAIL_PAINTED).flat();
    for (const name of painted) expect(parts).toContain(name);
    expect([painted.length, new Set(painted).size]).toEqual([8, 8]);
    expect(JAIL_PAINTED.door).toEqual([JAIL_PLAN.modules.find((m) => m.asset === 'c5_door')!.steps[1].name]);
  });

  it('the panel: the palette\'s swatches and the three bricks, none to be painted before a colour is picked', () => {
    game().paintJail('door', 30);
    const markup = renderToStaticMarkup(createElement(PaintJailPanel));
    expect(markup.match(/class="kk-swatch /g)).toHaveLength(30);
    expect([...markup.matchAll(/keep-option-name">([^<]+)<.*?keep-option-cost">([^<]+)</g)].map((m) => [m[1], m[2]]))
      .toEqual([['The door', 'Painted ✓'], ['The window', 'Not painted yet'], ['The battlements', 'Not painted yet']]);
    expect(markup.match(/class="keep-option" disabled=""/g)).toHaveLength(3);
  });
});

/** PlayerController's frame as far as E goes, standing at (x, z) from VI's origin, looking at (lx, lz) */
function holder(x: number, z: number, lx: number, lz: number) {
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(O.x + x, EYE_HEIGHT, O.z + z);
  cam.lookAt(O.x + lx, 0.9, O.z + lz);
  cam.updateMatrixWorld(true);
  let e = false;
  const kb = useAppStore.getState().settings.keybinds;
  const ctx: HoldCtx = {
    camera: cam, pos: { current: cam.position.clone() }, kb, isDown: (code) => e && code === kb.interact,
    pad: { current: {} }, talkCooldown: { current: 0 }, holdTarget: { current: null }, holdTime: { current: 0 },
    holdJustCompletedId: { current: null }, holdJustCompletedKind: { current: null }, homeArmed: { current: false },
    grounded: { current: true }, vel: { current: new THREE.Vector3() }, yaw: { current: 0 },
  };
  return {
    setE: (v: boolean) => { e = v; },
    offered: () => { const t = findTarget(ctx, game()); return t && [t.kind, t.label, t.actionable]; },
    frames: (n: number) => { for (let i = 0; i < n; i++) holdToAct(ctx, game(), 1 / 60); },
  };
}

describe('Richard\'s workbench', () => {
  const [BENCH] = SCRIPT.engines!;
  const PAINT = ['campaign_paint', "Paint Richard's Jail", true];
  const benchPiece = (): PlacedBuilding => ({ id: 'bench', type: BENCH.type, x: O.x + BENCH.x, z: O.z + BENCH.z, y: 0, rot: BENCH.rot, built: 1, world: VI });
  const model = SCRIPT.model!;

  it('E there opens the paint — from every side of the bench and of the jail beside it, as far off as anything is worked', () => {
    useGameStore.setState({ destination: VI, buildings: [benchPiece()] });
    const around = [[BENCH.x, BENCH.z, BUILDABLE_BY_ID[BENCH.type].size], [model.x, model.z, BUILDABLE_BY_ID[PLAYER_JAIL].size]] as const;
    for (const [cx, cz, [w, , d]] of around) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * 2 * Math.PI;
        // the footprint's edge that way, and INTERACT_RANGE past it
        const edge = Math.min(w / 2 / Math.abs(Math.sin(a) || 1e-9), d / 2 / Math.abs(Math.cos(a) || 1e-9));
        for (const off of [0.6, INTERACT_RANGE]) {
          const p = holder(cx + Math.sin(a) * (edge + off), cz + Math.cos(a) * (edge + off), cx, cz);
          useGameStore.setState({ campaign: { [VI]: waitBeat('paint') } });
          expect(p.offered(), `${cx} ${k} ${off}`).toEqual(PAINT);
          // he speaks, before or after: the bench named or the jail painted over, never the way home
          for (const b of [lineBeat('c6s01t3a'), lineBeat('c6s02t1b')]) {
            useGameStore.setState({ campaign: { [VI]: b } });
            expect(p.offered()![0], `${cx} ${k} ${off}`).toBe('campaign_paint');
          }
        }
      }
    }
  });

  it('pressed, it opens the panel — and not before the challenge asks for it', () => {
    useGameStore.setState({ destination: VI, buildings: [benchPiece()], campaign: { [VI]: lineBeat('c6s01t3a') } });
    const p = holder(BENCH.x, BENCH.z - 2.5, BENCH.x, BENCH.z);
    p.setE(true);
    p.frames(30);
    expect([game().panel, game().destination]).toEqual(['none', VI]);
    useGameStore.setState({ campaign: { [VI]: waitBeat('paint') } });
    p.frames(1);
    expect(game().panel).toBe('paintJail');
  });

  it('and ever after, the challenge done: faced, the jail is painted over there', () => {
    useGameStore.setState({ destination: VI, buildings: [benchPiece()], campaign: { [VI]: BEATS.length } });
    expect(holder(BENCH.x, BENCH.z - 2.5, BENCH.x, BENCH.z).offered()).toEqual(PAINT);
    expect(holder(BENCH.x, BENCH.z - 2.5, BENCH.x, BENCH.z - 9).offered()![0]).toBe('travel_return');
    expect([campaignPaints(VI, {}), campaignPaints(VI, { [VI]: waitBeat('paint') }), campaignPaints(V, { [V]: 999 }), campaignPaints(null, {})])
      .toEqual([false, true, false, false]);
  });

  it('not under a Trial, while the challenge waits on it or once it is done: the bench named, E nothing — nor the way home', () => {
    useGameStore.setState({ destination: VI, buildings: [benchPiece()] });
    const p = holder(BENCH.x, BENCH.z - 2.5, BENCH.x, BENCH.z);
    try {
      startTrial(VI);
      for (const beat of [waitBeat('paint'), BEATS.length]) {
        useGameStore.setState({ campaign: { [VI]: beat } });
        expect(p.offered(), `${beat}`).toEqual(['campaign_paint', "Richard's workbench", false]);
        p.setE(true);
        p.frames(30);
        p.setE(false);
        p.frames(2);
        expect([game().panel, game().destination], `${beat}`).toEqual(['none', VI]);
      }
    } finally {
      defendChallengeState.active = false;
    }
    expect(p.offered()).toEqual(PAINT);
  });

  it('the jail to paint stands beside it until the player\'s own is up', () => {
    const stands = (b: number) => campaignModel(VI, { [VI]: b });
    expect(stands(0)).toEqual({ x: O.x + model.x, z: O.z + model.z, yaw: model.yaw });
    expect([waitBeat('paint'), waitBeat('build')].map((b) => !!stands(b))).toEqual([true, true]);
    expect([waitBeat('jailed'), BEATS.length].map(stands)).toEqual([null, null]);
  });
});

describe('the jail, the player\'s own', () => {
  const jail = () => BUILDABLE_BY_ID[PLAYER_JAIL];
  const at6 = (key: string, over = {}) => useGameStore.setState({ destination: VI, campaign: { [VI]: waitBeat(key) }, unlocks: [JAIL_UNLOCK], buildings: [], inventory: {}, ...over });

  it('offered by the Build Bar at home and at any ground, a jail as the Jail Cell is and at its price — locked till Richard gives it', () => {
    expect([jail().fixture, jail().onlyAt, jail().jail, jail().cost, setOwning(PLAYER_JAIL)]).toEqual([undefined, undefined, true, BUILDABLE_BY_ID['oc6094-2'].cost, null]);
    for (const d of [null, V, VI, 'template-02']) expect(buildableHere(jail(), d)).toBe(true);
    // Challenge V done (the set his, in the workshop) does not give it: it is not painted yet
    expect(pieceLock(jail(), [], [JAIL_SET])).toBe('Richard the Strong gives it to you in his Challenge VI, at Challenge Ground VI');
    expect(pieceLock(jail(), [JAIL_UNLOCK], [])).toBeNull();
    expect(givenBy('smithing')).toBeNull();
    // the Jail Cell's lock as it was
    const cell = BUILDABLE_BY_ID['oc6094-2'];
    expect([pieceLock(cell, [], []), pieceLock(cell, ['smithing'], []), pieceLock(cell, ['smithing'], ['6094'])])
      .toEqual(['Locked — advance the quest line', 'Build Guarded Treasury in the workshop', null]);
  });

  it('given as the challenge comes to "Now we have a model jail to use whenever we want it!", and once', () => {
    const t = setup();
    play(t, () => at() === lineBeat('c6s02t1b'));
    expect(game().unlocks).not.toContain(JAIL_UNLOCK);
    play(t, () => at() === lineBeat('c6s02t3b'));
    expect(game().unlocks).toContain(JAIL_UNLOCK);
    play(t);
    expect(game().unlocks.filter((u) => u === JAIL_UNLOCK)).toHaveLength(1);
  });

  it('free on the ring, for a player with nothing; off it at its price; one only, and nothing back for it', () => {
    at6('build');
    expect(placingCost(game(), PLAYER_JAIL, SITE.x + 3, SITE.z)).toEqual({});
    expect(placingCost(game(), PLAYER_JAIL, SITE.x + 5, SITE.z)).toEqual(jail().cost);
    expect(game().placeBuilding(PLAYER_JAIL, SITE.x, SITE.z, 1)).toBe(true); // though the ground was never claimed there
    const placed = game().buildings[0];
    expect([placed.type, placed.world, placed.gift, placed.rot]).toEqual([PLAYER_JAIL, VI, true, 1]);
    expect(campaignGift(VI, game().campaign, PLAYER_JAIL, game().buildings)).toBeNull(); // one begun there already
    expect(game().placeBuilding(PLAYER_JAIL, SITE.x, SITE.z + 3.6, 1)).toBe(false);
    game().removeBuilding(placed.id);
    expect([game().inventory, game().buildings]).toEqual([{}, []]);
    expect(notes.at(-1)).toBe("Richard's Jail removed (nothing to salvage)"); // whole, no ruin; and nothing said to come back
    expect(campaignGift(VI, game().campaign, PLAYER_JAIL, game().buildings)).not.toBeNull();
    game().placeBuilding(PLAYER_JAIL, SITE.x, SITE.z, 0);
    game().undoLast();
    expect([game().inventory, game().buildings, notes.at(-1)]).toEqual([{}, [], "Undid Richard's Jail (nothing to return)"]);
    game().placeBuilding(PLAYER_JAIL, SITE.x, SITE.z, 0);
    game().damageBuilding(game().buildings[0].id, 1e6);
    expect([game().inventory, game().buildings, notes.at(-1)]).toEqual([{}, [], "Richard's Jail was smashed to rubble!"]);
    game().placeBuilding(PLAYER_JAIL, SITE.x, SITE.z, 0);
    useGameStore.setState({ demolishRect: { minX: SITE.x - 5, maxX: SITE.x + 5, minZ: SITE.z - 5, maxZ: SITE.z + 5 } });
    game().demolishArea();
    expect([game().inventory, game().buildings, notes.at(-1)]).toEqual([{}, [], 'Cleared 1 piece (nothing to salvage)']);
  });

  it('one gift, wherever he has moved it: the ring asks its price again till the one he was given is gone', () => {
    at6('build', { claimedWorlds: { [VI]: { x: SITE.x, z: SITE.z, groundY: 0 } } });
    expect(game().placeBuilding(PLAYER_JAIL, SITE.x, SITE.z, 0)).toBe(true);
    const { id } = game().buildings[0];
    game().pickupBuilding(id);
    expect(game().finishMove(SITE.x - 10, SITE.z, 0)).toBe(true);
    expect([game().buildings[0].gift, game().buildings[0].x]).toEqual([true, SITE.x - 10]);
    expect(campaignGift(VI, game().campaign, PLAYER_JAIL, game().buildings)).toBeNull();
    expect(placingCost(game(), PLAYER_JAIL, SITE.x, SITE.z)).toEqual(jail().cost);
    expect(game().placeBuilding(PLAYER_JAIL, SITE.x, SITE.z, 0)).toBe(false);
    // moved back it is on its site, nothing lost; pulled down, the ring is free again
    game().pickupBuilding(id);
    expect(game().finishMove(SITE.x, SITE.z, 0)).toBe(true);
    game().removeBuilding(id);
    expect(placingCost(game(), PLAYER_JAIL, SITE.x, SITE.z)).toEqual({});
    // one he paid for, off the ring, does not stand in its way
    useGameStore.setState({ buildings: [jailAt(SITE.x - 10, SITE.z)] });
    expect(placingCost(game(), PLAYER_JAIL, SITE.x, SITE.z)).toEqual({});
  });

  it('the gift raised is a jail raised, and no more: no experience or count to be had by pulling it down and raising it again', () => {
    at6('build');
    const worth = () => [game().xp.building, game().stats.buildingsPlaced, game().stats.buildingsByType[PLAYER_JAIL] ?? 0];
    const before = worth();
    for (let i = 0; i < 2; i++) {
      game().placeBuilding(PLAYER_JAIL, SITE.x, SITE.z, 0);
      const { id } = game().buildings[0];
      game().constructBuilding(id, 1);
      expect([game().buildings[0].built, notes.at(-1)]).toEqual([1, "Richard's Jail construction complete!"]);
      expect(worth()).toEqual(before);
      game().removeBuilding(id);
    }
    // the one he pays for counts as any piece does
    useGameStore.setState({ destination: null, inventory: { stone: 12, iron_bar: 2 }, landTier: 4 });
    expect(game().placeBuilding(PLAYER_JAIL, 8, -8, 0)).toBe(true);
    game().constructBuilding(game().buildings[0].id, 1);
    expect(worth().map((n, i) => n > before[i])).toEqual([true, true, true]);
  });

  it('paid for at home, and half of that back', () => {
    useGameStore.setState({ destination: null, unlocks: [JAIL_UNLOCK], inventory: { stone: 12, iron_bar: 2 }, landTier: 4, campaign: { [VI]: waitBeat('build') } });
    expect(game().placeBuilding(PLAYER_JAIL, 8, -8, 0)).toBe(true);
    expect([game().inventory, game().buildings[0].gift]).toEqual([{ stone: 0, iron_bar: 0 }, undefined]);
    game().removeBuilding(game().buildings[0].id);
    expect(game().inventory).toEqual({ stone: 6, iron_bar: 1 });
    // not given yet: none to be had at any price
    useGameStore.setState({ unlocks: [], inventory: { stone: 99, iron_bar: 99 } });
    expect(game().placeBuilding(PLAYER_JAIL, 8, -8, 0)).toBe(false);
  });

  it('stands on the ground of the site, whatever the height the ground was claimed at', () => {
    at6('build', { claimedWorlds: { [VI]: { x: O.x + 80, z: O.z, groundY: 20 } } });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(400, 1, 400), new THREE.MeshBasicMaterial());
    floor.position.set(O.x, -0.5, O.z);
    floor.updateMatrixWorld(true);
    mountedRoot.current = floor;
    try {
      expect(game().evalPlacement(PLAYER_JAIL, SITE.x, SITE.z, 0)).toEqual({ y: 0, valid: true });
    } finally {
      mountedRoot.current = null;
    }
  });

  it('the step waits for it raised, on its site: not half built, not elsewhere on the ground or in another world, nor another jail', () => {
    const t = setup();
    for (const [j, passes] of [
      [jailAt(SITE.x, SITE.z, { built: 0.6 }), false], [jailAt(SITE.x + SITE.r + 1, SITE.z), false], [jailAt(SITE.x, SITE.z, { world: null }), false],
      [jailAt(SITE.x, SITE.z, { type: 'oc6094-2' }), false], [jailAt(SITE.x + SITE.r - 0.1, SITE.z), true],
    ] as const) {
      at6('build', { buildings: [j] });
      t.frame();
      expect(at()).toBe(waitBeat('build') + Number(passes));
    }
  });

  it('about its site E is never "Return Home" while the challenge has him there', () => {
    const { x, z } = BUILD.site!;
    for (const key of ['build', 'jailed']) {
      at6(key, { buildings: [jailAt(SITE.x, SITE.z)] });
      for (const [dx, dz] of [[0, 4], [5, 0], [-5, -3], [0, -(SITE.r + 4)]]) {
        expect(holder(x + dx, z + dz, x, z).offered()).toEqual(['campaign_paint', "Richard's Jail", false]);
      }
    }
    // and as Cedric is marched to it, and till the challenge is done, from as far off as they come from, on every side
    for (const [beat, offered] of [[waitBeat('build'), 'travel_return'], [waitBeat('jailed'), 'campaign_paint'], [BEATS.length - 1, 'campaign_paint']] as const) {
      at6('jailed', { campaign: { [VI]: beat }, buildings: [jailAt(SITE.x, SITE.z)] });
      for (const [dx, dz] of [[15, 0], [-10.5, 10.5], [0, 15], [10.5, -10.5]]) expect(holder(x + dx, z + dz, x, z).offered()![0], `${beat}: ${dx}, ${dz}`).toBe(offered);
    }
    at6('jailed', { buildings: [jailAt(SITE.x, SITE.z)] });
    expect(holder(x, z - 23, x, z).offered()![0]).toBe('travel_return'); // and no farther: the way home is a walk off
    useGameStore.setState({ campaign: { [VI]: waitBeat('paint') } });
    expect(holder(x, z - 5, x, z).offered()![0]).toBe('travel_return');
  });
});

describe('Cedric marched in', () => {
  const marching = (jail = jailAt(SITE.x, SITE.z)) => {
    useGameStore.setState({ destination: VI, campaign: { [VI]: waitBeat('jailed') }, buildings: [jail] });
    return jail;
  };

  it('whichever way the jail is turned: from out of the way to its door, in, about to face out; Storm behind him, then by the door', () => {
    for (const over of [{ rot: 0 }, { rot: 1 }, { rot: 2 }, { rot: 3 }, { rot: 1, yaw: 1.2 }] as const) {
      const jail = jailAt(SITE.x, SITE.z, over);
      const turn = jail.yaw ?? (jail.rot * Math.PI) / 2;
      const out = { x: Math.sin(turn), z: Math.cos(turn) }; // the way its door faces
      const from = (m: { x: number; z: number }) => ({ out: (m.x - jail.x) * out.x + (m.z - jail.z) * out.z, aside: (m.x - jail.x) * out.z - (m.z - jail.z) * out.x });
      const start = marchAt(jail, 0);
      expect(from(start.cedric).out).toBeCloseTo(13);
      expect([start.door, start.cedric.walking, start.storm.walking]).toEqual([0, true, true]);
      // never through a wall: past the front only in the doorway, and the door wide open there
      for (let t = 0; t <= MARCH_SECONDS; t += 0.05) {
        const m = marchAt(jail, t);
        const c = from(m.cedric);
        if (c.out < 2.2) expect(Math.abs(c.aside)).toBeLessThan(0.5);
        if (c.out < 3.4 && c.out > 0.6) expect(m.door).toBe(1);
        expect(from(m.storm).out).toBeGreaterThan(2);
        expect(Math.hypot(m.cedric.x - m.storm.x, m.cedric.z - m.storm.z)).toBeGreaterThan(1.1);
      }
      const end = marchAt(jail, Infinity);
      expect([end.door, end.cedric.walking, end.storm.walking]).toEqual([0, false, false]);
      expect(Math.hypot(from(end.cedric).out, from(end.cedric).aside)).toBeLessThan(0.01);
      expect(Math.sin(end.cedric.yaw)).toBeCloseTo(out.x);
      expect(Math.cos(end.cedric.yaw)).toBeCloseTo(out.z);
      expect(from(end.storm).aside).toBeGreaterThan(2);
      expect(marchAt(jail, MARCH_SECONDS).cedric).toEqual(end.cedric);
    }
  });

  it('the step passes when the door is shut on him, not before; the door told open, Storm on her way, and the bars falling to', () => {
    const jail = marching();
    const t = setup();
    const cues: string[] = [];
    run(MARCH_SECONDS - 0.2, FAR, false, (w) => { cues.push(w); });
    t.frame();
    expect([at(), marchState.shut, cues]).toEqual([waitBeat('jailed'), false, ['open', 'storm', 'shut']]);
    expect(jailDoor(jail)).toBeGreaterThan(0);
    run(0.4);
    expect([marchState.shut, jailDoor(jail)]).toEqual([true, 0]);
    t.frame();
    expect(at()).toBe(waitBeat('jailed') + 1);
    // he stays behind the bars till the challenge is done
    run(1);
    expect([marchState.t, campaignMarch(VI, game().campaign, game().buildings)!.shut]).toEqual([Infinity, true]);
    expect(campaignMarch(VI, { [VI]: BEATS.length }, game().buildings)).toBeNull();
  });

  it('it waits for a player in their way, for one gone off, and under a Trial — and goes on from there', () => {
    const jail = marching();
    run(4);
    const was = marchState.t;
    const { cedric } = marchAt(jail, was);
    run(3, { x: cedric.x + Math.sin(cedric.yaw), z: cedric.z + Math.cos(cedric.yaw) });
    expect([marchState.t, marchState.held]).toEqual([was, true]);
    run(3, { x: jail.x + 60, z: jail.z });
    run(3, FAR, true);
    expect(marchState.t).toBe(was);
    run(1);
    expect([marchState.t > was, marchState.held]).toEqual([true, false]);
    // nor does he walk in on him in the cell; nor, if he steps in behind him, is the door shut on them both
    run(30, { x: jail.x, z: jail.z });
    expect([marchState.shut, marchAt(jail, marchState.t).cedric.walking]).toEqual([false, true]);
    while (marchAt(jail, marchState.t).cedric.walking) run(0.05);
    run(30, { x: jail.x, z: jail.z });
    expect([marchState.shut, marchState.held]).toEqual([false, true]);
    run(30);
    expect(marchState.shut).toBe(true);
  });

  it('gone from the ground half-way and back: begun again, the step neither lost nor passed; shut, it is not marched again', () => {
    marching();
    const t = setup();
    run(8);
    useGameStore.setState({ destination: null });
    run(0.1);
    expect(marchState).toMatchObject({ ground: null, t: 0, shut: false });
    useGameStore.setState({ destination: VI });
    run(0.1);
    t.frame();
    expect([marchState.t < 0.3, at()]).toEqual([true, waitBeat('jailed')]);
    run(MARCH_SECONDS);
    t.frame();
    expect(at()).toBe(waitBeat('jailed') + 1);
    useGameStore.setState({ destination: null });
    run(0.1);
    useGameStore.setState({ destination: VI });
    run(0.1);
    expect([marchState.shut, at()]).toEqual([true, waitBeat('jailed') + 1]);
  });

  it('the jail taken down under them: no march, its site marked and free again, and he is told to raise it; raised anew, they come to that', () => {
    marching();
    run(8);
    const told = () => campaignObjective(VI, game().campaign, game().buildings)!.objective;
    expect([campaignMark(VI, game().campaign, game().buildings), told()]).toEqual([null, expect.stringMatching(/^Princess Storm has caught Cedric/)]);
    useGameStore.setState({ buildings: [], unlocks: [JAIL_UNLOCK], inventory: {} });
    run(0.1);
    expect(told()).toMatch(/^Raise Richard's Jail on the marked site/); // not to stand clear of a door that is gone
    expect([marchState.ground, campaignMarch(VI, game().campaign, [])]).toEqual([null, null]);
    expect(campaignMark(VI, game().campaign, [])).toMatchObject({ type: PLAYER_JAIL, x: SITE.x, z: SITE.z });
    expect(game().placeBuilding(PLAYER_JAIL, SITE.x, SITE.z, 2)).toBe(true);
    expect(game().buildings[0].gift).toBe(true);
    useGameStore.setState({ buildings: game().buildings.map((b) => ({ ...b, built: 1 })) });
    expect(play(setup())).toEqual([BARK, 'c6s05t5b', 'c6s05t5d']);
  });

  it('a session\'s start forgets it: a door shut in the last one passes nothing in the next', () => {
    marching();
    run(MARCH_SECONDS + 1);
    expect(marchState.shut).toBe(true);
    game().newGame(HERO);
    expect(marchState).toMatchObject({ ground: null, jail: null, t: 0, shut: false });
  });

  it('only the jail they come to has its door opened', () => {
    const jail = marching();
    run(3);
    expect([jailDoor(jail), jailDoor(jailAt(SITE.x + 30, SITE.z, { id: 'other' }))]).toEqual([1, 0]);
  });
});

describe('the Knighthood', () => {
  const DONE = { [VI]: BEATS.length };
  const worth = () => { const s = game(); return { xp: { ...s.xp }, perks: s.perks, unlocks: s.unlocks, skillTree: s.skillTree, attrSpent: s.attrSpent, quests: s.completedQuests }; };

  it('the title\'s ceremony: a rank\'s own staging, its own banner and notice, and nothing else changed by it', () => {
    const before = worth();
    useGameStore.setState({ destination: VI, panel: 'paintJail', cameraMode: 'fps' });
    game().bestowTitle(TITLE);
    expect([game().destination, game().ceremony, game().panel, game().cameraMode]).toEqual(['template-01', { title: TITLE }, 'none', 'third']);
    expect(playerState.pendingTeleport).toEqual({ x: NPC_KING.x, z: NPC_KING.z - 2.4, yaw: Math.PI });
    expect(banner()).toBe('|Knight of Leo&#x27;s Court|King Leo knights you, for the last of Richard’s challenges');
    expect(staged()).toEqual(['0.6 king anim_r_gesturepullsword', '2.6 king anim_r_congratulate', '2.7 player anim_r_regalwave', '5.2 over']);
    expect(notes.at(-1)).toBe("You are now a Knight of Leo's Court!");
    vi.advanceTimersByTime(10_000);
    expect(notes.some((n) => /^A new strength/.test(n))).toBe(false); // no perk offered, then or later
    expect(worth()).toEqual(before);
  });

  it('begun in a building — a rank crossed by a resident\'s errand —, it leaves the building too', () => {
    useGameStore.setState({ buildings: [{ id: 'k1', type: 'keep', x: 0, z: 0, y: 0, rot: 0, built: 1, world: null }], interior: 'k1', enteredInteriorPos: [0, 0] });
    game().beginCeremony('Knight');
    expect([game().destination, game().interior, game().enteredInteriorPos]).toEqual(['template-01', null, null]);
    expect(playerState.pendingTeleport).toEqual({ x: NPC_KING.x, z: NPC_KING.z - 2.4, yaw: Math.PI }); // before the King, not at its door
    vi.advanceTimersByTime(5200);
  });

  it('never on top of a rank\'s: whichever comes second waits for the first to end, and then has its own', () => {
    game().beginCeremony('Knight');
    game().bestowTitle(TITLE);
    game().bestowTitle(TITLE);
    expect(game().ceremony).toEqual({ rank: 'Knight' });
    vi.advanceTimersByTime(5200);
    expect([game().ceremony, notes.filter((n) => /^You are now/.test(n)).length]).toEqual([{ title: TITLE }, 1]);
    vi.advanceTimersByTime(5200);
    expect([game().ceremony, notes.at(-1)]).toEqual([null, "You are now a Knight of Leo's Court!"]);
    // and the other way about: a rank crossed while the King bestows the title is not lost
    game().bestowTitle(TITLE);
    game().beginCeremony('Paladin');
    expect(game().ceremony).toEqual({ title: TITLE });
    vi.advanceTimersByTime(5200);
    expect(game().ceremony).toEqual({ rank: 'Paladin' });
    vi.advanceTimersByTime(5200);
    expect([game().ceremony, notes.at(-1)!.startsWith('You are now a Paladin')]).toEqual([null, true]);
    vi.advanceTimersByTime(20_000);
    expect(game().ceremony).toBeNull();
    // a rank crossed while another's is held is not announced again, as it never was
    game().beginCeremony('Knight');
    game().beginCeremony('Paladin');
    vi.advanceTimersByTime(5200);
    expect(game().ceremony).toBeNull();
  });

  it('one left waiting is not held in the next session', () => {
    game().beginCeremony('Knight');
    game().bestowTitle(TITLE);
    game().newGame(HERO);
    vi.advanceTimersByTime(20_000);
    expect([game().ceremony, notes.filter((n) => n.includes(TITLE))]).toEqual([null, []]);
  });

  it('the deed: not till the last beat is done, once, and on a save that has it done already', () => {
    useGameStore.setState({ campaign: { [VI]: BEATS.length - 1 } });
    game().checkDeeds();
    expect(game().deeds).not.toContain('knight_of_court');
    useGameStore.setState({ campaign: DONE });
    game().checkDeeds();
    game().checkDeeds();
    expect(game().deeds.filter((d) => d === 'knight_of_court')).toHaveLength(1);
    const save = { ...JSON.parse(JSON.stringify(game().toSave())), deeds: [] } as SaveGame;
    game().loadFromSave(save);
    expect(game().deeds).toEqual([]);
    game().checkDeeds(); // GameScreen.tsx's few-second look at them
    expect(game().deeds).toEqual(['knight_of_court']);
  });

  it('the King receives him for it whoever he is sworn to, and at any hour — and is as he was when it is over', () => {
    const king = (audience: boolean, quests: string[] = []) => castIn('template-01', quests, DONE, audience).find((n) => n.id === 'king');
    expect(king(false)).toBeUndefined(); // not revealed yet
    expect(king(true)).toMatchObject({ x: NPC_KING.x, z: NPC_KING.z, receiving: true, courtHours: undefined });
    expect(king(false, ['knights_arms'])).toMatchObject({ courtHours: true });
    expect(castIn('template-02', [], DONE, true).some((n) => n.id === 'king')).toBe(false);
    for (const alliance of ['cedric', 'leo', null] as const) {
      useGameStore.setState({ alliance });
      game().bestowTitle(TITLE);
      expect(game().ceremony).toEqual({ title: TITLE });
      vi.advanceTimersByTime(5200);
    }
  });

  it('he stands on the ground before the King, not 15 m under it', () => {
    const pos = { current: new THREE.Vector3(NPC_KING.x, EYE_HEIGHT, NPC_KING.z - 2.4) }; // where the relocation puts him
    const grounded = { current: false };
    const vel = { current: new THREE.Vector3(0, -3, 0) };
    const hill = new THREE.Mesh(new THREE.BoxGeometry(50, 2, 50), new THREE.MeshBasicMaterial());
    hill.position.set(NPC_KING.x, 14.3, NPC_KING.z); // its top at 15.3
    hill.updateMatrixWorld(true);
    useGameStore.setState({ destination: 'template-01' });
    standBeforeKing(game(), pos, grounded, vel);
    expect(pos.current.y, 'its bake not mounted yet').toBe(EYE_HEIGHT);
    mountedRoot.current = hill;
    mountedRegion.current = 'template-01';
    try {
      standBeforeKing(game(), pos, grounded, vel);
      expect([+(pos.current.y - EYE_HEIGHT).toFixed(3), grounded.current, vel.current.y]).toEqual([15.3, true, 0]);
    } finally {
      mountedRoot.current = null;
      mountedRegion.current = null;
    }
  });

  it('it is seen from one side — the King\'s right, where he has his sword — and he hidden behind neither the player nor Tam', () => {
    const cam = new THREE.PerspectiveCamera();
    const pos = { current: new THREE.Vector3(NPC_KING.x, 17, NPC_KING.z - 2.4) };
    /** how far off the line from the camera to the King somebody stands */
    const off = (who: { x: number; z: number }) => {
      placeCamera(game(), cam, pos, { current: Math.PI }, { current: 0 });
      const [dx, dz] = [NPC_KING.x - cam.position.x, NPC_KING.z - cam.position.z];
      return Math.abs((who.x - cam.position.x) * dz - (who.z - cam.position.z) * dx) / Math.hypot(dx, dz);
    };
    useGameStore.setState({ cameraMode: 'third', ceremony: null });
    expect(off(pos.current)).toBeLessThan(0.01);
    agentManager.clear();
    resetCompanionAgentSync();
    syncCompanionAgent(true, game().destination);
    game().beginCeremony('Knight');
    syncCompanionAgent(true, game().destination);
    expect(off(pos.current)).toBeGreaterThan(0.6);
    expect(cam.position.x).toBeGreaterThan(NPC_KING.x + 2); // he faces the player, down -z: his right is +x
    expect(off(agentManager.get(COMPANION_ID)!.position)).toBeGreaterThan(1.2); // Tam was put down 0.7 m off it, before that hand
    agentManager.clear();
    resetCompanionAgentSync();
  });
});

/** a stand-in Web Audio, as campaign5.test.ts's */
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
    vi.mocked(audio.playVoice).mockRestore();
    Object.assign(web, { started: [], sources: [] });
    vi.stubGlobal('window', {});
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('fetch', (url: string) => Promise.resolve({ ok: true, status: 200, arrayBuffer: () => Promise.resolve({ url }) }));
  });
  afterEach(() => { audio.stopVoice(); vi.unstubAllGlobals(); });

  it("under 'mute barks', the bark heard before: every line played, Cedric's among them, all the way through — no cut line ever", async () => {
    audio.barksMuted = true;
    barked.add(BARK);
    const t = setup();
    const deps: CampaignDeps = { ...t.deps, voice: audio };
    for (let guard = 0; guard < 600 && !campaignDone(VI, game().campaign); guard++) {
      tickCampaign(game(), deps);
      await settle();
      if (campaignDone(VI, game().campaign)) break;
      if ('line' in BEATS[at()]) {
        if (audio.voiceLine) web.sources.at(-1)?.onended?.();
      } else meet(t);
    }
    expect(campaignDone(VI, game().campaign)).toBe(true);
    const said = web.started.map((u) => u.split('/').pop()!.replace('.wav', ''));
    expect(said).toEqual(LINES);
    expect(said.filter((l) => l in CUT_LINES)).toEqual([]);
    // the same line as a bark is muted as ever
    audio.playVoice(BARK, 1);
    await settle();
    expect(web.started).toHaveLength(LINES.length);
  });
});
