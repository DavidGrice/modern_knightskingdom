import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import MANIFEST from '@/game/data/assetManifest.json';
import { audio } from '@/lib/audio';
import { isBark } from '@/lib/audioCatalog';
import { useGameStore } from './store/gameStore';
import { useEnemyStore } from './combat';
import { combatState } from './combat/state';
import { walkClip } from './combat/fightClips';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { BUILDABLES, BUILDABLE_BY_ID, buildableHere, labAssetId, maxHpFor } from './data/buildables';
import { NPC_BY_ID, castIn } from './data/npcs';
import {
  CAMPAIGN, CAMPAIGN_BEATS, CAMPAIGN_TEXT, CUT_LINES, campaignDone, destinationOpen, isBarkLine, lockReason,
  type CampaignTower, type CampaignTrigger,
} from './data/campaign';
import {
  campaignColumn, campaignEnginesToStand, campaignObjective, campaignRun, campaignTower, tickCampaign, type CampaignDeps,
} from './campaign';
import {
  clearTower, columnAt, columnState, marchColumn, raiseTower, rollTower, strikeTower, towerState, towerStruck,
} from './campaignSiege';
import { crewState, leaveEngine, manEngine } from './crew';
import { ballBursts, explodeBall, fireCannon, useSiegeStore, type Cannonball } from './siege';
import { findTarget } from './interaction/findTarget';
import { holdToAct, type HoldCtx } from './interaction/holdToAct';
import { performAction } from './interaction/performAction';
import { useAppStore } from './store/appStore';
import { crewEngine } from './playerPhysics/locomotion';
import { resetBarks, wasBarked } from './barks';
import { subtitleOf } from './subtitles';
import { joustChallengeState, isJoustChallenge } from './challengeModes';
import { TRIALS, startTrial, trialOf, trialRunning } from './trials';
import type { CharacterConfig, PlacedBuilding, SaveGame } from './types';
import { gameClock } from './clock';

// G-13 · Richard's Challenge IV. The goldens first: crewing and firing an engine, what a cannonball's burst hurts, the
// Trial at Challenge Ground IV and the travel lock as they were before this wave (written and run on the base), each
// with what this wave changed in it on purpose said where it changed.

// The lab's capabilities come from public/assets at run time, which CI has not got: the engines are given here as the
// lab (with labCapabilities.ts's own overrides, labCapabilities.test.ts) charts them — the Defense Catapult crewed
// standing, the Wall Cannon fired where it stands; and this wave's: Richard's cannon (c3_cannon's mesh) and the mobile
// trebuchet (oc6032), each crewed standing
const FIRES = new Set(['oc6032b2', 'oc6096b4', 'c3_cannon', 'cannon', 'oc6032']);
const CREWED = new Set(['oc6032b2', 'c3_cannon', 'oc6032']);
vi.mock('./data/labCapabilities', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./data/labCapabilities')>()),
  labCanFire: (id: string | undefined) => !!id && FIRES.has(id),
  labCanOccupy: (id: string | undefined) => !!id && CREWED.has(id),
  labSiegeRole: (id: string | undefined) => (id === 'oc6032b2' || id === 'oc6032' ? 'catapult' : id && FIRES.has(id) ? 'cannon' : null),
}));

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const IV = 'challenge-4';
const V = 'challenge-5';
const O = WORLD_DESTINATION_BY_ID[IV].origin;
/** how high its road lies (data/campaign.places.test.ts measures it) */
const ROAD = 0.51;
let notes: string[] = [];
let now = 900_000;

beforeEach(() => {
  vi.spyOn(gameClock, 'now').mockImplementation(() => now);
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], notify: (m: string) => { notes.push(m); } } as never);
  useSiegeStore.setState({ balls: [] });
  useEnemyStore.setState({ enemies: [] } as never);
  leaveEngine();
  clearTower();
  resetBarks();
  combatState.lmbDown = false;
  Object.assign(campaignRun, { ground: null, beat: -1, asked: false, failed: false });
  notes = [];
  now += 10_000;
});
afterEach(() => {
  vi.restoreAllMocks();
  leaveEngine();
  clearTower();
  combatState.lmbDown = false;
  audio.barksMuted = false;
});

/** a finished piece written straight into the store */
const put = (id: string, type: string, x: number, z: number, world: string | null = null, y = 0, rot: PlacedBuilding['rot'] = 0): PlacedBuilding =>
  ({ id, type, x, z, y, rot, built: 1, world });
const camera = new THREE.PerspectiveCamera();
/** what the player is offered standing at (x, z) with his eye 1.6 above `y`, looking at (lx, ly, lz) */
function offered(x: number, z: number, y: number, lx: number, ly: number, lz: number) {
  camera.position.set(x, y + 1.6, z);
  camera.lookAt(lx, ly, lz);
  camera.updateMatrixWorld(true);
  const t = findTarget({ camera, pos: { current: camera.position.clone() } }, game());
  return t && [t.kind, t.label];
}
/** one frame crewing the engine: where the player is put, and the shot the attack button looses */
function crewFrame(yaw: number) {
  const pos = { current: new THREE.Vector3() };
  crewEngine(game(), pos, { current: yaw }, { current: false }, { current: new THREE.Vector3() }, { current: 0 }, 1 / 60);
  return pos.current;
}
const ball = (x: number, z: number, world: string | null, byPlayer = true, y = 0.1): Cannonball =>
  ({ id: 1, pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, byPlayer, world });

describe('golden: before this wave (and what it changed on purpose)', () => {
  it('manEngine takes the engine\'s own place — absolute, at a destination too — and the crew stands behind it, at its height', () => {
    const cat = put('k1', 'oc6032b2', O.x + 10, O.z - 40, IV, ROAD);
    useGameStore.setState({ buildings: [cat], destination: IV });
    manEngine(cat, 'standing', 0, 5.08, 4.1);
    expect([crewState.engineId, crewState.x, crewState.z, crewState.mode]).toEqual(['k1', O.x + 10, O.z - 40, 'standing']);
    const at = crewFrame(0); // yaw 0 looks -z: the crew stands on +z of it
    expect([at.x, +(at.z - cat.z).toFixed(2), +(at.y - ROAD).toFixed(2)]).toEqual([O.x + 10, +(5.08 / 2 + 1).toFixed(2), 2.46]);
  });

  it('a crewed shot is the player\'s, in the engine\'s world, from its height, along the look; one stone each, none without', () => {
    const cat = put('k1', 'oc6032b2', O.x + 10, O.z - 40, IV, ROAD);
    useGameStore.setState({ buildings: [cat], destination: IV, inventory: { ...game().inventory, stone: 1 } });
    manEngine(cat, 'standing', 0, 5.08, 4.1);
    combatState.lmbDown = true;
    crewFrame(Math.PI); // looking +z
    const [b] = useSiegeStore.getState().balls;
    expect([b.byPlayer, b.world, b.pos.x, +(b.pos.z - cat.z).toFixed(2), b.pos.y, b.vel.y]).toEqual([true, IV, O.x + 10, 1.2, ROAD + 1.1, 4.5]);
    expect(game().inventory.stone ?? 0).toBe(0);
    crewFrame(Math.PI);
    expect(useSiegeStore.getState().balls.length).toBe(1); // no stone left: nothing loosed
    // an engine firing on its own (Emplacements.tsx) is not the player's
    useGameStore.setState({ inventory: { ...game().inventory, stone: 1 } });
    fireCannon(put('c1', 'cannon', 0, 0), false);
    expect(useSiegeStore.getState().balls.at(-1)!.byPlayer).toBe(false);
  });

  it('man_engine is offered at home — CHANGED: at a destination the same engine is manned too (E was the way home)', () => {
    useGameStore.setState({ buildings: [put('k1', 'oc6032b2', 150, 150)] });
    expect(offered(150, 152.5, 0, 150, 1.2, 150)).toEqual(['man_engine', 'Man the Defense Catapult']);
    useGameStore.setState({ destination: IV, buildings: [put('k1', 'oc6032b2', O.x, O.z - 40, IV, ROAD)] });
    // on the base: ['travel_return', 'Return Home']
    expect(offered(O.x, O.z - 37.5, ROAD, O.x, ROAD + 1.2, O.z - 40)).toEqual(['man_engine', 'Man the Defense Catapult']);
    // and one that fires where it stands is fired there, by its stone, as at home
    useGameStore.setState({ buildings: [put('w1', 'oc6096b4', O.x, O.z - 40, IV, ROAD)], inventory: { ...game().inventory, stone: 0 } });
    expect(offered(O.x, O.z - 37.5, ROAD, O.x, ROAD + 1.2, O.z - 40)).toEqual(['cannon', 'Wall Cannon needs a stone ball']);
    // another world's engine at the spot, or none: the way home, as before
    useGameStore.setState({ buildings: [put('k1', 'oc6032b2', O.x, O.z - 40, null, ROAD)] });
    expect(offered(O.x, O.z - 37.5, ROAD, O.x, ROAD + 1.2, O.z - 40)).toEqual(['travel_return', 'Return Home']);
  });

  it('a burst hurts the enemies within 4.5 m and the buildings of its own world within 3.2 m — nothing else', () => {
    useEnemyStore.getState().spawn('bandit', O.x + 3, O.z - 40, false, undefined, false, false, 1, false, IV);
    useEnemyStore.getState().spawn('bandit', O.x + 6, O.z - 40, false, undefined, false, false, 1, false, IV);
    const [near, far] = useEnemyStore.getState().enemies;
    const hp = [near.hp, far.hp];
    useGameStore.setState({ buildings: [put('w1', 'stonewall', O.x + 2, O.z - 40, IV, ROAD), put('w2', 'stonewall', O.x + 2, O.z - 40, null)] });
    explodeBall(ball(O.x, O.z - 40, IV, true, ROAD + 0.1));
    expect([hp[0] - near.hp, hp[1] - far.hp]).toEqual([6, 0]);
    expect(maxHpFor('stonewall') - game().buildingHp.w1).toBe(18);
    expect(game().buildingHp.w2).toBeUndefined();
  });

  it('Challenge Ground IV runs the Joust Gauntlet as its Trial (unchanged)', () => {
    expect([trialOf(IV), isJoustChallenge(IV)]).toEqual(['joust', true]);
    try {
      expect(startTrial(IV)).toBe(TRIALS.joust.toast);
      expect([trialRunning(IV), joustChallengeState.destId]).toEqual([true, IV]);
    } finally {
      joustChallengeState.active = false;
    }
  });

  it('the travel lock: V opened once IV had been visited — CHANGED: once Challenge IV is done; the grandfather rule holds', () => {
    const done = { 'challenge-1': 999, 'challenge-2': 999, 'challenge-3': 999 };
    expect(destinationOpen(V, [], done)).toBe(false);
    // so a wave-76.2 save that had been to IV (V open) but never to V finds V locked again until Challenge IV is done
    expect(destinationOpen(V, [IV], done)).toBe(false); // on the base: true
    expect(destinationOpen(V, [IV], { ...done, [IV]: CAMPAIGN_BEATS[IV].length - 1 })).toBe(false);
    expect(destinationOpen(V, [IV], { ...done, [IV]: CAMPAIGN_BEATS[IV].length })).toBe(true);
    expect(lockReason(V)).toBe("Opens once you finish Richard's Challenge IV at Challenge Ground IV."); // base: '… have been to …'
    // the grandfather rule: been to V, or progress there
    expect(destinationOpen(V, [V], {})).toBe(true);
    expect(destinationOpen(V, [], { [V]: 0 })).toBe(true);
    // and VI, which needs V — G-14a: scripted now, so its challenge done (campaign5.test.ts), not V been to
    expect(destinationOpen('challenge-6', [V], {})).toBe(false);
  });
});

const SCRIPT = CAMPAIGN[IV];
const TOWER = SCRIPT.tower!;
const LINES = SCRIPT.steps.flatMap((s) => s.lines);
const VOICE = new Map(MANIFEST.voices.map((v) => [v.id, v]));
const at = () => game().campaign[IV] ?? 0;
/** the beat the script waits on a trigger of this kind */
const waitBeat = (kind: 'man' | 'fire' | 'down') => CAMPAIGN_BEATS[IV].findIndex((b) => 'wait' in b && kind in b.wait);
/** the ground's own engine of a type, where its challenge stands it, on the road */
function engine(type: string): PlacedBuilding {
  const have = game().buildings.find((b) => b.world === IV && b.type === type);
  if (have) return have;
  const e = SCRIPT.engines!.find((x) => x.type === type)!;
  const b = put(`e_${type}`, type, O.x + e.x, O.z + e.z, IV, ROAD, e.rot);
  useGameStore.setState({ buildings: [...game().buildings, b] });
  return b;
}
/** the tower raised at the ground, on the road */
function raise(spec: CampaignTower = TOWER) {
  raiseTower(IV, spec);
  towerState.y = ROAD;
}
const ACTION_CTX = { grounded: { current: true }, pos: { current: new THREE.Vector3() }, talkCooldown: { current: 0 },
  vel: { current: new THREE.Vector3() }, yaw: { current: 0 } };

/** a stand-in voice channel (campaign23.test.ts's): what was asked for, in order; a line in `missing` fails */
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
function setup() {
  const { said, voice } = channel();
  const player = { x: O.x, z: O.z - 117.5 };
  const deps: CampaignDeps = { player, voice, heard: wasBarked, trialRunning: () => false };
  useGameStore.setState({ destination: IV });
  return { said, voice, player, deps, frame: () => tickCampaign(game(), deps) };
}
/** does what a wait asks, as the game's own events leave it: the engine manned, a shot loosed from it, the tower struck */
function satisfy(w: CampaignTrigger) {
  if ('man' in w || 'fire' in w) {
    const b = engine('man' in w ? w.man : w.fire);
    manEngine(b, 'standing', 0, 2.4, 1.5);
    if ('fire' in w) fireCannon(b, true, 0);
  } else if ('down' in w) {
    if (!towerState.active) raise();
    explodeBall(ball(towerState.x, towerState.z, IV, true, ROAD + 0.1));
  } else throw new Error(`no such wait in IV: ${JSON.stringify(w)}`);
}
function playThrough(t = setup()) {
  for (let guard = 0; guard < 300 && !campaignDone(IV, game().campaign); guard++) {
    t.frame();
    if (campaignDone(IV, game().campaign)) break;
    const beat = CAMPAIGN_BEATS[IV][at()];
    if ('wait' in beat) satisfy(beat.wait);
    else if (t.voice.voiceLine) t.voice.finish();
  }
  return t.said;
}

describe('the script', () => {
  it('every line is a G-13 line of the manifest, of challenge 4 — none of another challenge — each once', () => {
    for (const l of LINES) {
      expect(l.startsWith('c4s'), l).toBe(true);
      expect([l, VOICE.get(l)?.owner, VOICE.get(l)?.use]).toEqual([l, 'G-13', 'campaign']);
    }
    expect(new Set(LINES).size).toBe(LINES.length);
    expect(LINES.filter((l) => l in CUT_LINES)).toEqual([]);
  });

  it('the 31 lines the manifest gives G-13 are exactly the script\'s and the cut ones', () => {
    const g13 = MANIFEST.voices.filter((v) => v.owner === 'G-13').map((v) => v.id);
    expect(g13.length).toBe(31);
    const cut = Object.keys(CUT_LINES).filter((l) => l.startsWith('c4s'));
    expect([...LINES, ...cut].sort()).toEqual([...g13].sort());
    expect(MANIFEST.voices.filter((v) => v.id.startsWith('c4s')).every((v) => v.owner === 'G-13')).toBe(true);
  });

  it('says its lines in the original\'s order (ids ascending: scene, take, part)', () => {
    expect(LINES.length).toBeGreaterThan(1);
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
    // c4s02t1b has no transcript: its file is the wordless 4.3 s chime II and III play as a step is won (byte for
    // byte c2s03t5a's and c3s03t5a's), played here as the tower comes down — no subtitle
    expect(subtitleOf('c4s02t1b')).toBeNull();
  });

  it('no line of IV is a bark — \'mute barks\' leaves them be', () => {
    for (const l of LINES) expect([l, isBark(l), isBarkLine(l)]).toEqual([l, false, false]);
  });

  it('the engines, the tower\'s path and the column lie on the road (x -54 to 22, z -129 to -27), apart', () => {
    const onRoad = (x: number, z: number, hx = 0, hz = 0) => x - hx >= -54 && x + hx <= 22 && z - hz >= -129 && z + hz <= -27;
    for (const e of SCRIPT.engines!) {
      const [w, , d] = BUILDABLE_BY_ID[e.type].size;
      expect(onRoad(e.x, e.z, w / 2, d / 2), e.type).toBe(true);
    }
    const [tw, , td] = BUILDABLE_BY_ID[TOWER.type].size;
    for (const p of [TOWER.from, TOWER.to]) expect(onRoad(p.x, p.z, td / 2, tw / 2)).toBe(true); // it rolls along its width
    const col = SCRIPT.column!;
    expect(onRoad(col.from.x, col.from.z - (col.count - 1) * col.spacing) && onRoad(col.to.x, col.to.z)).toBe(true);
    // the tower's lane misses both engines and the column
    for (const x of [...SCRIPT.engines!.map((e) => e.x), col.from.x]) expect(Math.abs(x - TOWER.from.x)).toBeGreaterThan(td / 2 + 3);
  });
});

describe('the runner on IV', () => {
  it('plays it through: every line in order, then it is done and says what it opened', () => {
    expect(playThrough()).toEqual(LINES);
    expect(notes).toContain('Challenge IV complete! Challenge Ground V is open to you.');
    expect(campaignObjective(IV, game().campaign)).toBeNull();
  });

  it('with a line that cannot be had nothing stops: it is passed', () => {
    const t = setup();
    t.voice.missing.add('c4s01t1a');
    t.frame();
    t.frame();
    expect([at(), t.said]).toEqual([1, ['c4s01t1a']]);
  });

  it('a save loaded mid-challenge loads at home and, back on the ground, resumes at the line it was saying', () => {
    const line = CAMPAIGN_BEATS[IV].findIndex((b) => 'line' in b && b.line === 'c4s03t6b');
    useGameStore.setState({ campaign: { 'challenge-1': 999, 'challenge-2': 999, 'challenge-3': 999, [IV]: line } });
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    game().newGame(HERO);
    game().loadFromSave(save);
    expect([game().destination, game().campaign[IV]]).toEqual([null, line]);
    game().travelTo(IV);
    expect(game().destination).toBe(IV);
    const t = setup();
    t.frame();
    expect(t.said).toEqual(['c4s03t6b']);
  });

  it('Richard stands at IV while its challenge runs — one of him — and goes home when it is done', () => {
    const s = SCRIPT.cast.richard;
    expect(castIn(IV, [], {}).filter((n) => n.id === 'richard').map((n) => [n.world, n.x, n.z, n.yaw])).toEqual([[IV, O.x + s.x, O.z + s.z, s.yaw]]);
    expect(castIn(IV, [], { [IV]: CAMPAIGN_BEATS[IV].length }).some((n) => n.id === 'richard')).toBe(false);
    const revealed = NPC_BY_ID.richard.revealAfterQuest ? [NPC_BY_ID.richard.revealAfterQuest] : [];
    expect(castIn(NPC_BY_ID.richard.world ?? null, revealed, { [IV]: 0 }).filter((n) => n.id === 'richard')).toEqual([NPC_BY_ID.richard]);
  });

  it('the step manning the cannon passes only on the ground\'s own cannon manned', () => {
    const t = setup();
    const beat = waitBeat('man');
    useGameStore.setState({ campaign: { [IV]: beat } });
    const cannon = engine('c4_cannon');
    const elsewhere = { ...cannon, id: 'x1', world: null };
    useGameStore.setState({ buildings: [...game().buildings, elsewhere] });
    t.frame();
    expect(at(), 'none manned').toBe(beat);
    for (const [why, b] of [['the catapult', engine('c4_catapult')], ['another world\'s', elsewhere]] as const) {
      manEngine(b, 'standing', 0, 2, 2);
      t.frame();
      expect(at(), why).toBe(beat);
    }
    manEngine(cannon, 'standing', 0, 2, 2);
    t.frame();
    expect(at()).toBe(beat + 1);
  });

  it('the step firing the catapult passes only on a shot the player looses from the ground\'s catapult', () => {
    const t = setup();
    const beat = waitBeat('fire');
    useGameStore.setState({ campaign: { [IV]: beat } });
    const cannon = engine('c4_cannon'), cat = engine('c4_catapult');
    manEngine(cannon, 'standing', 0, 2, 2);
    fireCannon(cannon, true, 0); // the cannon's shot: not the catapult's
    t.frame();
    expect(at()).toBe(beat);
    manEngine(cat, 'standing', 0, 2, 2);
    t.frame();
    expect(at(), 'manned, not fired').toBe(beat);
    fireCannon(cat, false); // an engine firing on its own is not the player's shot
    t.frame();
    expect(at()).toBe(beat);
    fireCannon(cat, true, 0);
    t.frame();
    expect(at()).toBe(beat + 1);
  });

  it('Richard\'s soldiers march once the catapult\'s step is met — and on every visit after, the challenge done too', () => {
    const beat = waitBeat('fire');
    expect(SCRIPT.steps[CAMPAIGN_BEATS[IV][beat].step].march).toBe(true);
    expect(campaignColumn(IV, { [IV]: beat })).toBeNull();
    expect(campaignColumn(IV, { [IV]: beat + 1 })).toBe(SCRIPT.column);
    expect(campaignColumn(IV, { [IV]: CAMPAIGN_BEATS[IV].length })).toBe(SCRIPT.column);
    expect(campaignColumn('challenge-3', { 'challenge-3': 999 })).toBeNull();
  });
});

describe('Cedric\'s attack tower', () => {
  it('stands while the challenge has it out: from the start until it is brought down; not while a Trial holds the story', () => {
    const down = waitBeat('down');
    expect([0, down].map((b) => campaignTower(IV, { [IV]: b }))).toEqual([TOWER, TOWER]);
    expect([down + 1, CAMPAIGN_BEATS[IV].length].map((b) => campaignTower(IV, { [IV]: b }))).toEqual([null, null]);
    expect(campaignTower('challenge-3', { 'challenge-3': 0 })).toBeNull();
    try {
      startTrial(IV);
      expect(campaignTower(IV, { [IV]: 0 })).toBeNull();
    } finally {
      joustChallengeState.active = false;
    }
  });

  it('rolls its path at its speed, turned back at either end — on its path every frame, facing up it', () => {
    raise();
    const ax = O.x + TOWER.from.x, az = O.z + TOWER.from.z, bz = O.z + TOWER.to.z;
    const len = Math.hypot(TOWER.to.x - TOWER.from.x, TOWER.to.z - TOWER.from.z);
    expect([towerState.x, towerState.z, towerState.hp, towerState.dir]).toEqual([ax, az, TOWER.hp, 1]);
    rollTower(TOWER, 2);
    expect(towerState.z).toBeCloseTo(az + 2 * TOWER.speed); // up the road (+z): its path's start is its south end
    const zs: number[] = [];
    for (let i = 0; i < 3000; i++) {
      rollTower(TOWER, 1 / 30);
      expect(towerState.x).toBe(ax);
      zs.push(towerState.z);
    }
    expect(Math.min(...zs)).toBeGreaterThanOrEqual(az - 1e-9);
    expect(Math.max(...zs)).toBeLessThanOrEqual(bz + 1e-9);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(len, 1); // it went end to end
    expect(towerState.travel).toBeCloseTo(2 * TOWER.speed + (3000 * TOWER.speed) / 30, 3);
    expect(Math.cos(towerState.heading)).toBeCloseTo(-1); // a look yaw up its path, toward the castle (+z), either way it rolls
    // brought down, it rolls no more
    towerState.wrecked = true;
    const z = towerState.z;
    rollTower(TOWER, 5);
    expect(towerState.z).toBe(z);
  });

  it('its hit points: each blow takes its due, and the one that empties them brings it down', () => {
    raise({ ...TOWER, hp: 36 });
    const [x, z] = [towerState.x, towerState.z];
    expect(strikeTower(TOWER.type, x, ROAD + 1, z, IV, 0, 18)).toBe('hit');
    expect([towerState.hp, towerState.wrecked]).toEqual([18, false]);
    expect(strikeTower(TOWER.type, x, ROAD + 1, z, IV, 0, 18)).toBe('down');
    expect([towerState.hp, towerState.wrecked]).toEqual([0, true]);
    expect(strikeTower(TOWER.type, x, ROAD + 1, z, IV, 0, 18)).toBeNull(); // a wreck takes no more
    // the script's: one well-aimed shot (a building's blow, 18) brings it down — "a first class shot"
    expect(TOWER.hp).toBe(18);
  });

  it('its box: its length along its path (it rolls along its own width), its width across, its height — and nothing else', () => {
    raise();
    const [w, h, d] = BUILDABLE_BY_ID[TOWER.type].size;
    const { x, z } = towerState;
    expect(towerStruck(TOWER.type, x, ROAD + 5, z + w / 2 - 0.1, IV, 0)).toBe(true);
    expect(towerStruck(TOWER.type, x, ROAD + 5, z + w / 2 + 0.1, IV, 0)).toBe(false);
    expect(towerStruck(TOWER.type, x + d / 2 - 0.1, ROAD + 5, z, IV, 0)).toBe(true);
    expect(towerStruck(TOWER.type, x + d / 2 + 0.1, ROAD + 5, z, IV, 0)).toBe(false);
    expect(towerStruck(TOWER.type, x, ROAD + h + 0.1, z, IV, 0)).toBe(false); // over its top
    expect(towerStruck(TOWER.type, x, ROAD + 5, z, 'challenge-3', 0)).toBe(false); // another world's
    expect(towerStruck(TOWER.type, x + d / 2 + 1.5, ROAD + 0.1, z, IV, 2)).toBe(true); // a burst at its foot, within reach
  });

  it('a cannonball and a catapult\'s stone each bring it down, flown in from their engines; one aimed off it leaves it be', () => {
    for (const type of ['c4_cannon', 'c4_catapult']) {
      clearTower();
      useSiegeStore.setState({ balls: [] });
      raise();
      // the engine 15 m south of the tower, pointing up the road (rot 0: +z): off its lane by 15 m, then on it
      for (const [dx, hits] of [[15, false], [0, true]] as const) {
        const b = put(`f_${type}_${dx}`, type, towerState.x + dx, towerState.z - 15, IV, ROAD);
        fireCannon(b, true);
        const shot = useSiegeStore.getState().balls.at(-1)!;
        let burst = false;
        for (let i = 0; i < 400 && !burst; i++) { // Cannonballs.tsx's step, the road under it
          shot.vel.y -= 12 / 60;
          shot.pos.x += shot.vel.x / 60;
          shot.pos.y += shot.vel.y / 60;
          shot.pos.z += shot.vel.z / 60;
          burst = ballBursts(shot, ROAD);
        }
        expect(burst, `${type} ${dx}`).toBe(true);
        explodeBall(shot);
        expect(towerState.wrecked, `${type} ${dx === 0 ? 'on' : 'off'} its line`).toBe(hits);
      }
    }
    expect(notes).toContain('💥 Cedric\'s attack tower comes down — and its bomb goes off!');
  });

  it('a shot that reaches it in flight bursts against it; elsewhere a ball bursts on the ground under it — at a destination the bake\'s floor, not home\'s 0', () => {
    raise();
    const { x, z } = towerState;
    expect(ballBursts(ball(x, z, IV, true, ROAD + 6), ROAD)).toBe(true); // into the tower's side, 6 m up
    expect(ballBursts(ball(x + 30, z, IV, true, ROAD + 6), ROAD)).toBe(false); // in the air
    expect(ballBursts(ball(x + 30, z, IV, true, ROAD + 0.1), ROAD)).toBe(true); // on the road
    expect(ballBursts(ball(x + 30, z, IV, true, 0.1), undefined)).toBe(true); // home's ground, as ever
    expect(ballBursts(ball(x + 30, z, null, true, ROAD + 0.1), undefined)).toBe(false);
  });

  it('brought down by the player\'s shot, the step passes, and he is paid for it; an engine\'s own shot pays nothing', () => {
    const t = setup();
    const beat = waitBeat('down');
    useGameStore.setState({ campaign: { [IV]: beat } });
    raise();
    t.frame();
    expect(at()).toBe(beat);
    const xp = game().xp.combat ?? 0;
    explodeBall(ball(towerState.x, towerState.z, IV, true, ROAD + 0.1));
    expect((game().xp.combat ?? 0) - xp).toBe(25);
    t.frame();
    expect(at()).toBe(beat + 1);
    t.frame();
    expect(t.said).toEqual(['c4s02t1b']);
    clearTower();
    raise();
    const xp2 = game().xp.combat ?? 0;
    explodeBall(ball(towerState.x, towerState.z, IV, false, ROAD + 0.1));
    expect([towerState.wrecked, (game().xp.combat ?? 0) - xp2]).toEqual([true, 0]);
  });

  it('a new session forgets it: brought down, then a save taken before it loaded, or a New Game — the step waits on it again', () => {
    const beat = waitBeat('down');
    const campaign = { 'challenge-1': 999, 'challenge-2': 999, 'challenge-3': 999, [IV]: beat };
    useGameStore.setState({ campaign });
    const before = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    for (const next of ['load', 'new'] as const) {
      raise();
      explodeBall(ball(towerState.x, towerState.z, IV, true, ROAD + 0.1));
      expect(towerState.wrecked, next).toBe(true);
      // the store's own session start (store/sessionReset.ts), as Save & Quit and then Continue or New Game take it
      if (next === 'load') game().loadFromSave(before);
      else {
        game().newGame(HERO);
        useGameStore.setState({ campaign }); // that game come as far
      }
      expect([towerState.active, towerState.ground, towerState.wrecked, towerState.hp], next).toEqual([false, null, false, 0]);
      game().travelTo(IV);
      expect(game().destination, next).toBe(IV);
      expect(campaignTower(IV, game().campaign), next).toBe(TOWER); // to be raised again
      const t = setup();
      t.frame();
      t.frame();
      expect([at(), t.said], next).toEqual([beat, []]); // no shot fired, no "first class shot"
    }
  });
});

describe('the ground\'s engines', () => {
  it('Richard\'s cannon and the mobile trebuchet: IV\'s fixtures, free — placed by no one, anywhere; offered by no Build Bar', () => {
    for (const id of ['c4_cannon', 'c4_catapult']) {
      const b = BUILDABLE_BY_ID[id];
      expect([b.fixture, b.onlyAt, b.cost, b.requiresUnlock]).toEqual([true, IV, {}, undefined]);
      expect([null, IV, 'challenge-3'].map((d) => buildableHere(b, d))).toEqual([false, false, false]);
    }
    expect([labAssetId('c4_cannon'), labAssetId('c4_catapult')]).toEqual(['c3_cannon', 'oc6032']);
    // G-14a · and Challenge V's workbench and jail (campaign5.test.ts)
    expect(BUILDABLES.filter((b) => b.fixture && b.onlyAt === IV).map((b) => b.id)).toEqual(['c4_cannon', 'c4_catapult']);
    useGameStore.setState({ destination: IV, campaign: { [IV]: 0 } });
    game().claimWorld(IV, O.x, O.z - 117.5, ROAD);
    expect(game().evalPlacement('c4_cannon', O.x, O.z - 117.5, 0).valid).toBe(false);
    expect(game().placeBuilding('c4_catapult', O.x, O.z - 117.5, 0)).toBe(false);
    expect(game().evalPlacement('stonewall', O.x, O.z - 117.5, 0).valid).toBe(true); // the control: the spot takes a piece
  });

  it('stood by the challenge while it runs — each once, finished, free, the ground\'s; one blown apart stood again', () => {
    const want = campaignEnginesToStand(IV, { [IV]: 0 }, []);
    expect(want).toEqual(SCRIPT.engines!.map((e) => ({ ...e, x: O.x + e.x, z: O.z + e.z })));
    expect(campaignEnginesToStand(IV, { [IV]: CAMPAIGN_BEATS[IV].length }, [])).toEqual([]); // done
    expect(campaignEnginesToStand('challenge-3', { 'challenge-3': 0 }, [])).toEqual([]);
    const inv = { ...game().inventory };
    game().standPieces(IV, want.map((e) => ({ ...e, y: ROAD })));
    expect(game().buildings.map((b) => [b.type, b.world, b.built, b.y, b.rot])).toEqual([['c4_cannon', IV, 1, ROAD, 2], ['c4_catapult', IV, 1, ROAD, 2]]);
    expect(game().inventory).toEqual(inv);
    expect(campaignEnginesToStand(IV, { [IV]: 0 }, game().buildings)).toEqual([]);
    useGameStore.setState({ buildings: game().buildings.filter((b) => b.type !== 'c4_cannon') });
    expect(campaignEnginesToStand(IV, { [IV]: 0 }, game().buildings).map((e) => e.type)).toEqual(['c4_cannon']);
  });

  it('at the ground each is manned (E), and the crewed one fires where the player looks: his shot, free, in IV\'s world', () => {
    useGameStore.setState({ destination: IV, inventory: { ...game().inventory, stone: 0 } });
    const cannon = engine('c4_cannon');
    expect(offered(cannon.x, cannon.z + 3, ROAD, cannon.x, ROAD + 1, cannon.z)).toEqual(['man_engine', 'Man Richard\'s Cannon']);
    const target = findTarget({ camera, pos: { current: camera.position.clone() } }, game())!;
    performAction(ACTION_CTX, target, game());
    expect([crewState.engineId, crewState.x, crewState.z, crewState.loosed]).toEqual([cannon.id, cannon.x, cannon.z, 0]);
    expect(notes.at(-1)).toBe('You take the crew position — aim with your look, click to loose.');
    expect(offered(cannon.x, cannon.z + 3, ROAD, cannon.x, ROAD + 1, cannon.z)).toEqual(['leave_engine', 'Step down from Richard\'s Cannon']);
    combatState.lmbDown = true;
    const stand = crewFrame(0.3);
    expect(stand.y).toBeCloseTo(ROAD + 1.75); // the crew's eye
    const shot = useSiegeStore.getState().balls.at(-1)!;
    expect([shot.byPlayer, shot.world, crewState.loosed, game().inventory.stone ?? 0]).toEqual([true, IV, 1, 0]);
    expect(Math.atan2(-shot.vel.x, -shot.vel.z)).toBeCloseTo(0.3); // along his look
  });

  it('a raider his crewed shot fells there is his kill, paid in full (OD-04 A); an engine\'s own shot pays less', () => {
    const paid: number[] = [];
    for (const byPlayer of [true, false]) {
      useEnemyStore.setState({ enemies: [] } as never);
      useEnemyStore.getState().spawn('royal', O.x, O.z - 100, false, undefined, false, false, 1, false, IV);
      const e = useEnemyStore.getState().enemies[0];
      e.hp = 1;
      useGameStore.setState({ xp: { ...game().xp, combat: 0 } } as never);
      explodeBall(ball(O.x, O.z - 100, IV, byPlayer, ROAD + 0.1));
      expect(e.mob.state, String(byPlayer)).toBe('dying');
      paid.push(game().xp.combat);
    }
    expect(paid).toEqual([40 + 5, 30 + 5]); // the kind's own XP and the hit's, against an engine's 30 (kill.ts)
  });

  it('stepped down from an engine there he still has it in reach: a held E mans it and steps down by turns, never "Return Home"', () => {
    // the deepest engines' crews stood past their own reach (the trebuchet's 4.29 m off, its reach 4.24 m; the Defense
    // Catapult's 3.54 m, 3.49 m): stepped down, E was the destination's instant "Return Home", and a held E, which
    // repeats an instant act every 0.6 s, manned it, stepped down, and sent the player home (wave 76.3's adversarial check)
    for (const type of ['c4_catapult', 'c4_cannon', 'oc6032b2']) {
      const b = type === 'oc6032b2' ? put('dc', type, O.x + 20, O.z - 90, IV, ROAD, 2) : engine(type);
      useGameStore.setState({ destination: IV, buildings: [b], campaign: { [IV]: 14 } });
      const [, tall, depth] = BUILDABLE_BY_ID[type].size;
      manEngine(b, 'standing', 0, depth, tall); // crewing it, looking down the road (a look yaw of 0 is -z)
      const p = holder(0);
      p.frame(); // stood where its crew stands
      expect(Math.hypot(p.pos.current.x - b.x, p.pos.current.z - b.z), type).toBeCloseTo(depth / 2 + 1, 5);
      p.setE(true);
      const seen = new Set<string>();
      for (let i = 0; i < 150; i++) { // 2.5 s, E held
        p.frame();
        seen.add(crewState.engineId ? 'crewing' : 'on foot');
      }
      expect([game().destination, [...seen].sort()], type).toEqual([IV, ['crewing', 'on foot']]);
      expect(notes.filter((n) => /return home/i.test(n)), type).toEqual([]);
      leaveEngine();
    }
  });

  it('the challenge\'s engines stay where it stood them: none carried off in the build view, none in a blueprint', () => {
    useGameStore.setState({ destination: IV, campaign: { [IV]: 4 } });
    const cannon = engine('c4_cannon');
    const mine = put('m1', 'campfire', cannon.x + 3, cannon.z, IV, ROAD, 0);
    useGameStore.setState({ buildings: [...game().buildings, mine] });
    // "Move it": carried, it could be set down nowhere, and the challenge stood another in its place meanwhile
    game().pickupBuilding(cannon.id);
    expect([game().movingBuilding, game().buildings.filter((b) => b.type === 'c4_cannon').length]).toEqual([null, 1]);
    // a blueprint of the player's pieces beside it: they alone (one holding the fixture could never be placed)
    expect(game().captureBlueprint('by the cannon', cannon.x + 1, cannon.z)).toBe(true);
    expect(game().customBlueprints.at(-1)!.pieces.map((q) => q.type)).toEqual(['campfire']);
    // a piece of his own is carried as ever
    game().pickupBuilding(mine.id);
    expect(game().movingBuilding?.id).toBe('m1');
  });
});

/** PlayerController's frame as far as E goes: crewEngine while crewing (where the crew stands), the camera turned to the
 *  look, then holdToAct with E held or not */
function holder(yaw: number) {
  const cam = new THREE.PerspectiveCamera();
  cam.rotation.order = 'YXZ';
  const yawRef = { current: yaw };
  let eHeld = false;
  const kb = useAppStore.getState().settings.keybinds;
  const ctx: HoldCtx = {
    camera: cam, pos: { current: new THREE.Vector3() }, kb, isDown: (code) => eHeld && code === kb.interact,
    pad: { current: {} }, talkCooldown: { current: 0 }, holdTarget: { current: null }, holdTime: { current: 0 },
    holdJustCompletedId: { current: null }, holdJustCompletedKind: { current: null }, homeArmed: { current: false },
    grounded: { current: true }, vel: { current: new THREE.Vector3() }, yaw: yawRef,
  };
  const crewCooldown = { current: 0 };
  return {
    pos: ctx.pos,
    setE: (v: boolean) => { eHeld = v; },
    frame: (dt = 1 / 60) => {
      if (crewState.engineId) crewEngine(game(), ctx.pos, yawRef, ctx.grounded, ctx.vel, crewCooldown, dt);
      cam.position.copy(ctx.pos.current);
      cam.rotation.set(0, yawRef.current, 0);
      cam.updateMatrixWorld(true);
      holdToAct(ctx, game(), dt);
    },
  };
}

describe('Richard\'s marching column', () => {
  const col = SCRIPT.column!;
  const len = Math.hypot(col.to.x - col.from.x, col.to.z - col.from.z);

  it('sets off in file from its start, the leader first, each `spacing` behind the one before, up the road', () => {
    const p = columnAt(IV, col, 0);
    expect(p.length).toBe(col.count);
    p.forEach((s, i) => {
      expect(s.x).toBeCloseTo(O.x + col.from.x);
      expect(s.z).toBeCloseTo(O.z + col.from.z - i * col.spacing);
      expect([s.walking, Math.cos(s.yaw), Math.sin(s.yaw)].map((v) => (typeof v === 'number' ? +v.toFixed(6) + 0 : v))).toEqual([true, -1, 0]);
    });
  });

  it('walks its path at its pace, and halts there in file, the leader at its end', () => {
    const t = len / col.speed / 2;
    columnAt(IV, col, t).forEach((s, i) => expect(s.z).toBeCloseTo(O.z + col.from.z + col.speed * t - i * col.spacing));
    for (const t2 of [len / col.speed, len / col.speed + 60]) {
      columnAt(IV, col, t2).forEach((s, i) => {
        expect([s.walking, +s.x.toFixed(3)]).toEqual([false, +(O.x + col.to.x).toFixed(3)]);
        expect(s.z).toBeCloseTo(O.z + col.to.z - i * col.spacing);
      });
    }
  });

  it('marches on the game\'s frames: a pause holds it, and no one is ahead after one; set off again each time it is out', () => {
    marchColumn(false, 0.05);
    expect(columnState.marched).toBe(-1);
    marchColumn(true, 0.05);
    expect(columnState.marched).toBe(0); // set off, the leader at the column's start
    for (let i = 0; i < 20; i++) marchColumn(true, 0.05);
    now += 60_000; // a minute paused: CampaignSiege.tsx runs no frame of it
    marchColumn(true, 0.05);
    expect(columnState.marched).toBeCloseTo(21 * 0.05);
    expect(columnAt(IV, col, columnState.marched)[0].z).toBeCloseTo(O.z + col.from.z + col.speed * 21 * 0.05);
    marchColumn(false, 0.05); // gone home, or a Trial holds the ground
    expect(columnState.marched).toBe(-1);
  });

  it('neither marches nor has an engine stood while a Trial runs at the ground', () => {
    const done = { [IV]: CAMPAIGN_BEATS[IV].length };
    try {
      startTrial(IV);
      expect(campaignColumn(IV, done)).toBeNull();
      expect(campaignEnginesToStand(IV, { [IV]: 0 }, [])).toEqual([]);
    } finally {
      joustChallengeState.active = false;
    }
    expect(campaignColumn(IV, done)).toBe(SCRIPT.column);
    expect(campaignEnginesToStand(IV, { [IV]: 0 }, []).length).toBe(SCRIPT.engines!.length);
  });

  it('marches in G-10\'s shield clip', () => {
    expect(walkClip({ weapon: 'sword', shield: true })).toBe('anim_g_walkwithshield');
  });
});

/** a stand-in Web Audio, as campaign23.test.ts's */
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
    for (let guard = 0; guard < 300 && !campaignDone(IV, game().campaign); guard++) {
      tickCampaign(game(), deps);
      await settle();
      if (campaignDone(IV, game().campaign)) break;
      const beat = CAMPAIGN_BEATS[IV][at()];
      if ('wait' in beat) satisfy(beat.wait);
      else if (audio.voiceLine) web.sources.at(-1)?.onended?.();
    }
    expect(campaignDone(IV, game().campaign)).toBe(true);
    const said = web.started.map((u) => u.split('/').pop()!.replace('.wav', ''));
    expect(said).toEqual(LINES);
    expect(said.filter((l) => l in CUT_LINES)).toEqual([]);
  });
});
