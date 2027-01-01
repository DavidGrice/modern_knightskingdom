import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import MANIFEST from '@/game/data/assetManifest.json';
import { audio } from '@/lib/audio';
import { isBark } from '@/lib/audioCatalog';
import { useGameStore } from './store/gameStore';
import { useEnemyStore } from './combat';
import { combatState } from './combat/state';
import { walkClip } from './combat/fightClips';
import { PLATE_LONG, PLATE_TOP, planOf } from './challengeGrounds/plan';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { BUILDABLES, BUILDABLE_BY_ID, buildableHere, labAssetId, maxHpFor, placedAt } from './data/buildables';
import { halvesOf, turnToLook } from './data/fronts';
import { engineAtWork } from './engines';
import { NPC_BY_ID, castIn } from './data/npcs';
import {
  CAMPAIGN, CAMPAIGN_BEATS, CAMPAIGN_TEXT, CUT_LINES, campaignDone, destinationOpen, isBarkLine, lockReason,
  type CampaignTower, type CampaignTrigger,
} from './data/campaign';
import { COMES_BY_THERE,
  campaignColumn, campaignEnginesToStand, campaignObjective, campaignRun, campaignTower, tickCampaign, type CampaignDeps,
} from './campaign';
import {
  clearTower, columnAt, columnState, marchColumn, raiseTower, rollTower, strikeTower, towerState, towerStruck,
} from './campaignSiege';
import { crewState, leaveEngine, manEngine } from './crew';
import { burst, fireEngine, stepShots, useSiegeStore } from './siege';
import { SOUTH } from './facing';
import { mountGround, unmountGround } from './ground';
import { findTarget } from './interaction/findTarget';
import { holdToAct, type HoldCtx } from './interaction/holdToAct';
import { performAction } from './interaction/performAction';
import { useAppStore } from './store/appStore';
import { inSight } from './navgrid';
import { frameOf } from './playerPhysics/body';
import { collide } from './playerPhysics/collide';
import { crewEngine, stepDown } from './playerPhysics/locomotion';
import { roomFor } from './solidGeometry';
import { solidsIn } from './solids';
import { resetBarks, wasBarked } from './barks';
import { subtitleOf } from './subtitles';
import { joustChallengeState, isJoustChallenge } from './challengeModes';
import { TRIALS, startTrial, trialOf, trialRunning } from './trials';
import type { CharacterConfig, PlacedBuilding, SaveGame } from './types';
import { gameClock } from './clock';
import { plate } from '@/testing/ground';
import { comeDown, shotAt } from '@/testing/siege';

// G-13 · Richard's Challenge IV. The goldens first: crewing and firing an engine, what a shot's burst hurts, the Trial at
// Challenge Ground IV and the travel lock as they were before this wave (written and run on the base), each with what
// this wave changed in it on purpose said where it changed.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const IV = 'challenge-4';
const V = 'challenge-5';
const O = WORLD_DESTINATION_BY_ID[IV].origin;
/** how high its road lies */
const ROAD = PLATE_TOP;
let notes: string[] = [];
let now = 900_000;

beforeEach(() => {
  vi.spyOn(gameClock, 'now').mockImplementation(() => now);
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], notify: (m: string) => { notes.push(m); } } as never);
  useSiegeStore.setState({ shots: [] });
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
  unmountGround();
  leaveEngine();
  clearTower();
  combatState.lmbDown = false;
  audio.barksMuted = false;
});

/** a finished piece written straight into the store */
const put = (id: string, type: string, x: number, z: number, world: string | null = null, y = 0, rot: PlacedBuilding['rot'] = 0): PlacedBuilding =>
  ({ id, type, x, z, y, rot, built: 1, world });
/** an engine of IV's on the road, that looks along `look` */
const looking = (id: string, type: string, x: number, z: number, look: number): PlacedBuilding =>
  ({ id, type, ...placedAt(type, { x, y: ROAD, z, turn: turnToLook(type, look) }), built: 1, world: IV });
const camera = new THREE.PerspectiveCamera();
/** what the player is offered standing at (x, z) with his eye 1.6 above `y`, looking at (lx, ly, lz) */
function offered(x: number, z: number, y: number, lx: number, ly: number, lz: number) {
  camera.position.set(x, y + 1.6, z);
  camera.lookAt(lx, ly, lz);
  camera.updateMatrixWorld(true);
  const t = findTarget({ camera, pos: { current: camera.position.clone() } }, game());
  return t && [t.kind, t.label];
}
const FRAME = 1 / 60;
/** where a player who takes up an engine stood until then, if it does not matter */
const HERE = { x: 0, y: 0, z: 0, grounded: true };
/** `seconds` of crewing the engine they have taken up, looking along `yaw`: where the player is */
function crew(seconds: number, yaw: number) {
  const pos = { current: new THREE.Vector3() }, cooldown = { current: 0 };
  for (let gone = 0; gone < seconds; gone += FRAME) {
    now += FRAME * 1000;
    crewEngine(game(), pos, { current: yaw }, { current: false }, { current: new THREE.Vector3() }, cooldown, FRAME);
  }
  return pos.current;
}
const shots = () => useSiegeStore.getState().shots;
/** what is in the air flies on until it bursts */
const land = () => comeDown(() => { now += FRAME * 1000; });
/** a shot come down on the road of IV, or on another world's */
const onRoad = (x: number, z: number, byPlayer = true, world: string | null = IV) => shotAt(x, z, { pos: { x, y: ROAD + 0.1, z }, byPlayer, world });

describe('golden: before this wave (and what it changed on purpose)', () => {
  it('whoever crews an engine is at its crew\'s own place, at a destination too, on the ground it stands on — CHANGED: beside it, and round with it as they turn it', () => {
    const cat = put('k1', 'oc6032b2', O.x + 10, O.z - 40, IV, ROAD); // (unturned it looks north, as the player does at yaw 0)
    useGameStore.setState({ buildings: [cat], destination: IV });
    manEngine('k1', HERE);
    for (const [seconds, yaw] of [[FRAME, 0], [0.4, Math.PI], [2, Math.PI]] as const) {
      const p = crew(seconds, yaw), dx = p.x - cat.x, dz = p.z - cat.z, looks = engineAtWork('k1')!.yaw, sin = Math.sin(looks), cos = Math.cos(looks);
      // to its right, a little behind its middle
      expect([dx * cos - dz * sin, p.y - ROAD, dx * sin + dz * cos].map((v) => +v.toFixed(2)), `${looks}`).toEqual([2.01, 1.6, 0.79]);
    }
    expect(Math.cos(engineAtWork('k1')!.yaw)).toBeLessThan(-0.98); // it has come round to where they look
  });

  it('a crewed shot is the player\'s, in the engine\'s world, and comes down where they look; one stone each, none without', () => {
    const cat = put('k1', 'oc6032b2', O.x + 10, O.z - 40, IV, ROAD);
    mountGround(IV, plate(O.x, ROAD, O.z, 200));
    useGameStore.setState({ buildings: [cat], destination: IV, inventory: { ...game().inventory, stone: 1 } });
    manEngine('k1', HERE);
    combatState.lmbDown = true;
    crew(0.7, Math.PI); // looking behind it: it has to come round first
    expect([shots().length, game().inventory.stone]).toEqual([0, 1]);
    const eyes = crew(0.2, Math.PI).clone(), [shot] = shots();
    expect([shot.byPlayer, shot.world, game().inventory.stone ?? 0]).toEqual([true, IV, 0]);
    land();
    expect([shot.pos.x - eyes.x, Math.hypot(shot.pos.x - cat.x, shot.pos.z - cat.z)]).toEqual([expect.closeTo(0, 0), expect.closeTo(16.8, 0)]);
    expect(shot.pos.z).toBeGreaterThan(cat.z);
    crew(3, Math.PI);
    expect(shots().length).toBe(0); // no stone left: nothing loosed
    // an engine firing on its own (emplacements.ts) is not the player's
    useGameStore.setState({ inventory: { ...game().inventory, stone: 1 } });
    fireEngine(put('c1', 'cannon', 0, 0), false);
    expect(shots().at(-1)!.byPlayer).toBe(false);
  });

  it('man_engine is offered at home — CHANGED: at a destination the same engine is manned too (E was the way home)', () => {
    useGameStore.setState({ buildings: [put('k1', 'oc6032b2', 150, 150)] });
    expect(offered(150, 152.5, 0, 150, 1.2, 150)).toEqual(['man_engine', 'Man the Defense Catapult']);
    useGameStore.setState({ destination: IV, buildings: [put('k1', 'oc6032b2', O.x, O.z - 40, IV, ROAD)] });
    // on the base: ['travel_return', 'Return home']
    expect(offered(O.x, O.z - 37.5, ROAD, O.x, ROAD + 1.2, O.z - 40)).toEqual(['man_engine', 'Man the Defense Catapult']);
    // and one that fires where it stands is fired there, by its stone, as at home
    useGameStore.setState({ buildings: [put('w1', 'oc6096b4', O.x, O.z - 40, IV, ROAD)], inventory: { ...game().inventory, stone: 0 } });
    expect(offered(O.x, O.z - 37.5, ROAD, O.x, ROAD + 1.2, O.z - 40)).toEqual(['cannon', 'The Wall Cannon needs 1 stone to fire']);
    // another world's engine at the spot, or none: the way home, as before
    useGameStore.setState({ buildings: [put('k1', 'oc6032b2', O.x, O.z - 40, null, ROAD)] });
    expect(offered(O.x, O.z - 37.5, ROAD, O.x, ROAD + 1.2, O.z - 40)).toEqual(['travel_return', 'Return home']);
  });

  it('a burst hurts the enemies within 4.5 m and the buildings of its own world within 3.2 m — nothing else', () => {
    useEnemyStore.getState().spawn('bandit', O.x + 3, O.z - 40, false, undefined, false, false, 1, false, IV);
    useEnemyStore.getState().spawn('bandit', O.x + 6, O.z - 40, false, undefined, false, false, 1, false, IV);
    const [near, far] = useEnemyStore.getState().enemies;
    const hp = [near.hp, far.hp];
    useGameStore.setState({ buildings: [put('w1', 'stonewall', O.x + 2, O.z - 40, IV, ROAD), put('w2', 'stonewall', O.x + 2, O.z - 40, null)] });
    burst(onRoad(O.x, O.z - 40));
    expect([hp[0] - near.hp, hp[1] - far.hp]).toEqual([6, 0]);
    expect(maxHpFor('stonewall') - game().buildingHp.w1).toBe(18);
    expect(game().buildingHp.w2).toBeUndefined();
  });

  it('Challenge Ground IV runs the ring race as its Trial', () => {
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
    expect(lockReason(V)).toBe("It opens once you finish Richard's Challenge IV at Challenge Ground IV."); // base: '… have been to …'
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
    manEngine(b.id, HERE);
    if ('fire' in w) fireEngine(b, true);
  } else if ('down' in w) {
    if (!towerState.active) raise();
    burst(onRoad(towerState.x, towerState.z));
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

  it('the column marches up the road, and the tower rolls beside it, clear of both engines and of the column', () => {
    const col = SCRIPT.column!, { road } = planOf(IV), [, , td] = BUILDABLE_BY_ID[TOWER.type].size;
    for (const z of [col.from.z - (col.count - 1) * col.spacing, col.to.z]) expect(road.some((p) => Math.abs(p.x - col.from.x) < PLATE_LONG / 2 && Math.abs(p.z - z) < PLATE_LONG / 2), `${z}`).toBe(true);
    expect(col.to.x).toBe(col.from.x);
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
      manEngine(b.id, HERE);
      t.frame();
      expect(at(), why).toBe(beat);
    }
    manEngine(cannon.id, HERE);
    t.frame();
    expect(at()).toBe(beat + 1);
  });

  it('the step firing the catapult passes only on a shot the player looses from the ground\'s catapult', () => {
    const t = setup();
    const beat = waitBeat('fire');
    useGameStore.setState({ campaign: { [IV]: beat } });
    const cannon = engine('c4_cannon'), cat = engine('c4_catapult');
    manEngine(cannon.id, HERE);
    expect(fireEngine(cannon, true)).toBe(true); // the cannon's shot: not the catapult's
    t.frame();
    expect(at()).toBe(beat);
    manEngine(cat.id, HERE);
    t.frame();
    expect(at(), 'manned, not fired').toBe(beat);
    expect(fireEngine(cat, false)).toBe(true); // an engine firing on its own is not the player's shot
    t.frame();
    expect(at()).toBe(beat);
    now += 2000; // (its arm wound back)
    expect(fireEngine(cat, true)).toBe(true);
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
  it('stops whoever walks into it and whatever is shot at it, and pushes along who stands in its way; brought down, it does not', () => {
    mountGround(IV, plate(O.x, ROAD, O.z, 200));
    useGameStore.setState({ destination: IV });
    raise();
    rollTower(TOWER, 5);
    const { r, step, tall } = frameOf(false), isIn = (x: number, z: number) => !roomFor(solidsIn(IV), [], x, z, { r: r - 0.01, low: ROAD + step, high: ROAD + tall });
    const { x, z } = towerState, { along } = halvesOf(TOWER.type), walks = { x, z: z + along + 3, y: ROAD };
    for (let i = 0; i < 100; i++) {
      const { nx, nz } = collide(game(), false, walks, walks.x, walks.z - 0.05);
      Object.assign(walks, { x: nx, z: nz });
    }
    expect([walks.z > z + 1, isIn(walks.x, walks.z)]).toEqual([true, false]);
    expect([inSight({ x: x - 9, y: ROAD, z }, { x: x + 9, y: ROAD, z }, IV), inSight({ x: x - 9, y: ROAD, z: z + 12 }, { x: x + 9, y: ROAD, z: z + 12 }, IV)]).toEqual([false, true]);
    const stands = { x, z: z + along + 1, y: ROAD };
    let caught = 0;
    for (let i = 0; i < 300; i++) {
      rollTower(TOWER, 1 / 60);
      const { nx, nz } = collide(game(), false, stands, stands.x, stands.z);
      Object.assign(stands, { x: nx, z: nz });
      if (isIn(stands.x, stands.z)) caught++;
    }
    expect([caught, Math.hypot(stands.x - x, stands.z - z - along - 1) > 1]).toEqual([0, true]);
    towerState.wrecked = true;
    expect(solidsIn(IV).length).toBe(solidsIn(IV).filter((s) => Math.hypot(s.x - towerState.x, s.z - towerState.z) > 0.2).length);
  });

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
      expect([towerState.x, towerState.z]).toEqual([ax, expect.closeTo(az + towerState.along, 9)]); // (its wheels turn by that)
      zs.push(towerState.z);
    }
    expect(Math.min(...zs)).toBeGreaterThanOrEqual(az - 1e-9);
    expect(Math.max(...zs)).toBeLessThanOrEqual(bz + 1e-9);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(len, 1); // it went end to end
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
    useGameStore.setState({ destination: IV });
    mountGround(IV, plate(O.x, ROAD, O.z, 200));
    for (const type of ['c4_cannon', 'c4_catapult']) {
      clearTower();
      raise();
      // the engine 15 m short of the tower, pointing up the road (+z): off its lane by 15 m, then on it
      for (const [dx, hits] of [[15, false], [0, true]] as const) {
        expect(fireEngine(looking(`f_${type}_${dx}`, type, towerState.x + dx, towerState.z - 15, SOUTH), true)).toBe(true);
        const [shot] = shots();
        land();
        expect(shot.flown, `${type} ${dx}`).toBeGreaterThan(0.1);
        expect(shot.pos.y > ROAD + 0.3, `${type} ${dx === 0 ? 'on' : 'off'} its line: against its side`).toBe(hits);
        expect(towerState.wrecked, `${type} ${dx === 0 ? 'on' : 'off'} its line`).toBe(hits);
      }
    }
    expect(notes).toContain('Cedric\'s attack tower falls, and its bomb goes off!');
  });

  it('a shot that reaches it in flight bursts against it; elsewhere one bursts on the ground under it — at a destination the floor there, not home\'s 0', () => {
    /** how high the floor lies here: well off 0 */
    const up = 0.5;
    /** whether a shot bursts that is at (x, y, z) after a second in the air */
    const bursts = (x: number, y: number, z: number, world: string | null = IV) => {
      useSiegeStore.setState({ shots: [shotAt(x, z, { at: now - 1000, pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, world })] });
      stepShots();
      return !shots().length;
    };
    raise();
    const { x, z } = towerState;
    useGameStore.setState({ destination: IV });
    expect(bursts(x + 30, up + 0.1, z), 'its floor not laid yet: only at 0').toBe(false);
    expect(bursts(x + 30, 0.1, z)).toBe(true);
    mountGround(IV, plate(O.x, up, O.z, 200));
    expect(bursts(x + 30, up + 6, z), 'in the air').toBe(false);
    expect(bursts(x + 30, up + 0.1, z), 'on the road').toBe(true);
    expect(bursts(x + 30, up + 0.1, z, null), 'home\'s, in the air there').toBe(false);
    expect(bursts(x, up + 6, z, null)).toBe(false);
    expect(towerState.wrecked).toBe(false);
    expect(bursts(x, up + 6, z), 'into the tower\'s side, 6 m up').toBe(true);
    expect(towerState.wrecked).toBe(true);
  });

  it('brought down by the player\'s shot, the step passes, and he is paid for it; an engine\'s own shot pays nothing', () => {
    const t = setup();
    const beat = waitBeat('down');
    useGameStore.setState({ campaign: { [IV]: beat } });
    raise();
    t.frame();
    expect(at()).toBe(beat);
    const xp = game().xp.combat ?? 0;
    burst(onRoad(towerState.x, towerState.z));
    expect((game().xp.combat ?? 0) - xp).toBe(25);
    t.frame();
    expect(at()).toBe(beat + 1);
    t.frame();
    expect(t.said).toEqual(['c4s02t1b']);
    clearTower();
    raise();
    const xp2 = game().xp.combat ?? 0;
    burst(onRoad(towerState.x, towerState.z, false));
    expect([towerState.wrecked, (game().xp.combat ?? 0) - xp2]).toEqual([true, 0]);
  });

  it('a new session forgets it: brought down, then a save taken before it loaded, or a New Game — the step waits on it again', () => {
    const beat = waitBeat('down');
    const campaign = { 'challenge-1': 999, 'challenge-2': 999, 'challenge-3': 999, [IV]: beat };
    useGameStore.setState({ campaign });
    const before = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    for (const next of ['load', 'new'] as const) {
      raise();
      burst(onRoad(towerState.x, towerState.z));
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

  it('stood by the challenge while it runs — each once, finished, free, the ground\'s; one that is gone stood again', () => {
    const want = campaignEnginesToStand(IV, { [IV]: 0 }, []);
    expect(want).toEqual(SCRIPT.engines!.map(({ type, rot, x, z }) => ({ type, rot, x: O.x + x, z: O.z + z })));
    expect(campaignEnginesToStand(IV, { [IV]: CAMPAIGN_BEATS[IV].length }, [])).toEqual([]); // done
    expect(campaignEnginesToStand('challenge-3', { 'challenge-3': 0 }, [])).toEqual([]);
    const inv = { ...game().inventory };
    game().standPieces(IV, want.map((e) => ({ ...e, y: ROAD })));
    expect(game().buildings.map((b) => [b.type, b.world, b.built, b.y, b.rot])).toEqual([['c4_cannon', IV, 1, ROAD, 2], ['c4_catapult', IV, 1, ROAD, 0]]);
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
    performAction({ ...ACTION_CTX, pos: { current: camera.position.clone() } }, target, game());
    expect(crewState).toEqual({ engineId: cannon.id, loosed: 0, from: { x: cannon.x, y: ROAD + 1.6, z: cannon.z + 3, grounded: true } });
    expect(notes.at(-1)).toBe("You take the crew's place. Look at what you want to hit, then press {attack} to shoot.");
    expect(offered(cannon.x, cannon.z + 3, ROAD, cannon.x, ROAD + 1, cannon.z)).toEqual(['leave_engine', 'Step down from Richard\'s Cannon']);
    mountGround(IV, plate(O.x, ROAD, O.z, 200));
    combatState.lmbDown = true;
    const eyes = crew(0.2, 0.3).clone(), [shot] = shots();
    expect(eyes.y).toBeCloseTo(ROAD + 1.6);
    expect([shot.byPlayer, shot.world, crewState.loosed, game().inventory.stone ?? 0]).toEqual([true, IV, 1, 0]);
    land();
    expect(Math.atan2(eyes.x - shot.pos.x, eyes.z - shot.pos.z)).toBeCloseTo(0.3); // where they look
  });

  it('a raider his crewed shot fells there is his kill, paid in full (OD-04 A); an engine\'s own shot pays less', () => {
    const paid: number[] = [];
    for (const byPlayer of [true, false]) {
      useEnemyStore.setState({ enemies: [] } as never);
      useEnemyStore.getState().spawn('royal', O.x, O.z - 100, false, undefined, false, false, 1, false, IV);
      const e = useEnemyStore.getState().enemies[0];
      e.hp = 1;
      useGameStore.setState({ xp: { ...game().xp, combat: 0 } } as never);
      burst(onRoad(O.x, O.z - 100, byPlayer));
      expect(e.mob.state, String(byPlayer)).toBe('dying');
      paid.push(game().xp.combat);
    }
    expect(paid).toEqual([40 + 5, 30 + 5]); // the kind's own XP and the hit's, against an engine's 30 (kill.ts)
  });

  it('stepped down from an engine there they are back where they took it up: a held E mans it and steps down by turns, never "Return home"', () => {
    // the deepest engines' crews stood past their own reach: stepped down, E was the destination's instant "Return home",
    // and a held E, which repeats an instant act every 0.6 s, manned it, stepped down, and sent the player home (wave
    // 76.3's adversarial check)
    for (const type of ['c4_catapult', 'c4_cannon', 'oc6032b2']) {
      const b = type === 'oc6032b2' ? put('dc', type, O.x + 20, O.z - 90, IV, ROAD, 2) : engine(type);
      useGameStore.setState({ destination: IV, buildings: [b], campaign: { [IV]: 14 } });
      const p = holder(0, new THREE.Vector3(b.x, ROAD + 1.6, b.z + 3.3)); // on its south side, looking at it
      p.setE(true);
      const seen = new Map<string, Set<string>>([['crewing', new Set()], ['on foot', new Set()]]);
      for (let i = 0; i < 150; i++) { // 2.5 s, E held
        p.frame();
        // (what they have just taken up, or left, puts them in its place on the next frame)
        const crewing = !!crewState.engineId, { x, y, z } = p.pos.current;
        if (crewing === p.was) seen.get(crewing ? 'crewing' : 'on foot')!.add([x - b.x, y - ROAD, z - b.z].map((v) => v.toFixed(2)).join());
        p.was = crewing;
      }
      expect(game().destination, type).toBe(IV);
      expect([...seen.get('on foot')!], type).toEqual(['0.00,1.60,3.30']);
      expect(seen.get('crewing')!.size, type).toBeGreaterThan(0);
      expect(seen.get('crewing')!.has('0.00,1.60,3.30'), type).toBe(false);
      expect(notes.filter((n) => /return home/i.test(n)), type).toEqual([]);
      leaveEngine();
      p.setE(false);
      p.frame();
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

/** PlayerController's frame as far as E goes, from `at`: stepDown once they have left an engine, crewEngine while crewing
 *  (where the crew stands), the camera turned to the look, then holdToAct with E held or not */
function holder(yaw: number, at: THREE.Vector3) {
  const cam = new THREE.PerspectiveCamera();
  cam.rotation.order = 'YXZ';
  const yawRef = { current: yaw };
  let eHeld = false;
  const kb = useAppStore.getState().settings.keybinds;
  const ctx: HoldCtx = {
    camera: cam, pos: { current: at }, kb, isDown: (code) => eHeld && code === kb.interact,
    pad: { current: {} }, talkCooldown: { current: 0 }, holdTarget: { current: null }, holdTime: { current: 0 },
    holdJustCompletedId: { current: null }, holdJustCompletedKind: { current: null }, pressable: { current: null },
    grounded: { current: true }, vel: { current: new THREE.Vector3() }, yaw: yawRef,
  };
  const crewCooldown = { current: 0 };
  return {
    pos: ctx.pos,
    /** whether they crewed an engine at the end of the last frame */
    was: false,
    setE: (v: boolean) => { eHeld = v; },
    frame: (dt = FRAME) => {
      now += dt * 1000;
      stepDown(false, ctx.pos, ctx.grounded, ctx.vel);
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

describe('the way that Cedric\'s tower rolls, and Richard\'s men march', () => {
  beforeEach(() => {
    game().newGame(HERO);
    useGameStore.setState({ destination: IV, buildings: [], campaign: {}, notify: (text: string) => { told.push(text); }, claimedWorlds: { [IV]: { x: O.x - 15, z: O.z - 66, groundY: 0 } }, inventory: { wood: 99, stone: 99, plank: 99 } });
    told.length = 0;
  });
  const told: string[] = [];

  it('is kept clear of buildings as long as the challenge is not passed, and one is told why', () => {
    const fits = (x: number, z: number) => game().evalPlacement('hut', O.x + x, O.z + z, 0).valid;
    expect([fits(-15, -66), fits(-15, -79), fits(-8, -66), fits(-24, -66)]).toEqual([false, false, true, true]);
    expect(game().placeBuilding('hut', O.x - 15, O.z - 66, 0)).toBe(false);
    expect(told).toEqual([COMES_BY_THERE]);
    useGameStore.setState({ campaign: { [IV]: 99 } });
    expect(fits(-15, -66)).toBe(true);
  });
});
