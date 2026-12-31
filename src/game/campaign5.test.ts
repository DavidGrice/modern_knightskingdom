import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import MANIFEST from '@/game/data/assetManifest.json';
import { audio } from '@/lib/audio';
import { isBark } from '@/lib/audioCatalog';
import { SET_PLANS, setStepCount } from '@/lib/setBuild';
import { useGameStore } from './store/gameStore';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { BUILDABLES, BUILDABLE_BY_ID, buildableHere, isJail } from './data/buildables';
import { JAIL_PLAN, JAIL_SET } from './data/jailSet';
import { NPC_BY_ID, castIn } from './data/npcs';
import { COMPANION_ID } from './data/companion';
import { INTERACT_RANGE } from './data/world';
import { agentManager } from '@/ai/core/AgentManager';
import {
  CAMPAIGN, CAMPAIGN_BEATS, CAMPAIGN_TEXT, CUT_LINES, campaignDone, destinationOpen, isBarkLine, lockReason,
} from './data/campaign';
import {
  campaignBenchTarget, campaignCedric, campaignEnginesToStand, campaignJail, campaignObjective, campaignPieceSet, campaignRun,
  tickCampaign, type CampaignDeps,
} from './campaign';
import { resetBarks, wasBarked } from './barks';
import { subtitleOf } from './subtitles';
import { useAppStore } from './store/appStore';
import { findTarget } from './interaction/findTarget';
import { holdToAct, type HoldCtx } from './interaction/holdToAct';
import { performAction } from './interaction/performAction';
import { gatherChallengeState, isGatherChallenge } from './challengeModes';
import { TRIALS, startTrial, trialOf, trialRunning } from './trials';
import type { CharacterConfig, PlacedBuilding, SaveGame } from './types';
import { gameClock } from './clock';

// G-14a · Richard's Challenge V. The goldens first: the home workshop's bench, the Trial at Challenge Ground V, the
// manifest's owners of Cedric's two lines in scene 4 and the travel lock as they were before this wave (written and run
// on the base), each with what this wave changed in it on purpose said where it changed.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const V = 'challenge-5';
const VI = 'challenge-6';
let notes: string[] = [];
let now = 900_000;

beforeEach(() => {
  vi.spyOn(gameClock, 'now').mockImplementation(() => now);
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], notify: (m: string) => { notes.push(m); } } as never);
  resetBarks();
  Object.assign(campaignRun, { ground: null, beat: -1, asked: false, failed: false });
  notes = [];
  now += 10_000;
});
afterEach(() => {
  vi.restoreAllMocks();
  audio.barksMuted = false;
});

const put = (id: string, type: string, x: number, z: number, world: string | null = null, y = 0, rot: PlacedBuilding['rot'] = 0): PlacedBuilding =>
  ({ id, type, x, z, y, rot, built: 1, world });
const camera = new THREE.PerspectiveCamera();
/** what the player is offered standing at (x, z), his eye 1.6 up, looking at (lx, ly, lz) */
function target(x: number, z: number, lx: number, ly: number, lz: number) {
  camera.position.set(x, 1.6, z);
  camera.lookAt(lx, ly, lz);
  camera.updateMatrixWorld(true);
  return findTarget({ camera, pos: { current: camera.position.clone() } }, game());
}
const ACTION_CTX = { grounded: { current: true }, pos: { current: new THREE.Vector3() }, talkCooldown: { current: 0 },
  vel: { current: new THREE.Vector3() }, yaw: { current: 0 } };

describe('golden: before this wave (and what it changed on purpose)', () => {
  it('the home workbench: empty it opens the workshop; with a set laid out E sets the next piece — at home alone', () => {
    useGameStore.setState({ buildings: [put('w1', 'workbench', 150, 150)] });
    // looked at above its top: at its top, the same bench is the crafting station
    const bench = () => target(150, 152, 150, 2.6, 150);
    expect(target(150, 152, 150, 0.9, 150)).toMatchObject({ kind: 'station', label: 'Use the Workbench' });
    expect(bench()).toEqual({ id: 'w1', kind: 'workshop', duration: 0, actionable: true, label: 'Open the workshop', at: expect.anything() });
    performAction(ACTION_CTX, bench()!, game());
    expect(game().panel).toBe('workshop');
    game().startSet('1289');
    expect(bench()).toEqual({ id: 'w1', kind: 'set_part', duration: 0.55, actionable: true, label: 'Set the next piece of the Small Catapult (0/7)', at: expect.anything() });
    useGameStore.setState({ inventory: { ...game().inventory, stone: 99, plank: 99 } });
    performAction(ACTION_CTX, bench()!, game());
    expect(bench()!.label).toBe('Set the next piece of the Small Catapult (1/7)');
    // a workbench standing at a destination is no workshop
    const o = { x: -1600, z: -4200 };
    useGameStore.setState({ destination: V, buildings: [put('w2', 'workbench', o.x, o.z, V)] });
    expect(target(o.x, o.z + 2, o.x, 1.2, o.z)).toEqual({ id: 'travel_return', kind: 'travel_return', duration: 1.5, actionable: true, label: 'Return home', aside: true });
  });

  it('a set built on the home bench: one at a time, each piece paid for by its volume, the last one unlocking it', () => {
    const before = { stone: 40, plank: 40 };
    useGameStore.setState({ inventory: { ...game().inventory, ...before } });
    game().startSet('1289');
    expect([game().workshop, game().panel]).toEqual([{ setNum: '1289', step: 0 }, 'none']);
    const spent: string[] = [];
    for (let i = 0; i < setStepCount('1289'); i++) {
      const inv = { ...game().inventory };
      expect(game().placeSetPart()).toBe(true);
      spent.push((['stone', 'plank'] as const).map((k) => (inv[k] ?? 0) - (game().inventory[k] ?? 0)).join('/'));
    }
    expect(spent).toEqual(['4/0', '4/0', '4/0', '4/0', '0/1', '0/1', '2/0']); // stone/plank
    expect([game().workshop, game().builtSets]).toEqual([null, ['1289']]);
    expect(notes.at(-1)).toBe('You finished the Small Catapult! Its pieces are in the build menu now ({build}).');
    expect(game().placeSetPart()).toBe(false); // nothing on the bench
    game().startSet('1289');
    expect([game().workshop, notes.at(-1)]).toEqual([null, 'You have already built the Small Catapult.']);
    game().startSet('4801');
    game().startSet('4807'); // swapped for the one on the bench
    expect(game().workshop).toEqual({ setNum: '4807', step: 0 });
    useGameStore.setState({ inventory: { ...game().inventory, stone: 0, plank: 0 } });
    expect([game().placeSetPart(), game().workshop]).toEqual([false, { setNum: '4807', step: 0 }]);
    game().clearBench();
    expect(game().workshop).toBeNull();
  });

  it('the workshop held nine sets — CHANGED: and Richard\'s Jail, the tenth', () => {
    expect(Object.keys(SET_PLANS)).toEqual(['1289', '4801', '4806', '4807', '6032', '6094', '6095', '6096', '6098', JAIL_SET]);
  });

  it('Challenge Ground V runs the Gather Race as its Trial (unchanged)', () => {
    expect([trialOf(V), isGatherChallenge(V)]).toEqual(['gather', true]);
    try {
      expect(startTrial(V)).toBe(TRIALS.gather.toast);
      expect([trialRunning(V), gatherChallengeState.destId]).toEqual([true, V]);
    } finally {
      gatherChallengeState.active = false;
    }
  });

  it('Cedric\'s two lines in scene 4 were Challenge VI\'s — CHANGED: V\'s, where the original says them', () => {
    // c5s04t4a, which answers the first, was always V's
    expect(['c5s04t3b', 'c5s04t4b'].map((id) => MANIFEST.voices.find((v) => v.id === id)!.owner)).toEqual(['G-14a', 'G-14a']); // base: G-14b
  });

  it('the travel lock: VI opened once V had been visited — CHANGED: once Challenge V is done; the grandfather rule holds', () => {
    const done = { 'challenge-1': 999, 'challenge-2': 999, 'challenge-3': 999, 'challenge-4': 999 };
    expect(destinationOpen(VI, [], done)).toBe(false);
    // so a wave-76.3 save that had been to V (VI open) but never to VI finds VI locked again until Challenge V is done
    expect(destinationOpen(VI, [V], done)).toBe(false); // on the base: true
    expect(destinationOpen(VI, [V], { ...done, [V]: CAMPAIGN_BEATS[V].length - 1 })).toBe(false);
    expect(destinationOpen(VI, [V], { ...done, [V]: CAMPAIGN_BEATS[V].length })).toBe(true);
    expect(lockReason(VI)).toBe("It opens once you finish Richard's Challenge V at Challenge Ground V."); // base: '… have been to …'
    expect(destinationOpen(VI, [VI], {})).toBe(true);
    expect(destinationOpen(VI, [], { [VI]: 0 })).toBe(true);
  });
});

const SCRIPT = CAMPAIGN[V];
const BEATS = CAMPAIGN_BEATS[V];
const O = WORLD_DESTINATION_BY_ID[V].origin;
const LINES = SCRIPT.steps.flatMap((s) => s.lines);
const VOICE = new Map(MANIFEST.voices.map((v) => [v.id, v]));
const at = () => game().campaign[V] ?? 0;
/** the beat the script waits on its nth piece (0 the first) */
const pieceBeat = (n: number) => BEATS.flatMap((b, i) => ('wait' in b && 'set' in b.wait ? [i] : []))[n];
const lineBeat = (line: string) => BEATS.findIndex((b) => 'line' in b && b.line === line);
const TOTAL = setStepCount(JAIL_SET);

/** a stand-in voice channel (campaign4.test.ts's): what was asked for, in order; a line in `missing` fails */
function setup() {
  const said: string[] = [];
  const missing = new Set<string>();
  let onEnd: (() => void) | undefined;
  const voice = {
    speaking: false,
    voiceLine: null as string | null,
    playVoice: (name: string, _volume: number, end?: () => void, _start?: () => void, fail?: () => void) => {
      said.push(name);
      if (missing.has(name)) { fail?.(); return; }
      Object.assign(voice, { speaking: true, voiceLine: name });
      onEnd = end;
    },
    finish: () => { const end = onEnd; onEnd = undefined; Object.assign(voice, { speaking: false, voiceLine: null }); end?.(); },
  };
  const player = { x: O.x, z: O.z - 130 };
  const deps: CampaignDeps = { player, voice, heard: wasBarked, trialRunning };
  useGameStore.setState({ destination: V });
  return { said, missing, voice, player, deps, frame: () => tickCampaign(game(), deps) };
}
type Run = ReturnType<typeof setup>;
/** the script played on until `until` (its end by default): each wait met by its own event, the reach by the player's
 *  place and a piece by E's own act at the bench */
function play(t: Run, until = () => campaignDone(V, game().campaign)) {
  for (let guard = 0; guard < 400 && !until(); guard++) {
    t.frame();
    if (until()) break;
    const beat = BEATS[at()];
    if ('line' in beat) {
      if (t.voice.voiceLine) t.voice.finish();
    } else if ('reach' in beat.wait) Object.assign(t.player, { x: O.x + beat.wait.reach.x, z: O.z + beat.wait.reach.z });
    else campaignPieceSet(game(), () => {});
  }
  return t.said;
}

describe('the jail\'s plan', () => {
  it('the original\'s four bricks, in the order Richard asks for them, each where the one under it ends', () => {
    expect(SET_PLANS[JAIL_SET]).toBe(JAIL_PLAN);
    expect([JAIL_PLAN.name, JAIL_PLAN.ground, TOTAL]).toEqual(["Richard's Jail", V, 8]);
    expect(JAIL_PLAN.modules.map((m) => [m.asset, m.steps.length])).toEqual([
      ['c5_2x4', 1], ['c5_2x4', 1], ['c5_2x4', 1], ['c5_window', 1], ['c5_door', 2], ['c5_roof', 1], ['c5_roof', 1],
    ]);
    const span = (m: typeof JAIL_PLAN.modules[number]) =>
      [m.at![1] * m.stud! + m.steps[0].baseY, m.at![1] * m.stud! + m.steps[0].topY].map((v) => +v.toFixed(3));
    const [b1, b2, b3, window, door, roof1, roof2] = JAIL_PLAN.modules.map(span);
    expect([b1, b2, b3, window]).toEqual([[0.96, 1.44], [1.44, 1.92], [1.92, 2.4], [2.4, 3.36]]); // on the foot (0.96), one over another
    expect([door, roof1, roof2]).toEqual([[0, 3.36], [3.36, 3.84], [3.36, 3.84]]); // the roof on the window and the frame alike
    expect(JAIL_PLAN.modules.slice(0, 4).map((m) => [m.at![0], m.at![2]])).toEqual([[-2, -1], [-2, -1], [-2, -1], [-2, -2]]);
    expect(JAIL_PLAN.modules.slice(5).map((m) => [m.at![0], m.at![2]])).toEqual([[0, 3], [-4, 3]]); // the plates side by side
    // what stands before and after is no step of the set: ten parts of walls, six of battlements
    expect([JAIL_PLAN.before!.steps.length, JAIL_PLAN.after!.steps.length]).toEqual([10, 6]);
    // every asset it draws is one the manifest copies
    const copied = MANIFEST.objrig.map((o) => o.id);
    for (const m of [...JAIL_PLAN.modules, JAIL_PLAN.before!, JAIL_PLAN.after!]) expect(copied).toContain(m.asset);
  });

  it('the script asks for its pieces in the plan\'s order, one to a trigger, and no more', () => {
    expect(SCRIPT.set).toBe(JAIL_SET);
    expect(BEATS.flatMap((b) => ('wait' in b && 'set' in b.wait ? [b.wait.set] : [])))
      .toEqual(JAIL_PLAN.modules.flatMap((m) => m.steps.map(() => m.asset)));
  });

  it('no home bench\'s: startSet lays it on none, nor puts the set that is there off it', () => {
    game().startSet(JAIL_SET);
    expect(game().workshop).toBeNull();
    game().startSet('1289');
    game().startSet(JAIL_SET);
    expect(game().workshop).toEqual({ setNum: '1289', step: 0 });
  });
});

describe('the script', () => {
  it('every line is a G-14a line of the manifest, of challenge 5 — none of another challenge — each once', () => {
    for (const l of LINES) {
      expect(l.startsWith('c5s'), l).toBe(true);
      expect([l, VOICE.get(l)?.owner, VOICE.get(l)?.use]).toEqual([l, 'G-14a', 'campaign']);
    }
    expect(new Set(LINES).size).toBe(LINES.length);
    expect(LINES.filter((l) => l in CUT_LINES)).toEqual([]);
  });

  it('the 48 lines of challenge 5 are G-14a\'s, and exactly the script\'s and the cut ones', () => {
    const own = MANIFEST.voices.filter((v) => v.id.startsWith('c5s'));
    expect([own.length, own.every((v) => v.owner === 'G-14a')]).toEqual([48, true]);
    const cut = Object.keys(CUT_LINES).filter((l) => l.startsWith('c5s'));
    expect([LINES.length, cut.length]).toEqual([26, 22]);
    expect([...LINES, ...cut].sort()).toEqual(own.map((v) => v.id).sort());
  });

  it('says its lines in the original\'s order (ids ascending: scene, take, part)', () => {
    expect(LINES).toEqual([...LINES].sort());
  });

  it('each line\'s subtitle is its transcript, its white space made single and its ends trimmed, by its step\'s speaker', () => {
    for (const step of SCRIPT.steps) {
      for (const l of step.lines) {
        const want = VOICE.get(l)!.text?.replace(/\s+/g, ' ').trim() || null;
        expect(CAMPAIGN_TEXT[l], l).toBe(want);
        expect(subtitleOf(l), l).toEqual(want ? { speaker: step.speaker, text: want } : null);
      }
    }
    // the wordless three: the chime II-IV play as a step is won, twice, and the falling notes after "Oh No!"
    expect(LINES.filter((l) => CAMPAIGN_TEXT[l] === null)).toEqual(['c5s02t5a', 'c5s03t8b', 'c5s06t2b']);
    // Cedric's own, the rest Richard's
    expect(SCRIPT.steps.filter((s) => s.speaker === 'Cedric the Bull').flatMap((s) => s.lines))
      .toEqual(['c5s04t3b', 'c5s04t4b', 'c5s06t2a', 'c5s06t2b']);
    expect([...new Set(SCRIPT.steps.map((s) => s.speaker))]).toEqual(['Richard the Strong', 'Cedric the Bull']);
  });

  it('no line of V is a bark — \'mute barks\' leaves them be', () => {
    for (const l of LINES) expect([l, isBark(l), isBarkLine(l)]).toEqual([l, false, false]);
  });
});

describe('the runner on V', () => {
  it('plays it through: every line in order, then it is done, says what it opened, and the jail is one of his built sets', () => {
    expect(play(setup())).toEqual(LINES);
    expect(notes).toContain("Challenge V complete! Richard's Jail stands among the finished sets in your workshop now. Challenge Ground VI is open to you.");
    expect([game().builtSets, campaignObjective(V, game().campaign)]).toEqual([[JAIL_SET], null]);
  });

  it('not before it is done, and once only', () => {
    const t = setup();
    play(t, () => at() === BEATS.length - 1);
    expect([at(), game().builtSets]).toEqual([BEATS.length - 1, []]);
    useGameStore.setState({ builtSets: [JAIL_SET] });
    play(t);
    expect(game().builtSets).toEqual([JAIL_SET]);
  });

  it('with a line that cannot be had nothing stops: it is passed', () => {
    const t = setup();
    t.missing.add('c5s01t1a');
    t.frame();
    t.frame();
    expect([at(), t.said]).toEqual([1, ['c5s01t1a']]);
  });

  it('the home bench\'s half-built set is the player\'s own: not touched by a piece of the jail, nor paid for', () => {
    useGameStore.setState({ inventory: { ...game().inventory, stone: 40, plank: 40 } });
    game().startSet('1289');
    game().placeSetPart();
    const before = { workshop: game().workshop, inventory: { ...game().inventory } };
    expect(before.workshop).toEqual({ setNum: '1289', step: 1 });
    play(setup());
    expect({ workshop: game().workshop, inventory: game().inventory }).toEqual(before);
    expect(game().builtSets).toEqual([JAIL_SET]);
  });

  it('a save made with the jail half built loads at home and, back on the ground, has those pieces laid and goes on', () => {
    useGameStore.setState({ campaign: { 'challenge-1': 999, 'challenge-2': 999, 'challenge-3': 999, 'challenge-4': 999 } });
    game().startSet('1289');
    play(setup(), () => at() === lineBeat('c5s04t4a'));
    expect(campaignJail(V, game().campaign).set).toBe(4);
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    game().newGame(HERO);
    expect(campaignJail(V, game().campaign).set).toBe(0);
    game().loadFromSave(save);
    expect([game().destination, campaignJail(V, game().campaign).set, game().workshop]).toEqual([null, 4, { setNum: '1289', step: 0 }]);
    game().travelTo(V);
    expect(game().destination).toBe(V);
    const t = setup();
    t.frame();
    expect(t.said).toEqual(['c5s04t4a']); // the line it was saying, said again
    expect(play(t)).toEqual(LINES.slice(LINES.indexOf('c5s04t4a')));
  });

  it('Richard stands at V while its challenge runs — one of him — and goes home when it is done', () => {
    const s = SCRIPT.cast.richard;
    expect(castIn(V, [], {}).filter((n) => n.id === 'richard').map((n) => [n.world, n.x, n.z])).toEqual([[V, O.x + s.x, O.z + s.z]]);
    expect(castIn(V, [], { [V]: BEATS.length }).some((n) => n.id === 'richard')).toBe(false);
    const revealed = NPC_BY_ID.richard.revealAfterQuest ? [NPC_BY_ID.richard.revealAfterQuest] : [];
    expect(castIn(NPC_BY_ID.richard.world ?? null, revealed, { [V]: 0 }).filter((n) => n.id === 'richard')).toEqual([NPC_BY_ID.richard]);
  });
});

describe('the jail as it goes up', () => {
  it('the walls alone; whole while Richard shows it; then a piece more at each trigger, his red brick where the next goes', () => {
    const jail = (beat: number) => campaignJail(V, { [V]: beat });
    const walls = { set: 0, help: false, crown: 'none' };
    expect([campaignJail(V, {}), jail(0), jail(lineBeat('c5s01t4a') - 1)]).toEqual([walls, walls, walls]);
    expect(jail(lineBeat('c5s01t4a'))).toEqual({ set: Infinity, help: false, crown: 'up' });
    expect(jail(lineBeat('c5s02t1a'))).toEqual({ set: 0, help: true, crown: 'none' });
    for (let n = 0; n < TOTAL; n++) {
      expect(jail(pieceBeat(n)), `piece ${n}`).toEqual({ set: n, help: true, crown: 'none' });
      const more = n + 1 < TOTAL;
      expect(jail(pieceBeat(n) + 1), `piece ${n} laid`).toEqual({ set: n + 1, help: more, crown: more ? 'none' : 'rising' });
    }
    // his battlements go up as he says so, and stay
    expect(jail(lineBeat('c5s06t1a')).crown).toBe('rising');
    for (const b of [lineBeat('c5s06t2a'), BEATS.length - 1, BEATS.length, 999]) expect(jail(b)).toEqual({ set: TOTAL, help: false, crown: 'up' });
  });

  it('one that no challenge builds (placed elsewhere, as G-14b will) stands finished', () => {
    for (const world of [null, 'template-01', 'challenge-1']) expect(campaignJail(world, {})).toEqual({ set: Infinity, help: false, crown: 'up' });
  });

  it('Cedric turns up once the barred window is in, and is gone when the challenge is done', () => {
    const c = SCRIPT.cedric!;
    const on = { x: O.x + c.x, z: O.z + c.z, yaw: c.yaw };
    const cedric = (beat: number) => campaignCedric(V, { [V]: beat });
    expect([0, pieceBeat(3)].map(cedric)).toEqual([null, null]);
    expect([pieceBeat(3) + 1, lineBeat('c5s04t4b'), lineBeat('c5s06t2b'), BEATS.length - 1].map(cedric)).toEqual([on, on, on, on]);
    expect(cedric(BEATS.length)).toBeNull();
    expect([campaignCedric(null, { [V]: pieceBeat(5) }), campaignCedric('challenge-4', {})]).toEqual([null, null]);
  });
});

/** PlayerController's frame as far as E goes, standing at (x, z) from V's origin looking at the jail */
function holder(x: number, z: number) {
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(O.x + x, 1.75, O.z + z);
  cam.lookAt(O.x + SCRIPT.engines![0].x, 1.75, O.z + SCRIPT.engines![0].z);
  cam.updateMatrixWorld(true);
  let e = false;
  const kb = useAppStore.getState().settings.keybinds;
  const ctx: HoldCtx = {
    camera: cam, pos: { current: cam.position.clone() }, kb, isDown: (code) => e && code === kb.interact,
    pad: { current: {} }, talkCooldown: { current: 0 }, holdTarget: { current: null }, holdTime: { current: 0 },
    holdJustCompletedId: { current: null }, holdJustCompletedKind: { current: null }, pressable: { current: null },
    grounded: { current: true }, vel: { current: new THREE.Vector3() }, yaw: { current: 0 },
  };
  return {
    setE: (v: boolean) => { e = v; },
    offered: () => { const t = findTarget(ctx, game()); return t && [t.kind, t.label, t.actionable]; },
    frames: (n: number) => { for (let i = 0; i < n; i++) holdToAct(ctx, game(), 1 / 60); },
  };
}
const BENCH = SCRIPT.bench!;

describe('laid with E, before the jail', () => {
  it('E held lays the piece the challenge waits on — the home bench\'s prompt — and only while it waits on one', () => {
    useGameStore.setState({ destination: V, campaign: { [V]: pieceBeat(0) } });
    const p = holder(BENCH.x, BENCH.z - 2);
    expect(p.offered()).toEqual(['campaign_piece', "Set the next piece of Richard's Jail (0/8)", true]);
    p.frames(60);
    expect(at(), 'E not held').toBe(pieceBeat(0));
    p.setE(true);
    p.frames(20);
    expect(at(), 'held a third of a second').toBe(pieceBeat(0));
    p.frames(20);
    expect([at(), campaignJail(V, game().campaign).set]).toEqual([pieceBeat(0) + 1, 1]);
    // Richard is speaking: E still held lays nothing, and is not the way home
    p.frames(300);
    expect([at(), game().destination]).toEqual([pieceBeat(0) + 1, V]);
    expect(p.offered()).toEqual(['campaign_piece', "Richard's workbench", false]);
    // the next two are asked for one after the other: E held, both go up
    useGameStore.setState({ campaign: { [V]: pieceBeat(1) } });
    p.frames(90);
    expect([at(), game().destination]).toEqual([pieceBeat(2) + 1, V]);
  });

  it('from anywhere about the jail, behind its open back too; past its reach E is the way home, and once it is done there too', () => {
    useGameStore.setState({ destination: V, campaign: { [V]: pieceBeat(4) } });
    expect(holder(BENCH.x + BENCH.r - 0.5, BENCH.z).offered()![0]).toBe('campaign_piece');
    // the back wall goes up first: from behind it, as far off as he works anything else
    const jail = SCRIPT.engines![0];
    const back = jail.z + BUILDABLE_BY_ID[jail.type].size[2] / 2;
    for (const dx of [-3, 0, 3]) {
      for (const off of [0.5, 2, INTERACT_RANGE]) {
        const p = holder(jail.x + dx, back + off);
        useGameStore.setState({ campaign: { [V]: pieceBeat(0) } });
        expect(p.offered()).toEqual(['campaign_piece', "Set the next piece of Richard's Jail (0/8)", true]);
        useGameStore.setState({ campaign: { [V]: lineBeat('c5s02t5b') } }); // Richard speaking: no way home under his E
        expect(p.offered()).toEqual(['campaign_piece', "Richard's workbench", false]);
      }
    }
    useGameStore.setState({ campaign: { [V]: pieceBeat(4) } });
    expect(holder(BENCH.x, BENCH.z - BENCH.r - 0.5).offered()).toEqual(['travel_return', 'Return home', true]);
    useGameStore.setState({ campaign: { [V]: BEATS.length } });
    expect(holder(BENCH.x, BENCH.z).offered()).toEqual(['travel_return', 'Return home', true]);
    // and at home, or at another ground, nothing of it
    expect(campaignBenchTarget(null, { [V]: pieceBeat(0) }, O.x + BENCH.x, O.z + BENCH.z)).toBeNull();
    expect(campaignBenchTarget('challenge-4', { [V]: pieceBeat(0) }, O.x + BENCH.x, O.z + BENCH.z)).toBeNull();
  });

  it('with Tam in his way E still lays the piece, or works one of his own he faces; while it waits on none, it greets him', () => {
    useGameStore.setState({ destination: V, campaign: { [V]: pieceBeat(0) }, companionRecruited: true });
    const tam = { x: O.x + BENCH.x + 0.4, z: O.z + BENCH.z + 1.6 }; // between him and the jail he looks at
    vi.spyOn(agentManager, 'get').mockImplementation(((id: string) => (id === COMPANION_ID ? { position: tam } : undefined)) as never);
    const p = holder(BENCH.x, BENCH.z);
    expect(p.offered()![0]).toBe('campaign_piece');
    // a wall site of his between him and the jail: the bench gives way to it, and Tam does not step in between
    useGameStore.setState({ buildings: [{ ...put('mine', 'stonewall', O.x + BENCH.x, O.z + BENCH.z + 2.5, V), built: 0.5 }] });
    expect(p.offered()![0]).toBe('construct');
    useGameStore.setState({ campaign: { [V]: lineBeat('c5s02t5b') }, buildings: [] });
    expect(p.offered()).toEqual(['talk_companion', 'Talk to Tam', true]);
    // G-14b: beside him and not looked at, he is not what E is for (it was, wherever he stood within 3.4 m)
    Object.assign(tam, { x: O.x + BENCH.x + 1.8, z: O.z + BENCH.z });
    expect(p.offered()).toEqual(['campaign_piece', "Richard's workbench", false]);
  });

  it('a piece of the player\'s own he faces there is worked, whatever the challenge waits on; turned from it, the jail\'s', () => {
    const p = holder(BENCH.x, BENCH.z);
    const [x, z] = [O.x + BENCH.x, O.z + BENCH.z + 2.5]; // between him and the jail, well inside the bench's reach
    const site = { ...put('mine', 'stonewall', x, z, V), built: 0.5 };
    const cannon = put('mine', 'cannon', x, z, V);
    const waits = { [V]: pieceBeat(0) };
    const speaks = { [V]: lineBeat('c5s02t5b') };
    for (const campaign of [waits, speaks]) {
      useGameStore.setState({ destination: V, campaign, buildings: [site] });
      expect(p.offered()![0]).toBe('construct');
      useGameStore.setState({ buildings: [cannon], inventory: { ...game().inventory, stone: 3 } });
      expect(p.offered()).toEqual(['cannon', 'Fire the Cannon (1 stone)', true]);
      // with no stone for it there is nothing there to do: it does not stand before the jail's next piece
      useGameStore.setState({ inventory: { ...game().inventory, stone: 0 } });
      expect(p.offered()![0]).toBe(campaign === waits ? 'campaign_piece' : 'cannon');
      // behind him, it is not what he works
      useGameStore.setState({ buildings: [{ ...site, z: O.z + BENCH.z - 2.5 }] });
      expect(p.offered()).toEqual(['campaign_piece', campaign === waits ? "Set the next piece of Richard's Jail (0/8)" : "Richard's workbench", campaign === waits]);
    }
  });

  it('a Trial under way holds it: the bench is named, and E lays nothing', () => {
    useGameStore.setState({ destination: V, campaign: { [V]: pieceBeat(0) } });
    const p = holder(BENCH.x, BENCH.z);
    try {
      startTrial(V);
      expect(p.offered()).toEqual(['campaign_piece', "Richard's workbench", false]);
      campaignPieceSet(game(), () => {});
      expect(at()).toBe(pieceBeat(0));
      expect(campaignEnginesToStand(V, game().campaign, [])).toEqual([]);
    } finally {
      gatherChallengeState.active = false;
    }
    expect(p.offered()![2]).toBe(true);
  });

  it('the step to his workbench passes within reach of where the pieces are laid from', () => {
    const t = setup();
    const beat = BEATS.findIndex((b) => 'wait' in b && 'reach' in b.wait);
    useGameStore.setState({ campaign: { [V]: beat } });
    t.frame();
    expect(at(), 'at the arrival').toBe(beat);
    campaignPieceSet(game(), () => {}); // and no piece is laid before he gets there
    expect(at()).toBe(beat);
    Object.assign(t.player, { x: O.x + BENCH.x, z: O.z + BENCH.z - 5 });
    t.frame();
    expect(at()).toBe(beat + 1);
    expect(campaignBenchTarget(V, game().campaign, t.player.x, t.player.z)?.label).toBe("Richard's workbench");
  });
});

describe('the ground\'s workbench and jail', () => {
  it('V\'s fixtures, stood by its challenge: free, offered by no Build Bar, placed by no one', () => {
    for (const id of ['c5_bench', 'c5_jail']) {
      const b = BUILDABLE_BY_ID[id];
      expect([b.fixture, b.onlyAt, b.cost, b.station]).toEqual([true, V, {}, undefined]);
      expect([null, V].map((d) => buildableHere(b, d))).toEqual([false, false]);
    }
    const want = campaignEnginesToStand(V, {}, []);
    expect(want.map((e) => [e.type, +(e.x - O.x).toFixed(3), +(e.z - O.z).toFixed(3)])).toEqual(SCRIPT.engines!.map((e) => [e.type, e.x, e.z]));
    expect(campaignEnginesToStand(V, { [V]: BEATS.length }, [])).toEqual(want); // (they stay once it is done)
    // apart, and clear of Richard, of Cedric and of where the pieces are laid from
    const [jail, bench] = SCRIPT.engines!.map((e) => ({ ...e, w: BUILDABLE_BY_ID[e.type].size[0] / 2, d: BUILDABLE_BY_ID[e.type].size[2] / 2 }));
    expect(jail.x - jail.w - (bench.x + bench.w)).toBeGreaterThan(0.5);
    for (const p of [SCRIPT.cast.richard, SCRIPT.cedric!]) {
      for (const e of [jail, bench]) expect(Math.abs(p.x - e.x) > e.w + 0.5 || Math.abs(p.z - e.z) > e.d + 0.5).toBe(true);
    }
    expect(jail.z - jail.d - BENCH.z).toBeGreaterThan(3);
  });

  it('the jails, marked alike: the Jail Cell, the Jail Tower, Richard\'s Jail — and, G-14b, the player\'s own', () => {
    expect(BUILDABLES.filter((b) => isJail(b.id)).map((b) => b.id)).toEqual(['oc6094-2', 'oc6094b5', 'c5_jail', 'c6_jail']);
    expect(['stonewall', 'c5_bench', 'nope'].map(isJail)).toEqual([false, false, false]);
  });
});

/** a stand-in Web Audio, as campaign4.test.ts's */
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

  it("under 'mute barks': every line played, all the way through — and no cut line ever", async () => {
    audio.barksMuted = true;
    const t = setup();
    const deps: CampaignDeps = { ...t.deps, voice: audio };
    for (let guard = 0; guard < 400 && !campaignDone(V, game().campaign); guard++) {
      tickCampaign(game(), deps);
      await settle();
      if (campaignDone(V, game().campaign)) break;
      const beat = BEATS[at()];
      if ('line' in beat) {
        if (audio.voiceLine) web.sources.at(-1)?.onended?.();
      } else if ('reach' in beat.wait) Object.assign(t.player, { x: O.x + beat.wait.reach.x, z: O.z + beat.wait.reach.z });
      else campaignPieceSet(game(), () => {});
    }
    expect(campaignDone(V, game().campaign)).toBe(true);
    const said = web.started.map((u) => u.split('/').pop()!.replace('.wav', ''));
    expect(said).toEqual(LINES);
    expect(said.filter((l) => l in CUT_LINES)).toEqual([]);
  });
});
