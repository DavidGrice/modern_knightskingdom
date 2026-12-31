import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import ChallengeGround from '@/components/places/ChallengeGround';
import { mountScene } from '@/testing/scene';
import MANIFEST from '@/game/data/assetManifest.json';
import { audio } from '@/lib/audio';
import { isBark } from '@/lib/audioCatalog';
import { useGameStore } from './store/gameStore';
import { BUILDABLES, BUILDABLE_BY_ID, buildableHere, labAssetId } from './data/buildables';
import { halvesOf } from './data/fronts';
import { engineOf } from './data/engines';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { NPC_BY_ID, castIn } from './data/npcs';
import {
  CAMPAIGN, CAMPAIGN_BEATS, CAMPAIGN_TEXT, CUT_LINES, campaignDone, destinationOpen, isBarkLine, lockReason,
  type CampaignSite, type CampaignTrigger,
} from './data/campaign';
import { campaignBuildSite, campaignMark, campaignObjective, campaignRun, tickCampaign, type CampaignDeps } from './campaign';
import { findTarget } from './interaction/findTarget';
import { agentManager } from '@/ai/core/AgentManager';
import { COMPANION_ID } from './data/companion';
import { performAction } from './interaction/performAction';
import { floorUnder } from './playerPhysics/floor';
import { carryCarts } from './playerPhysics/locomotion';
import { EYE_HEIGHT } from './data/world';
import { PLATE_TOP, PLATFORM as RAISED } from './challengeGrounds/plan';
import { cartLivePos, cartState, resetCarts } from './carts';
import { unmountGround } from './ground';
import { barked, resetBarks, wasBarked } from './barks';
import { subtitleOf } from './subtitles';
import { defendChallengeState, gatherChallengeState, isDefendChallenge, isGatherChallenge } from './challengeModes';
import { TRIALS, startTrial, trialOf, trialRunning } from './trials';
import type { CharacterConfig, PlacedBuilding, SaveGame } from './types';
import { gameClock } from './clock';

// G-12b · Richard's Challenges II-III: the wall raised at its site while Cedric jeers, and the cannon pushed up onto
// the raised platform — the two scripts, the runner's two new triggers (a piece built, a piece set down), the cannon
// made pushable by a catalogue flag, and the pieces a player places at a destination worked there at all. The goldens
// first: the catalogue, the push, the Trials at II-III and the travel lock as they were before this wave (written and
// run on the base), each with what this wave changed in it on purpose said where it changed.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const II = 'challenge-2';
const III = 'challenge-3';
const ORIGIN: Record<string, { x: number; z: number }> = { [II]: WORLD_DESTINATION_BY_ID[II].origin, [III]: WORLD_DESTINATION_BY_ID[III].origin };
/** how high their roads lie, and III's raised platform */
const ROAD = PLATE_TOP, PLATFORM = RAISED.top;
vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
const VOICE = new Map(MANIFEST.voices.map((v) => [v.id, v]));
const linesOf = (g: string) => CAMPAIGN[g].steps.flatMap((s) => s.lines);
const at = (g: string) => game().campaign[g] ?? 0;
let notes: string[] = [];
let now = 900_000;

beforeEach(() => {
  vi.spyOn(gameClock, 'now').mockImplementation(() => now);
  resetBarks();
  resetCarts();
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], notify: (m: string) => { notes.push(m); } } as never);
  Object.assign(campaignRun, { ground: null, beat: -1, asked: false, failed: false });
  notes = [];
  now += 10_000;
});
afterEach(() => {
  vi.restoreAllMocks();
  audio.barksMuted = false;
  unmountGround();
});

/** a finished piece written straight into the store */
const put = (id: string, type: string, x: number, z: number, world: string | null = null, y = 0): PlacedBuilding =>
  ({ id, type, x, z, y, rot: 0, built: 1, world });
const camera = new THREE.PerspectiveCamera();
/** what the player is offered standing at (x, z) with his eye 1.6 above `y`, looking at (lx, ly, lz) */
function offered(x: number, z: number, y: number, lx: number, ly: number, lz: number) {
  camera.position.set(x, y + 1.6, z);
  camera.lookAt(lx, ly, lz);
  camera.updateMatrixWorld(true);
  const t = findTarget({ camera, pos: { current: camera.position.clone() } }, game());
  return t && [t.kind, t.label];
}
/** what the player is offered standing 2.5 m south of a lone `type` at (150, 150), looking at it */
function offeredAt(type: string) {
  useGameStore.setState({ buildings: [put('p1', type, 150, 150)] });
  return offered(150, 152.5, 0, 150, 1.2, 150);
}

/** a stand-in voice channel (campaign.test.ts's, shorter): what was asked for, in order; a line in `missing` fails */
function channel() {
  const said: string[] = [];
  const missing = new Set<string>();
  let onEnd: (() => void) | undefined;
  const voice = {
    speaking: false,
    voiceLine: null as string | null,
    missing,
    playVoice: (name: string, _volume: number, end?: () => void, _start?: () => void, fail?: () => void) => {
      said.push(name);
      if (missing.has(name)) { fail?.(); return; }
      Object.assign(voice, { speaking: true, voiceLine: name });
      onEnd = end;
    },
    finish: () => { const end = onEnd; onEnd = undefined; Object.assign(voice, { speaking: false, voiceLine: null }); end?.(); },
  };
  return { said, voice };
}

function setup(ground: string) {
  const { said, voice } = channel();
  const player = { x: ORIGIN[ground].x, z: ORIGIN[ground].z - 90 };
  const deps: CampaignDeps = { player, voice, heard: wasBarked, trialRunning: () => false };
  useGameStore.setState({ destination: ground });
  return { said, voice, player, deps, frame: () => tickCampaign(game(), deps) };
}

/** does what a wait asks, as the game's own events leave it: walks there, or leaves the piece built (or set down) where
 *  the step wants it */
function satisfy(ground: string, t: ReturnType<typeof setup>, w: CampaignTrigger) {
  const o = ORIGIN[ground];
  if ('reach' in w) Object.assign(t.player, { x: o.x + w.reach.x, z: o.z + w.reach.z });
  else if ('build' in w || 'place' in w) {
    const type = 'build' in w ? w.build : w.place;
    const site = w.site ?? { x: 0, z: -60 };
    useGameStore.setState({ buildings: [...game().buildings, put(`s${game().buildings.length}`, type, o.x + site.x, o.z + site.z, ground, 'place' in w ? w.floor + 0.6 : ROAD)] });
  } else throw new Error(`no such wait in II-III: ${JSON.stringify(w)}`);
}

function playThrough(ground: string, t = setup(ground)) {
  for (let guard = 0; guard < 300 && !campaignDone(ground, game().campaign); guard++) {
    t.frame();
    if (campaignDone(ground, game().campaign)) break;
    const beat = CAMPAIGN_BEATS[ground][at(ground)];
    if ('wait' in beat) satisfy(ground, t, beat.wait);
    else if (t.voice.voiceLine) t.voice.finish();
  }
  return t.said;
}

/** the player, somewhere on the ground (their eyes), walks `metres` straight east; what they push goes with them */
function pushEast(p: { x: number; y: number; z: number }, metres: number, each: () => void = () => {}) {
  for (let s = 0; s < metres * 4; s++) {
    p.x += 0.25;
    carryCarts(game(), p, -Math.PI / 2, false, EYE_HEIGHT);
    p.y = floorUnder(game(), p.x, p.z, p.y - EYE_HEIGHT, false).y + EYE_HEIGHT;
    each();
  }
}

/** the beat a ground's script waits on a trigger of this kind */
const waitBeat = (g: string, kind: 'build' | 'place' | 'reach') => CAMPAIGN_BEATS[g].findIndex((b) => 'wait' in b && kind in b.wait);
const placeWait = () => {
  const w = CAMPAIGN_BEATS[III][waitBeat(III, 'place')];
  return ('wait' in w && 'place' in w.wait ? w.wait : null)!;
};

describe('golden: before this wave (and what it changed on purpose)', () => {
  it('the catalogue had no entry for c2_wall or c3_cannon — CHANGED: both are buildable now', () => {
    expect([BUILDABLE_BY_ID.c2_wall?.id, BUILDABLE_BY_ID.c3_cannon?.id]).toEqual(['c2_wall', 'c3_cannon']);
    // only the rams and the challenge's cannon push
    expect(BUILDABLES.filter((b) => b.pushable).map((b) => b.id).sort()).toEqual(['c3_cannon', 'oc6096-1', 'warcart']);
  });

  it('exactly the Battering Cart and the Siege Ram Tower were pushed — CHANGED: and c3_cannon; no other stationary engine', () => {
    const offers = new Map(BUILDABLES.map((b) => [b.id, offeredAt(b.id)]));
    const pushed = [...offers].filter(([, t]) => t?.[0] === 'push_cart').map(([id]) => id);
    expect(pushed.sort()).toEqual(['c3_cannon', 'oc6096-1', 'warcart']);
    expect(offers.get('warcart')).toEqual(['push_cart', 'Push the Battering Ram']);
    expect(offers.get('oc6096-1')).toEqual(['push_cart', 'Push the Battering Ram']);
    expect(offers.get('c3_cannon')).toEqual(['push_cart', 'Push the Cannon']); // on the base: ['cannon', 'Cannon needs a stone ball']
    // the hitched carts are their own, unchanged
    expect([...offers].filter(([, t]) => t?.[0] === 'hitch_cart').map(([id]) => id).sort()).toEqual(['bladecart', 'oc6032b3']);
    // every engine that fires but c3_cannon is offered as before: fired or manned, never pushed
    for (const b of BUILDABLES) {
      if (b.id === 'c3_cannon' || !engineOf(b.id)) continue;
      expect(['cannon', 'man_engine'], b.id).toContain(offers.get(b.id)?.[0]);
    }
  });

  it('Challenge Grounds II and III run their own minigames as Trials: the Gather Race and Defend the Plot (unchanged)', () => {
    expect([trialOf(II), trialOf(III)]).toEqual(['gather', 'defend']);
    expect([isGatherChallenge(II), isDefendChallenge(III)]).toEqual([true, true]);
    try {
      expect(startTrial(II)).toBe(TRIALS.gather.toast);
      expect([trialRunning(II), gatherChallengeState.destId]).toEqual([true, II]);
      expect(startTrial(III)).toBe(TRIALS.defend.toast);
      expect([trialRunning(III), defendChallengeState.destId]).toEqual([true, III]);
    } finally {
      gatherChallengeState.active = false;
      defendChallengeState.active = false;
    }
  });

  it('the travel lock: III opened once II had been visited — CHANGED: once Challenge II is done; the grandfather rule holds', () => {
    const done = { 'challenge-1': 999 };
    expect(destinationOpen(III, [], done)).toBe(false);
    expect(destinationOpen(III, [II], done)).toBe(false); // on the base: true
    expect(destinationOpen(III, [II], { ...done, [II]: CAMPAIGN_BEATS[II].length })).toBe(true);
    expect(destinationOpen(III, [II], { ...done, [II]: CAMPAIGN_BEATS[II].length - 1 })).toBe(false);
    expect(lockReason(III)).toBe("It opens once you finish Richard's Challenge II at Challenge Ground II."); // base: '… have been to …'
    // the grandfather rule: been to III, or progress there
    expect(destinationOpen(III, [III], {})).toBe(true);
    expect(destinationOpen(III, [], { [III]: 0 })).toBe(true);
    // and IV, which needs III, opens once Challenge III is done — CHANGED too: on the base, once III was visited. So a
    // wave-76.1 save that had been to II and III (IV open) but never to IV finds IV locked again until Challenge III is
    // done, as one that had been to II but never III finds III (the owner's note says both)
    expect(destinationOpen('challenge-4', [III], done)).toBe(false); // on the base: true
    expect(destinationOpen('challenge-4', [II, III], done)).toBe(false); // on the base: true
    expect(destinationOpen('challenge-4', [III], { [III]: CAMPAIGN_BEATS[III].length })).toBe(true);
    expect(destinationOpen('challenge-4', [II, III, 'challenge-4'], done)).toBe(true); // the grandfather rule
    expect(lockReason('challenge-4')).toBe("It opens once you finish Richard's Challenge III at Challenge Ground III."); // base: '… have been to …'
  });
});

describe('the scripts', () => {
  const OWN = (g: string) => (g === II ? 'c2s' : 'c3s');

  it.each([II, III])('%s: every line is a G-12b line of the manifest, or one of G-09\'s two of Cedric\'s', (g) => {
    for (const l of linesOf(g)) {
      const v = VOICE.get(l);
      expect(v, l).toBeDefined();
      if (isBarkLine(l)) expect([l, v!.owner, v!.use]).toEqual([l, 'G-09', 'bark']);
      else expect([l, v!.owner, v!.use]).toEqual([l, 'G-12b', 'campaign']);
    }
    expect(linesOf(g).filter(isBarkLine)).toEqual(g === II ? ['c2s01t2a', 'c2s02t4a'] : []);
  });

  it.each([II, III])('%s: no line of another challenge, and every line of its own but the cut ones — each once', (g) => {
    const lines = linesOf(g);
    expect(lines.every((l) => l.startsWith(OWN(g)))).toBe(true);
    expect(new Set(lines).size).toBe(lines.length);
    expect(lines.filter((l) => l in CUT_LINES)).toEqual([]);
    const cut = Object.keys(CUT_LINES).filter((l) => l.startsWith(OWN(g)));
    const all = MANIFEST.voices.filter((v) => v.id.startsWith(OWN(g))).map((v) => v.id);
    expect([...lines, ...cut].sort()).toEqual(all.sort());
  });

  // the original's own order is its ids' (scene, then take, then part): no two lines of a scene swapped, no scene told
  // out of turn — what playing each script through (which takes its order from the script) cannot see
  it.each(['challenge-1', II, III])('%s says its lines in the original\'s order', (g) => {
    const lines = linesOf(g);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines).toEqual([...lines].sort());
  });

  it('the 55 lines the manifest gives G-12b are exactly the cut ones of II-III and the scripts\' own', () => {
    const g12b = MANIFEST.voices.filter((v) => v.owner === 'G-12b').map((v) => v.id);
    expect(g12b.length).toBe(55);
    const used = [...linesOf(II), ...linesOf(III)].filter((l) => !isBarkLine(l));
    const cut = Object.keys(CUT_LINES).filter((l) => /^c[23]s/.test(l));
    expect([...used, ...cut].sort()).toEqual([...g12b].sort());
    expect(Object.keys(CUT_LINES).every((l) => /^c[1-6]s/.test(l))).toBe(true); // G-13: IV's (campaign4.test.ts)
  });

  it.each([II, III])('%s: each line\'s subtitle is its transcript, its white space made single and its ends trimmed, by its step\'s speaker', (g) => {
    for (const step of CAMPAIGN[g].steps) {
      for (const l of step.lines) {
        if (isBarkLine(l)) continue; // G-09's, subtitled as barks.ts has them
        const text = VOICE.get(l)!.text;
        const want = text?.replace(/\s+/g, ' ').trim() || null; // a transcript of white space only: no words
        expect(CAMPAIGN_TEXT[l], l).toBe(want);
        expect(subtitleOf(l), l).toEqual(want ? { speaker: step.speaker, text: want } : null);
      }
    }
    // the wordless chime: no subtitle
    expect(subtitleOf(g === II ? 'c2s03t5a' : 'c3s03t5a')).toBeNull();
  });

  it('no campaign line of II-III is a bark — \'mute barks\' leaves them be — but G-09\'s two', () => {
    for (const l of [...linesOf(II), ...linesOf(III)]) expect(isBark(l), l).toBe(isBarkLine(l));
  });
});

describe('the runner on II and III', () => {
  it('plays each challenge through: every line in order, then it is done and says what it opened', () => {
    expect(playThrough(II)).toEqual(linesOf(II));
    expect(notes).toContain('Challenge II complete! Challenge Ground III is open to you.');
    Object.assign(campaignRun, { ground: null, beat: -1, asked: false, failed: false });
    expect(playThrough(III)).toEqual(linesOf(III));
    expect(notes).toContain('Challenge III complete! Challenge Ground IV is open to you.');
    expect([campaignObjective(II, game().campaign), campaignObjective(III, game().campaign)]).toEqual([null, null]);
  });

  it('G-09\'s two lines of Cedric\'s are left out once heard this session', () => {
    barked.add('c2s01t2a');
    barked.add('c2s02t4a');
    expect(playThrough(II)).toEqual(linesOf(II).filter((l) => !isBarkLine(l)));
  });

  it('with a line that cannot be had nothing stops: it is passed', () => {
    const t = setup(II);
    t.voice.missing.add('c2s01t1a');
    t.frame();
    t.frame();
    expect([at(II), t.said]).toEqual([1, ['c2s01t1a']]);
  });

  it('a save loaded mid-challenge loads at home and, back on the ground, resumes at the line it was saying', () => {
    const line = CAMPAIGN_BEATS[III].findIndex((b) => 'line' in b && b.line === 'c3s02t1b');
    useGameStore.setState({ campaign: { 'challenge-1': 999, [II]: CAMPAIGN_BEATS[II].length, [III]: line } });
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    game().newGame(HERO);
    game().loadFromSave(save);
    expect([game().destination, game().campaign[III]]).toEqual([null, line]);
    game().travelTo(III);
    expect(game().destination).toBe(III);
    const t = setup(III);
    t.frame();
    expect(t.said).toEqual(['c3s02t1b']);
  });

  it('Richard stands at each ground while its challenge runs — one of him — and goes home when it is done', () => {
    for (const g of [II, III]) {
      const here = castIn(g, [], {}).filter((n) => n.id === 'richard');
      const s = CAMPAIGN[g].cast.richard;
      expect(here.map((n) => [n.world, n.x, n.z, n.yaw])).toEqual([[g, ORIGIN[g].x + s.x, ORIGIN[g].z + s.z, s.yaw]]);
      expect(castIn(g, [], { [g]: CAMPAIGN_BEATS[g].length }).some((n) => n.id === 'richard')).toBe(false);
      const revealed = NPC_BY_ID.richard.revealAfterQuest ? [NPC_BY_ID.richard.revealAfterQuest] : [];
      expect(castIn(NPC_BY_ID.richard.world ?? null, revealed, { [g]: 0 }).filter((n) => n.id === 'richard')).toEqual([NPC_BY_ID.richard]);
    }
  });
});

describe('Challenge II: the wall at its site', () => {
  const o = ORIGIN[II];
  const site = (): CampaignSite => {
    const w = CAMPAIGN_BEATS[II][waitBeat(II, 'build')];
    return ('wait' in w && 'build' in w.wait ? w.wait.site : undefined)!;
  };

  it('c2_wall\'s entry: a straight wall of mc006\'s size, in Walls, costed in real items, open to a new player — at II alone', () => {
    const w = BUILDABLE_BY_ID.c2_wall;
    expect(w).toMatchObject({ category: 'walls', size: BUILDABLE_BY_ID.mc006.size, stackable: true, model: '/assets/props/lab/c2_wall.glb' });
    expect(w.requiresUnlock).toBeUndefined();
    expect(w.onlyAt).toBe(II);
    expect(labAssetId('c2_wall')).toBe('c2_wall');
    expect(w.pushable).toBeUndefined();
  });

  it('credits the step only for a c2_wall finished on its site at this ground', () => {
    const t = setup(II);
    const beat = waitBeat(II, 'build');
    useGameStore.setState({ campaign: { [II]: beat } });
    const s = site();
    const sx = o.x + s.x, sz = o.z + s.z;
    const tries: [string, PlacedBuilding][] = [
      ['off its site', put('a', 'c2_wall', sx + s.r + 1, sz, II, ROAD)],
      ['not finished', { ...put('b', 'c2_wall', sx, sz, II, ROAD), built: 0.5 }],
      ['another wall', put('c', 'mc006', sx, sz, II, ROAD)],
      ['another world\'s', put('d', 'c2_wall', sx, sz, III, ROAD)],
    ];
    for (const [why, b] of tries) {
      useGameStore.setState({ buildings: [b] });
      t.frame();
      expect(at(II), why).toBe(beat);
    }
    useGameStore.setState({ buildings: [put('e', 'c2_wall', sx + s.r - 0.5, sz, II, ROAD)] });
    t.frame();
    expect(at(II)).toBe(beat + 1);
    t.frame();
    expect(t.said).toEqual(['c2s03t5a']);
  });

  it('built the game\'s way: claimed elsewhere on the ground, placed on the site (which lies outside that claim), hammered up', () => {
    const t = setup(II);
    const beat = waitBeat(II, 'build');
    useGameStore.setState({ campaign: { [II]: beat }, inventory: { ...game().inventory, stone: 40 } });
    game().claimWorld(II, o.x, o.z - 90, ROAD); // at the road's foot, for a Trial, before this wave
    const s = site();
    const sx = o.x + s.x, sz = o.z + s.z;
    // the site is far outside the claim: only the challenge's piece, only while the step waits on it, may stand there
    expect(game().evalPlacement('mc006', sx, sz, 0).valid).toBe(false);
    expect(game().evalPlacement('c2_wall', sx + s.r + 2, sz, 0).valid).toBe(false);
    expect(game().evalPlacement('c2_wall', sx, sz, 0)).toEqual({ y: ROAD, valid: true });
    expect(campaignBuildSite(II, { [II]: beat - 1 }, 'c2_wall')).toBeNull();
    expect(game().placeBuilding('c2_wall', sx, sz, 0)).toBe(true);
    const b = game().buildings.at(-1)!;
    expect([b.type, b.world, b.built]).toEqual(['c2_wall', II, 0]);
    t.frame();
    expect(at(II)).toBe(beat); // a site laid is not a wall raised
    // the hammer, from where the player stands looking at it: offered at the destination, swung until it stands
    for (let i = 0; i < 40 && (game().buildings.at(-1)!.built ?? 0) < 1; i++) {
      const target = offered(sx, sz + 3, ROAD, sx, ROAD + 1.4, sz);
      expect(target).toEqual(['construct', expect.stringMatching(/^Build the Challenge Wall \(\d+%\)$/)]);
      performAction(ACTION_CTX, findTarget({ camera, pos: { current: camera.position.clone() } }, game())!, game());
    }
    t.frame();
    expect(at(II)).toBe(beat + 1);
  });

  it('the site is marked while the step waits on it — and not while a Trial holds the story', () => {
    const beat = waitBeat(II, 'build');
    const s = site();
    expect(campaignMark(II, { [II]: beat })).toEqual({ trigger: 'build', type: 'c2_wall', x: o.x + s.x, z: o.z + s.z, r: s.r });
    expect(campaignMark(II, { [II]: beat - 1 })).toBeNull();
    expect(campaignMark(II, { [II]: CAMPAIGN_BEATS[II].length })).toBeNull();
    try {
      startTrial(II);
      expect(campaignMark(II, { [II]: beat })).toBeNull();
    } finally {
      gatherChallengeState.active = false;
    }
  });
});

const ACTION_CTX = { grounded: { current: true }, pos: { current: new THREE.Vector3() }, talkCooldown: { current: 0 },
  vel: { current: new THREE.Vector3() }, yaw: { current: 0 } };

describe('Challenge III: the cannon pushed up onto the raised platform', () => {
  const o = ORIGIN[III];
  /** Challenge Ground III as whoever walks on it finds it, for as long as `goes` takes */
  async function onItsGround(goes: () => void) {
    const mounted = await mountScene(createElement('group', { position: [o.x, 0, o.z] }, createElement(ChallengeGround, { dest: WORLD_DESTINATION_BY_ID[III] })));
    mounted.scene.updateMatrixWorld(true);
    goes();
    await mounted.unmount();
  }
  /** the way up the ramp, from the road: along the middle of it, to the east */
  const upTheRamp = { x: o.x + 1, y: ROAD + EYE_HEIGHT, z: o.z + RAISED.z };

  it('c3_cannon\'s entry: the Cannon\'s size, in Defense with the pieces that push, pushed as itself and no ram', () => {
    const c = BUILDABLE_BY_ID.c3_cannon;
    expect(c).toMatchObject({ category: 'defense', size: BUILDABLE_BY_ID.cannon.size, model: '/assets/props/lab/c3_cannon.glb' });
    expect(c.pushable).toEqual({ name: 'the Cannon' });
    expect(c.requiresUnlock).toBeUndefined();
    expect(c.onlyAt).toBe(III);
    expect([BUILDABLE_BY_ID.warcart.pushable?.rams, BUILDABLE_BY_ID['oc6096-1'].pushable?.rams]).toEqual([true, true]);
  });

  it('at a destination a piece of the ground\'s own is worked — a site built, a cart pushed — before the way home', () => {
    useGameStore.setState({ destination: III });
    const x = o.x, z = o.z - 60;
    // on the base each of these was 'Return home'
    useGameStore.setState({ buildings: [{ ...put('c1', 'c3_cannon', x, z, III, ROAD), built: 0 }] });
    expect(offered(x, z + 2.5, ROAD, x, ROAD + 1.2, z)).toEqual(['construct', 'Build the Field Cannon (0%)']);
    useGameStore.setState({ buildings: [put('c1', 'c3_cannon', x, z, III, ROAD)] });
    expect(offered(x, z + 2.5, ROAD, x, ROAD + 1.2, z)).toEqual(['push_cart', 'Push the Cannon']);
    useGameStore.setState({ buildings: [put('h1', 'bladecart', x, z, III, ROAD)] });
    expect(offered(x, z + 2.5, ROAD, x, ROAD + 1.2, z)).toEqual(['hitch_cart', 'Hitch the cart']);
    // anything else placed there, another world's piece at the spot, or none: the way home, as before
    for (const b of [put('w1', 'stonewall', x, z, III, ROAD), put('c2', 'c3_cannon', x, z, II, ROAD)]) {
      useGameStore.setState({ buildings: [b] });
      expect(offered(x, z + 2.5, ROAD, x, ROAD + 1.2, z), b.id).toEqual(['travel_return', 'Return home']);
    }
  });

  it('with Tam at his side (he follows at 2 m, inside the 3.4 m he is greeted from), E still lets go of the cannon', () => {
    useGameStore.setState({ destination: III, companionRecruited: true, buildings: [put('c1', 'c3_cannon', o.x + 37, o.z - 6, III, ROAD)] });
    const p = { x: o.x + 37, z: o.z - 3.5 };
    const tam = vi.spyOn(agentManager, 'get').mockImplementation(((id: string) =>
      (id === COMPANION_ID ? { position: { x: p.x + 1.8, z: p.z } } : undefined)) as never);
    try {
      // nothing held: E greets him, as ever
      expect(offered(p.x, p.z, ROAD, p.x + 1.8, ROAD + 1, p.z)).toEqual(['talk_companion', 'Talk to Tam']);
      cartState.pushingId = 'c1';
      expect(offered(p.x, p.z, ROAD, p.x + 1.8, ROAD + 1, p.z)).toEqual(['push_cart', 'Let go of the Cannon']);
    } finally {
      tam.mockRestore();
      cartState.pushingId = null;
    }
  });

  it('E takes it up and sets it down, said as the Cannon; it rolls up the ramp before whoever pushes it, and stands on the platform', async () => {
    const p = { ...upTheRamp };
    useGameStore.setState({ destination: III, buildings: [put('c1', 'c3_cannon', p.x + 2.5, p.z, III, ROAD)] });
    await onItsGround(() => {
      performAction(ACTION_CTX, { id: 'c1', kind: 'push_cart', duration: 0, actionable: true, label: '' }, game());
      expect([cartState.pushingId, notes.at(-1)]).toEqual(['c1', 'You push the Cannon.']);
      expect(offered(p.x, p.z, 0, p.x + 5, 1, p.z)).toEqual(['push_cart', 'Let go of the Cannon']);
      const heights: number[] = [];
      pushEast(p, 27, () => heights.push(cartLivePos.c1.y));
      expect([heights[0], heights.at(-1), p.y - EYE_HEIGHT]).toEqual([expect.closeTo(ROAD), expect.closeTo(PLATFORM), expect.closeTo(PLATFORM)]);
      // a plate at a time: no leap from the foot of it to the top
      heights.slice(1).forEach((y, i) => expect(Math.abs(y - heights[i])).toBeLessThan(0.15));
      performAction(ACTION_CTX, { id: 'c1', kind: 'push_cart', duration: 0, actionable: true, label: '' }, game());
      const c = game().buildings[0];
      expect([cartState.pushingId, notes.at(-1), c.z, +c.y!.toFixed(2)]).toEqual([null, 'You set the Cannon down.', p.z, PLATFORM]);
      expect(c.x).toBeGreaterThan(p.x + 2);
      expect(c.yaw).toBeCloseTo(Math.PI / 2, 9); // its muzzle (its model's +z) to the east, the way they went
    });
  });

  it('at home a cart is set down on the ground, turned the way it went, and the rams\' words are their own', () => {
    useGameStore.setState({ buildings: [put('r1', 'warcart', 150, 150, null, 0.25)] });
    performAction(ACTION_CTX, { id: 'r1', kind: 'push_cart', duration: 0, actionable: true, label: '' }, game());
    expect(notes.at(-1)).toBe('You push the battering ram. Walk it into a gate!');
    expect(offered(150, 152.5, 0, 150, 1.2, 150)).toEqual(['push_cart', 'Let go of the Battering Ram']);
    carryCarts(game(), { x: 150, y: EYE_HEIGHT, z: 147 }, 0, false, EYE_HEIGHT);
    const z = 147 - 0.6 - halvesOf('warcart').along;
    expect(cartLivePos.r1).toEqual({ x: 150, y: 0, z: expect.closeTo(z, 9), turn: Math.PI / 2 }); // (its axes are at its model's +x)
    performAction(ACTION_CTX, { id: 'r1', kind: 'push_cart', duration: 0, actionable: true, label: '' }, game());
    expect(notes.at(-1)).toBe('You set the ram down.');
    expect(game().buildings[0]).toMatchObject({ x: 150, z: expect.closeTo(z, 9), y: 0, rot: 1, yaw: Math.PI / 2 });
  });

  it('a ram batters what it is run into; the cannon, pushed into the same wall, does not', () => {
    for (const [type, battered] of [['warcart', true], ['c3_cannon', false]] as const) {
      useGameStore.setState({ buildings: [put('w1', 'stonewall', 150, 140), put('k1', type, 150, 146)], buildingHp: {} });
      cartState.pushingId = 'k1';
      now += 5000;
      carryCarts(game(), { x: 150, y: EYE_HEIGHT, z: 141.8 + 0.5 }, 0, false, EYE_HEIGHT); // its head 0.5 m off the wall's face
      expect(game().buildingHp.w1 !== undefined, type).toBe(battered);
      resetCarts();
    }
  });

  it('the placement completes only with the cannon set down on the marked spot, up on the platform — not beside it, not at its foot, not while pushed', () => {
    const t = setup(III);
    const beat = waitBeat(III, 'place');
    useGameStore.setState({ campaign: { [III]: beat } });
    const w = placeWait();
    const sx = o.x + w.site.x, sz = o.z + w.site.z;
    const tries: [string, PlacedBuilding][] = [
      ['beside the spot, on the platform', put('a', 'c3_cannon', sx + w.site.r + 1, sz, III, PLATFORM)],
      ['on the spot at the platform\'s foot (built there, from a claim on the ground)', put('b', 'c3_cannon', sx, sz, III, ROAD)],
      ['another piece', put('c', 'cannon', sx, sz, III, PLATFORM)],
    ];
    for (const [why, b] of tries) {
      useGameStore.setState({ buildings: [b] });
      t.frame();
      expect(at(III), why).toBe(beat);
    }
    useGameStore.setState({ buildings: [put('d', 'c3_cannon', sx, sz, III, PLATFORM)] });
    cartState.pushingId = 'd'; // taken up again from where it lies: not set down
    t.frame();
    expect(at(III)).toBe(beat);
    cartState.pushingId = null;
    t.frame();
    expect(at(III)).toBe(beat + 1);
  });

  it('pushed from the road up the ramp onto the marked spot, and set down: the challenge goes on', async () => {
    const t = setup(III), p = { ...upTheRamp };
    const beat = waitBeat(III, 'place');
    useGameStore.setState({ campaign: { [III]: beat }, buildings: [put('c1', 'c3_cannon', p.x + 2.5, p.z, III, ROAD)] });
    expect(campaignMark(III, game().campaign)).toMatchObject({ trigger: 'place', type: 'c3_cannon' });
    await onItsGround(() => {
      performAction(ACTION_CTX, { id: 'c1', kind: 'push_cart', duration: 0, actionable: true, label: '' }, game());
      pushEast(p, 28, t.frame);
      expect(at(III)).toBe(beat); // still pushed
      performAction(ACTION_CTX, { id: 'c1', kind: 'push_cart', duration: 0, actionable: true, label: '' }, game());
      t.frame();
      expect(at(III)).toBe(beat + 1);
      t.frame();
      expect(t.said).toEqual(['c3s03t5a']);
    });
  });
});

/** a stand-in Web Audio, as campaign.test.ts's */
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

describe('the challenges\' pieces are their grounds\' alone', () => {
  // the wall is mc006 without mc006's unlock, for less; the cannon the Cannon without smithing or iron, and one that
  // fires at raiders and pushes as well: open to a new player for the challenge, so placeable nowhere else
  const rich = () => useGameStore.setState({
    unlocks: ['mining', 'smithing', 'keep'], inventory: { ...game().inventory, stone: 80, plank: 40, iron_bar: 10, wood: 40 },
  });

  it('each piece a challenge waits on (a build or a place) is that ground\'s alone, and no other piece is anyone\'s', () => {
    const waited = Object.fromEntries([II, III].flatMap((g) => CAMPAIGN_BEATS[g].flatMap((b) => {
      if (!('wait' in b)) return [];
      return 'build' in b.wait ? [[b.wait.build, g]] : 'place' in b.wait ? [[b.wait.place, g]] : [];
    })));
    expect(waited).toEqual({ c2_wall: II, c3_cannon: III });
    // G-13 · and Challenge IV's engines, which its challenge stands there (fixtures, placed by no one: campaign4.test.ts)
    expect(Object.fromEntries(BUILDABLES.filter((b) => b.onlyAt && !b.fixture).map((b) => [b.id, b.onlyAt]))).toEqual(waited);
    // (nor the gatehouse of a castle's walls: data/keep.ts raises it, on its socket)
    const nowhere = BUILDABLES.filter((x) => !x.onlyAt && ![null, II, III].every((d) => buildableHere(x, d)));
    expect(nowhere.map((b) => [b.id, b.fixture])).toEqual([['gatehouse', true]]);
    expect([null, II, III].map((d) => buildableHere(BUILDABLE_BY_ID.c2_wall, d))).toEqual([false, true, false]);
    expect([null, II, III].map((d) => buildableHere(BUILDABLE_BY_ID.c3_cannon, d))).toEqual([false, false, true]);
  });

  it('at home neither is placed — where mc006 and the Cannon are — and nothing is spent', () => {
    rich();
    const spot = Array.from({ length: 121 }, (_, i) => [(i % 11) * 4 - 20, Math.floor(i / 11) * 4 - 20]).find(([x, z]) =>
      game().evalPlacement('mc006', x, z, 0).valid && game().evalPlacement('cannon', x, z, 0).valid)!;
    expect(spot).toBeDefined();
    const [x, z] = spot;
    expect(game().evalPlacement('c2_wall', x, z, 0).valid).toBe(false);
    expect(game().evalPlacement('c3_cannon', x, z, 0).valid).toBe(false);
    const before = { buildings: game().buildings.length, inventory: { ...game().inventory } };
    expect(game().placeBuilding('c2_wall', x, z, 0)).toBe(false);
    expect(game().placeBuilding('c3_cannon', x, z, 0)).toBe(false);
    expect(game().placeRow('c2_wall', [{ x, z }, { x: x + 8, z }], 0)).toBe(0);
    expect({ buildings: game().buildings.length, inventory: game().inventory }).toEqual(before);
    expect(game().placeBuilding('mc006', x, z, 0)).toBe(true); // the control: the spot takes a piece
  });

  it('on each ground, on its claim, only its own: the wall at II and not III, the cannon at III and not II', () => {
    rich();
    for (const [g, own, other] of [[II, 'c2_wall', 'c3_cannon'], [III, 'c3_cannon', 'c2_wall']]) {
      useGameStore.setState({ destination: g, campaign: { 'challenge-1': 999 } });
      game().claimWorld(g, ORIGIN[g].x, ORIGIN[g].z - 90, ROAD);
      const x = ORIGIN[g].x, z = ORIGIN[g].z - 90;
      expect(game().evalPlacement(own, x, z, 0).valid, `${own} at ${g}`).toBe(true);
      expect(game().evalPlacement(other, x, z, 0).valid, `${other} at ${g}`).toBe(false);
    }
  });

  it('the cannon is built beside its mark on the platform, but not on it: it is to be pushed there', () => {
    rich();
    const { site } = placeWait(), x = ORIGIN[III].x + site.x, z = ORIGIN[III].z + site.z, beside = x - site.r - 1;
    useGameStore.setState({ destination: III, campaign: { [III]: waitBeat(III, 'build') } });
    game().claimWorld(III, x, z, PLATFORM);
    expect(game().placeBuilding('c3_cannon', x, z, 0)).toBe(false);
    expect(notes.at(-1)).toBe('You are to push it to that spot, so put it down somewhere else.');
    expect(game().evalPlacement('stonewall', x, z, 0).valid).toBe(true); // the control: the spot takes a piece
    expect(game().placeBuilding('c3_cannon', beside, z, 0)).toBe(true);
    game().pickupBuilding(game().buildings[0].id);
    expect(game().finishMove(x, z, 0)).toBe(false);
    expect(game().finishMove(beside, z, 0)).toBe(true);
    // nobody asks for it any more
    useGameStore.setState({ campaign: { [III]: 999 } });
    expect(game().evalPlacement('c3_cannon', x, z, 0).valid).toBe(true);
  });
});

describe('on the real voice channel', () => {
  beforeEach(() => {
    Object.assign(web, { started: [], sources: [] });
    vi.stubGlobal('window', {});
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('fetch', (url: string) => Promise.resolve({ ok: true, status: 200, arrayBuffer: () => Promise.resolve({ url }) }));
  });
  afterEach(() => { audio.stopVoice(); vi.unstubAllGlobals(); });

  it.each([II, III])("%s, under 'mute barks': every campaign line played, all the way through, G-09's left out — and no cut line ever", async (g) => {
    audio.barksMuted = true;
    const t = setup(g);
    const deps: CampaignDeps = { ...t.deps, voice: audio };
    for (let guard = 0; guard < 300 && !campaignDone(g, game().campaign); guard++) {
      tickCampaign(game(), deps);
      await settle();
      if (campaignDone(g, game().campaign)) break;
      const beat = CAMPAIGN_BEATS[g][at(g)];
      if ('wait' in beat) satisfy(g, t, beat.wait);
      else if (audio.voiceLine) web.sources.at(-1)?.onended?.();
    }
    expect(campaignDone(g, game().campaign)).toBe(true);
    const said = web.started.map((u) => u.split('/').pop()!.replace('.wav', ''));
    expect(said).toEqual(linesOf(g).filter((l) => !isBarkLine(l)));
    expect(said.filter((l) => l in CUT_LINES)).toEqual([]);
  });
});
