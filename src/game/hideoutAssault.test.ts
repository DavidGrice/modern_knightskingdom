import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { counted } from '@/lib/words';
import { combatState, damagePlayer, resolveEnemyKill, useEnemyStore } from '@/game/combat';
import { breakPoint } from './data/enemies';
import { smart } from './combat/bite';
import { worldEnv } from './env';
import { playerState } from './playerState';
import { useGameStore } from './store/gameStore';
import { CAMP_FIRE, CAMP_PARTS, HIDEOUT_AT, SITE_HALF, hideoutSpot } from './data/hideouts';
import { EYE_HEIGHT } from './data/world';
import { campPoint, strongholdSite } from './strongholds';
import { grownHideouts, hideoutOf, hideoutPressure, quietFor, raidingBand, strengthWords } from './hideouts';
import { getNavGrid } from './navgrid';
import { BURN_SECONDS, campBurn } from './hideoutCamp';
import { captainOnMap } from './captainWords';
import { roomFor } from './solidGeometry';
import { solidsIn } from './solids';
import { raidAdded, raidDue } from './directors/raidTiming';
import { hideoutGuardDirector } from './directors/campGuards';
import { hideoutGuardAt, raidActive, raidCooldown, raidForce, raidLost, raidPlan, resetDirectors } from './directors/state';
import { raidDirector } from './directors/raidDirector';
import { majorEventOn } from './majorEvents';
import { assaultPhase, assaultState, clearPhase, startAssault, tickAssault, wavesPhase } from './assault';
import {
  BOUNTY_PER_STRENGTH, BURNT_DAYS, STORM_RADIUS, STORM_REACH, TORCH_HOLD, assaultWords, setAlight, stormable,
  tickHideoutAssault, torchParts, waveSpot, wavesFor,
} from './hideoutAssault';
import { findTarget } from './interaction/findTarget';
import { performAction } from './interaction/performAction';
import { STRONGHOLD_GATE } from './data/stronghold';
import type { CharacterConfig, SaveGame } from './types';

// G-16a · storming an outlaw band's camp and burning it out: the runner's phases in order and its loss, the waves by the
// band's strength and where they come from, the torch, the win (burnt out, the bounty, the ledger's share paid once)
// and the loss (knocked out, out of the radius, gone), what a burnt-out band no longer does, the arbiter, the director
// held, and a load mid-assault.

const HERO: CharacterConfig = { name: 'Stormer', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const WOLVES = HIDEOUT_AT['template-03'];
const G = WOLVES.destination;
const FIRE = campPoint(WOLVES, CAMP_FIRE);
let notes: string[] = [];

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  game().newGame(HERO);
  notes = [];
  useGameStore.setState({ notify: (m: string) => { notes.push(m); }, nodes: [] } as never);
  useEnemyStore.setState({ enemies: [] });
  resetDirectors();
  worldEnv.dayCount = 10;
  worldEnv.time = 0.5;
  combatState.iframeUntil = 0;
});
const wasPlayer = { ...playerState };
afterEach(() => {
  vi.restoreAllMocks();
  Object.assign(playerState, wasPlayer);
  assaultState.on = null;
  resetDirectors();
});

/** the bands at these strengths, every other field a fresh game's */
const bands = (wolves: number, lances = 0) => game().hideouts.map((h) => ({
  ...h, strength: h.destination === G ? wolves : lances, scouted: true, lastGrowthDay: worldEnv.dayCount,
}));
const wolves = () => game().hideouts.find((h) => h.destination === G)!;
/** the player at the Reed Wolves', `out` metres from the camp's fire */
const stand = (out: number) => {
  useGameStore.setState({ destination: G });
  Object.assign(playerState, { x: FIRE.x + out, z: FIRE.z });
};
/** the band's men at its camp as the director keeps them, the player there */
const sentries = () => hideoutGuardDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, { current: 0 }, hideoutGuardAt);
const standing = () => useEnemyStore.getState().enemies.filter((e) => e.world === G && e.mob.state !== 'dying');
const fell = (men = standing()) => { for (const e of men) e.mob.state = 'dying'; };
/** `secs` of the runner, a frame a tenth of a second */
const run = (secs: number) => { for (let i = 0; i < Math.round(secs * 10); i++) tickHideoutAssault(0.1); };
/** a band at `n` stormed from beside its fire, its sentries up */
const stormAt = (n: number) => {
  useGameStore.setState({ hideouts: bands(n) });
  stand(10);
  sentries();
  run(0.1);
};
/** the counter-attack, cut down man by man as each comes, until the torch */
const beatWaves = () => { for (let s = 0; s < 600 && assaultPhase() === 'waves'; s++) { fell(); tickHideoutAssault(0.1); } };
const burnAll = () => {
  for (const p of torchParts(G)) setAlight(p.id);
  run(BURN_SECONDS + 0.2);
};

describe('the runner (game/assault.ts)', () => {
  it('runs its phases in order, one a tick, and its win after the last; a loss is tested before the phase', () => {
    const order: string[] = [];
    const done = { a: false, b: false };
    const a = {
      id: 'x', world: G, origin: { x: 0, z: 0 }, radius: 10,
      phases: [clearPhase('a', () => (done.a ? 0 : 1)), { id: 'b', tick: () => done.b }],
      win: () => order.push('won'), lose: (why: string) => order.push(why),
    };
    expect(startAssault(a)).toBe(true);
    expect(startAssault({ ...a, id: 'y' })).toBe(false); // one at a time
    const here = { world: G, x: 0, z: 0 };
    expect([tickAssault(here, 0.1), assaultPhase()]).toEqual(['running', 'a']);
    done.b = true; // the second phase's goal met early counts for nothing while the first runs
    expect([tickAssault(here, 0.1), assaultPhase()]).toEqual(['running', 'a']);
    done.a = true;
    expect([tickAssault(here, 0.1), assaultPhase()]).toEqual(['running', 'b']);
    expect([tickAssault(here, 0.1), assaultPhase(), order]).toEqual(['won', null, ['won']]);
    expect(tickAssault(here, 0.1)).toBeNull();
    // begun at its second phase (G-16b's breach): out of its radius, lost before that phase is looked at
    startAssault(a, 1);
    expect(assaultPhase()).toBe('b');
    expect([tickAssault({ world: G, x: 10.01, z: 0 }, 0.1), order.at(-1), assaultState.on]).toEqual(['fled', 'fled', null]);
    startAssault(a);
    expect([tickAssault({ world: null, x: 0, z: 0 }, 0.1), order.at(-1)]).toEqual(['gone', 'gone']);
  });

  it('walks a wave in a man at a time on the timer, the next wave a gap after the last man of one is down', () => {
    const men: number[] = [];
    const down = new Set<number>();
    let next = 1;
    const w = wavesPhase('w', [2, 1], { intervalS: 1, gapS: 3, send: () => { men.push(next); return next++; }, stands: (id) => !down.has(id) });
    const t = (dt: number) => w.tick(dt);
    expect([t(0.9), men]).toEqual([false, []]);
    expect([t(0.1), men]).toEqual([false, [1]]);
    t(0.5);
    expect([t(0.5), men, w.run.out]).toEqual([false, [1, 2], 2]);
    for (let i = 0; i < 20; i++) expect(t(1)).toBe(false); // both standing: the wave holds
    down.add(1);
    down.add(2);
    expect([t(0.25), w.run.wave, w.run.spawnTimer]).toEqual([false, 1, 3]);
    t(2.5);
    expect(men).toEqual([1, 2]);
    t(0.5);
    expect(men).toEqual([1, 2, 3]);
    down.add(3);
    expect(t(0.1)).toBe(true);
  });
});

describe("storming a band's camp", () => {
  it('begins as the player comes within reach of its fire at 1 or 2 — with its banner — and not at 0, nor at a stronghold\'s shut gate', () => {
    useGameStore.setState({ hideouts: bands(2) });
    stand(STORM_REACH + 0.5);
    run(0.2);
    expect(assaultPhase()).toBeNull();
    stand(STORM_REACH - 0.5);
    run(0.1);
    expect(assaultPhase()).toBe('sentries');
    expect(notes).toEqual(["Attack the Reed Wolves' camp!"]);
    expect(assaultWords(G)).toEqual({ title: 'Defeat their guards', words: "The Reed Wolves' camp: 0 guards left" });
    expect(majorEventOn()).toBe('assault');
    assaultState.on = null;
    // G-16b (wave 78.2) · from 3 its stronghold stands: besieged while its gatehouse is shut and every piece whole —
    // (stormed through a way in: besiege.test.ts) — and at 0 there is nobody
    for (const n of [0, 4, 5]) {
      useGameStore.setState({ hideouts: bands(n), sites: n ? [strongholdSite(WOLVES, n)] : [] });
      run(0.2);
      expect([n, assaultPhase()]).toEqual([n, null]);
    }
    useGameStore.setState({ sites: [] });
    // beaten back from 4 to 2 its walls stand: stormed through an open gate, not while the gatehouse is shut
    const fort = strongholdSite(WOLVES, 4);
    useGameStore.setState({ hideouts: bands(2), sites: [fort] });
    expect(stormable(game())).toBeNull();
    useGameStore.setState({ sites: [{ ...fort, gateOpen: { [STRONGHOLD_GATE]: true } }] });
    expect(stormable(game())).toBe(WOLVES);
  });

  it('begins as the player strikes one of its men first, from further off — but not from beyond its radius, nor on a wound he carries', () => {
    useGameStore.setState({ hideouts: bands(1) });
    stand(40);
    sentries();
    run(0.5);
    expect(assaultPhase()).toBeNull();
    // struck from beyond its radius: nothing begins, then or as he comes on — a man at a template does not heal, and
    // the wound he carries is no strike now
    standing()[0].hp -= 1;
    stand(STORM_RADIUS + 1);
    run(0.1);
    expect([assaultPhase(), notes]).toEqual([null, []]); // nor begun and given up at once, a frame at a time
    stand(40);
    run(0.5);
    expect(assaultPhase()).toBeNull();
    // struck from 40 m: it begins
    standing()[0].hp -= 1;
    run(0.1);
    expect(assaultPhase()).toBe('sentries');
  });

  it('is not begun by a blow at a robber of the road who has come along so far: he is none of its men, on either side', () => {
    useGameStore.setState({ hideouts: bands(1) });
    stand(40);
    useEnemyStore.getState().spawn('bandit', FIRE.x + 38, FIRE.z, false, undefined, false, false, 1, false, G);
    const [robber] = standing();
    robber.who = { name: 'the highwayman', look: {}, arms: {} } as never;
    sentries();
    const men = standing().length;
    expect(men).toBeGreaterThan(1); // (as many sentries as if he were not there)
    run(0.5);
    robber.hp -= 1;
    run(0.5);
    expect(assaultPhase()).toBeNull();
    standing().find((e) => e !== robber)!.hp -= 1;
    run(0.1);
    expect([assaultPhase(), assaultWords(G)!.words]).toEqual(['sentries', `The Reed Wolves' camp: ${counted(men - 1, 'guard')} left`]);
  });

  it('is not begun again by a wound from before: fallen back from it, he comes on to 40 m and nothing begins till he strikes', () => {
    useGameStore.setState({ hideouts: bands(1) });
    stand(40);
    sentries();
    run(0.1);
    standing()[0].hp -= 1;
    run(0.1);
    expect(assaultPhase()).toBe('sentries');
    stand(STORM_RADIUS + 1);
    run(0.1);
    expect(assaultPhase()).toBeNull(); // fallen back
    stand(40);
    run(1);
    expect(assaultPhase()).toBeNull(); // the sentry's old wound: it began again here, and was lost again walking on
    standing()[0].hp -= 1;
    run(0.1);
    expect(assaultPhase()).toBe('sentries');
  });

  it('nor by the fire that is still burning on one of them, whom he lit from beyond its radius or before he fell back', () => {
    const lit = () => { standing()[0].hp -= 1; standing()[0].afire = { harm: 0.8, left: 3, cause: { by: 'ranged' } }; };
    /** so long at 40 m, with the fire doing what it does */
    const burning = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 10); i++) {
        smart(standing()[0], 0.1);
        run(0.1);
      }
    };
    useGameStore.setState({ hideouts: bands(1) });
    stand(STORM_RADIUS + 1);
    sentries();
    run(0.1);
    lit();
    run(0.1);
    stand(40);
    burning(1);
    expect([standing()[0].burnt! > 0.2, assaultPhase()]).toEqual([true, null]);
    lit(); // struck from 40 m: it begins, and he falls back from it
    burning(0.1);
    expect(assaultPhase()).toBe('sentries');
    stand(STORM_RADIUS + 1);
    burning(0.1);
    stand(40);
    burning(3);
    expect(assaultPhase()).toBeNull();
  });

  it('runs sentries, waves, torch in order: two waves of three at 2, walked in on the band\'s ground, coming on at him', () => {
    stormAt(2);
    expect(assaultPhase()).toBe('sentries');
    const [a, b] = standing();
    run(5);
    expect(standing()).toEqual([a, b]); // no counter-attack while a sentry stands
    fell([a]);
    run(1);
    expect(assaultPhase()).toBe('sentries');
    fell([b]);
    run(0.1);
    expect([assaultPhase(), torchParts(G)]).toEqual(['waves', []]); // nothing to set alight before the torch
    run(5);
    const first = standing();
    expect(first.map((e) => [e.kind, e.raid, e.world, (e.mob.alertT ?? 0) > 100])).toEqual(Array(3).fill(['bandit', false, G, true]));
    run(10);
    expect(standing()).toHaveLength(3); // a wave of three at most, while they stand
    fell();
    run(4.5);
    expect(standing()).toHaveLength(0); // the next wave a gap after
    run(5);
    expect(standing()).toHaveLength(3);
    expect(assaultWords(G)?.words).toBe("The Reed Wolves' camp: wave 2 of 2, 3 foes here now");
    fell();
    run(0.1);
    expect(assaultPhase()).toBe('torch');
    expect(torchParts(G).map((p) => p.id)).toEqual(CAMP_PARTS.map((p) => p.id));
  });

  /** the camp of a band at `n` stormed as far as its captain, who is the last to come, or to the torch where none does */
  const toTheCaptain = (n: number, captain?: object, fallen?: object[]) => {
    useGameStore.setState({ hideouts: bands(n).map((h) => ({ ...h, captain, fallen })) } as never);
    stand(10);
    sentries();
    run(0.1);
    let came = 0;
    for (let s = 0; s < 900 && assaultPhase() !== 'torch' && !standing().some((e) => e.kind === 'captain'); s++) {
      const now = standing();
      if (assaultPhase() === 'waves') came += now.length;
      fell(now);
      tickHideoutAssault(0.1);
    }
    return { captain: standing().find((e) => e.kind === 'captain')!, came };
  };

  it('has its captain come last of all, one of as many as ever, who fights there to the end, on foot', () => {
    const { captain, came } = toTheCaptain(2, { n: 1, rank: 3, deed: 'won', day: 2, tookShield: true });
    expect(came).toBe(5); // the sixth is the captain
    expect(captain).toMatchObject({
      leads: G, finalStand: true, raid: false, world: G, mountAsset: undefined, who: { name: 'Chieftain Edith Adder', crest: 'lion', arms: { shield: true } },
    });
    expect(captain.maxHp).toBe(Math.round(14 * 1.4 * captain.scale / 1.16));
    expect(captain.mob.alertT).toBeGreaterThan(100);
    expect(breakPoint(captain)).toBe(-Infinity);
    expect(notes.at(-1)).toBe('Chieftain Edith Adder comes to defend the camp!');
    expect([assaultPhase(), standing().filter((e) => e.kind === 'bandit')]).toEqual(['waves', []]);
  });

  it('is not gone when its captain falls there: the next takes over, it is as strong as before, and a weapon is left', () => {
    const { captain } = toTheCaptain(1);
    const had = game().armory.halberd ?? 0;
    resolveEnemyKill(captain, { by: 'melee' });
    expect(wolves()).toMatchObject({ strength: 1, captain: { n: 1, rank: 1 }, fallen: [{ n: 0, rank: 1, day: 10 }] });
    expect(game().armory.halberd).toBe(had + 1);
    expect(notes.at(-1)).toBe('The Reed Wolves have lost their captain. Somebody else will lead them. A Halberd was left behind, and is in your Armory now.');
    run(0.1);
    expect(assaultPhase()).toBe('torch');
  });

  it('has nobody else to come for its captain on the day they fell, only on the next', () => {
    const { captain } = toTheCaptain(1);
    resolveEnemyKill(captain, { by: 'melee' });
    const again = (day: number) => {
      stand(STORM_RADIUS + 5);
      run(0.1);
      worldEnv.dayCount = day;
      const { captain: now, fallen } = wolves();
      return toTheCaptain(1, now, fallen);
    };
    expect(again(10)).toEqual({ captain: undefined, came: 2 });
    expect(again(11).captain.who!.name).toBe('Captain Edith Adder');
  });

  it('has a captain who remembers striking the player down there: risen, with his shield, and met', () => {
    toTheCaptain(1);
    expect(captainOnMap(wolves())).toBe('They are led by Captain Ulf Longtooth, who fought you at the camp last time.');
    damagePlayer(9999);
    run(0.1);
    expect([assaultPhase(), game().destination]).toEqual([null, null]);
    expect(wolves().captain).toEqual({ n: 0, rank: 2, deed: 'felled', day: 10, tookShield: true });
    expect(notes).toContain('Captain Ulf Longtooth struck you down. They call him High Captain now, and he will be back on horseback.');
  });

  it('keeps its captain if the player falls back: gone from the ground, and the same one the next time', () => {
    toTheCaptain(1, { n: 4, rank: 2, deed: 'escaped' });
    stand(STORM_RADIUS + 5);
    run(0.1);
    expect([assaultPhase(), standing()]).toEqual([null, []]);
    expect(wolves().captain).toEqual({ n: 4, rank: 2, deed: 'defended' });
  });

  it('counts a man who loses heart and runs out of the fight: no chasing him past its radius for the phase to end', () => {
    stormAt(2);
    const [a, b] = standing();
    fell([a]);
    b.mob.fleeing = true;
    run(0.1);
    expect([assaultPhase(), assaultWords(G)?.words]).toEqual(['waves', "The Reed Wolves' camp: wave 1 of 2, more are coming"]);
  });

  it('sends one wave of two at strength 1', () => {
    expect([wavesFor(1), wavesFor(2)]).toEqual([[2], [3, 3]]);
    stormAt(1);
    fell();
    run(0.1);
    let most = 0, came = 0;
    const seen = new Set<number>();
    for (let s = 0; s < 400 && assaultPhase() === 'waves'; s++) {
      tickHideoutAssault(0.1);
      for (const e of standing()) seen.add(e.id);
      most = Math.max(most, standing().length);
      if (standing().length === 2) fell();
      came = seen.size;
    }
    expect([assaultPhase(), came, most]).toEqual(['torch', 2, 2]);
  });

  it('brings its counter-attack on from 14-18 m about the fire, on the band\'s own ground', () => {
    const at = hideoutSpot(WOLVES);
    for (let i = 0; i <= 20; i++) {
      for (const r of [0, 0.5, 1]) {
        const p = waveSpot(WOLVES, i / 20, r)!;
        expect(p).not.toBeNull();
        expect(Math.hypot(p.x - FIRE.x, p.z - FIRE.z)).toBeCloseTo(14 + 4 * r, 6);
        // (all of which one can walk on: data/places.test.ts)
        expect(Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z))).toBeLessThanOrEqual(SITE_HALF);
      }
    }
    // never the hold-the-plot ring about the destination's origin
    stormAt(2);
    fell();
    run(6);
    for (const e of standing()) {
      expect(Math.hypot(e.mob.x - FIRE.x, e.mob.z - FIRE.z)).toBeGreaterThanOrEqual(14 - 1e-9);
      expect(Math.hypot(e.mob.x - FIRE.x, e.mob.z - FIRE.z)).toBeLessThanOrEqual(18 + 1e-9);
    }
  });

  it('brings none of it on where its walls stand: beaten back to 2 behind an open gate, its wall line across the ring', () => {
    const was = game().sites;
    useGameStore.setState({ sites: [...was, { ...strongholdSite(WOLVES, 4), gateOpen: { [STRONGHOLD_GATE]: true } }] });
    // the destination's grid about the fire, as it stands round the player there
    const grid = getNavGrid(G);
    grid.recentre(FIRE.x, FIRE.z);
    grid.rebuild();
    try {
      const there = solidsIn(G), man = { r: 0.5, low: WOLVES.groundY + 0.55, high: WOLVES.groundY + 1.7 };
      let none = 0;
      for (let i = 0; i < 360; i++) {
        for (const r of [0, 0.5, 1]) {
          const p = waveSpot(WOLVES, i / 360, r);
          if (!p) { none++; continue; }
          expect(grid.isWalkable(p.x, p.z)).toBe(true);
          expect(roomFor(there, [], p.x, p.z, man)).toBe(true); // (nor in a tent, or in the stores)
        }
      }
      expect(none).toBeGreaterThan(0);
      expect(none).toBeLessThan(360 * 3);
    } finally {
      useGameStore.setState({ sites: was });
      grid.rebuild();
    }
  });

  it('puts the camp to the torch by E held at each part: it burns, is charred, and all burnt is the win', () => {
    stormAt(2);
    fell();
    run(0.1);
    beatWaves();
    // E held at the north tent, the player facing it from 2.5 m: the torch's prompt, held a little longer than a build
    const tent = torchParts(G).find((p) => p.id === 'tent_n')!;
    const pos = new THREE.Vector3(tent.x + 2.5, WOLVES.groundY + EYE_HEIGHT, tent.z);
    Object.assign(playerState, { x: pos.x, z: pos.z });
    const camera = new THREE.PerspectiveCamera();
    camera.position.copy(pos);
    camera.lookAt(tent.x, WOLVES.groundY + 0.9, tent.z);
    camera.updateMatrixWorld();
    const t = findTarget({ camera, pos: { current: pos } }, game())!;
    expect(t).toEqual({ id: 'tent_n', kind: 'torch', duration: TORCH_HOLD, actionable: true, label: 'Set fire to the tent', at: expect.anything() });
    const ctx = { grounded: { current: true }, pos: { current: pos }, talkCooldown: { current: 0 }, vel: { current: new THREE.Vector3() }, yaw: { current: 0 } };
    performAction(ctx, t, game());
    expect(campBurn.parts).toEqual({ tent_n: BURN_SECONDS });
    expect(torchParts(G).map((p) => p.id)).not.toContain('tent_n');
    run(BURN_SECONDS / 2);
    expect(campBurn.parts.tent_n).toBeCloseTo(BURN_SECONDS / 2, 6);
    run(BURN_SECONDS / 2 + 0.1);
    expect(campBurn.parts.tent_n).toBe(0); // charred
    expect(assaultPhase()).toBe('torch');
    expect(assaultWords(G)?.words).toBe("The Reed Wolves' camp: 1 of 5 set on fire. Hold {interact} at each tent, at the stores and at the barrels");
    for (const p of torchParts(G)) setAlight(p.id);
    expect(assaultWords(G)).toEqual({ title: 'Burn down their camp', words: "The Reed Wolves' camp: everything is on fire", share: 1 });
    run(BURN_SECONDS - 0.2);
    expect(assaultPhase()).toBe('torch'); // the last still burning
    run(0.4);
    expect(assaultPhase()).toBeNull();
    expect(wolves().strength).toBe(0);
  });

  it('wins: the band burnt out for days, a bounty by its strength, and half of the plunder ledger paid back once', () => {
    useGameStore.setState({ plunder: { stone: 9, wood: 4, plank: 1 }, inventory: { ...game().inventory, gold: 10, stone: 0, wood: 0, plank: 0 } });
    stormAt(2);
    fell();
    run(0.1);
    beatWaves();
    burnAll();
    expect(assaultPhase()).toBeNull();
    const h = wolves();
    expect([h.strength, h.burntUntil, h.scouted]).toEqual([0, 10 + BURNT_DAYS, true]);
    const inv = game().inventory;
    expect([inv.gold, inv.stone, inv.wood, inv.plank]).toEqual([10 + 2 * BOUNTY_PER_STRENGTH, 5, 2, 1]);
    expect(game().plunder).toEqual({});
    expect(game().chronicle.at(-1)).toEqual({ kind: 'campBurned', day: 10, name: 'the Reed Wolves' });
    expect(notes.slice(-2)).toEqual([
      'The camp of the Reed Wolves is burned down! They are no danger to anybody for 5 days. +80 gold.',
      'You took back goods that they had stolen from you: 5 Stone, 2 Wood Logs and 1 Plank.',
    ]);
    // the camp drawn burnt out: no men there, nobody made up as he comes again
    useGameStore.setState({ destination: null });
    sentries();
    stand(5);
    sentries();
    expect(standing()).toEqual([]);
    // the ledger paid: the Broken Lances burnt out next pay back nothing of it
    useGameStore.setState({ destination: 'template-06', hideouts: game().hideouts.map((x) => (x.destination === 'template-06' ? { ...x, strength: 1 } : x)) });
    const lances = HIDEOUT_AT['template-06'];
    const fire = campPoint(lances, CAMP_FIRE);
    Object.assign(playerState, { x: fire.x + 5, z: fire.z });
    run(0.1);
    expect(assaultPhase()).toBe('sentries');
    for (let s = 0; s < 600 && assaultPhase() !== 'torch'; s++) { for (const e of useEnemyStore.getState().enemies) e.mob.state = 'dying'; tickHideoutAssault(0.1); }
    for (const p of torchParts('template-06')) setAlight(p.id);
    run(BURN_SECONDS + 0.2);
    expect([game().inventory.stone, game().inventory.gold]).toEqual([5, 10 + 3 * BOUNTY_PER_STRENGTH]);
    expect(notes.at(-1)).toBe('The camp of the Broken Lances is burned down! They are no danger to anybody for 5 days. +40 gold.');
  });

  it('is lost if the player is knocked out, goes beyond its radius, or leaves: the band as strong, its counter-attack gone, the burnt standing again', () => {
    const lose = (how: () => void) => {
      useEnemyStore.setState({ enemies: [] });
      stormAt(2);
      fell();
      run(0.1);
      run(3); // the first of the counter-attack in
      expect(standing().length).toBeGreaterThan(0);
      how();
      run(0.1);
      return [assaultPhase(), wolves().strength, standing().length, campBurn.site];
    };
    // walked off past 60 m
    expect(lose(() => { Object.assign(playerState, { x: FIRE.x + STORM_RADIUS + 0.5 }); })).toEqual([null, 2, 0, null]);
    expect(notes.at(-1)).toBe('You leave the camp of the Reed Wolves. It is still theirs.');
    // gone home
    expect(lose(() => { useGameStore.setState({ destination: null }); })).toEqual([null, 2, 0, null]);
    // knocked out: carried home
    expect(lose(() => { damagePlayer(9999); })).toEqual([null, 2, 0, null]);
    expect(game().destination).toBeNull();
    // in the torch phase, two parts burnt: they stand again
    useEnemyStore.setState({ enemies: [] });
    stormAt(2);
    fell();
    run(0.1);
    beatWaves();
    setAlight('tent_w');
    setAlight('crates');
    run(BURN_SECONDS + 0.1);
    expect(campBurn.parts).toEqual({ tent_w: 0, crates: 0 });
    Object.assign(playerState, { x: FIRE.x + STORM_RADIUS + 1 });
    run(0.1);
    expect([assaultPhase(), campBurn.parts, wolves().strength]).toEqual([null, {}, 2]);
    // his next arrival: its men made up at once
    useGameStore.setState({ destination: null });
    sentries();
    stand(30);
    sentries();
    expect(standing()).toHaveLength(2);
  });
});

describe('a band burnt out', () => {
  /** the Reed Wolves at 2 and the Broken Lances at 1, and the Reed Wolves burnt out on day 10 */
  const burnt = () => {
    useGameStore.setState({ hideouts: bands(2, 1) });
    game().burnHideout(G, BURNT_DAYS);
    return game().hideouts;
  };

  it('presses no raids: its strength is no pressure, no raid is its, and the hours bring a raid as with it at nothing', () => {
    const before = bands(2, 1);
    const after = burnt();
    expect([hideoutPressure(before), hideoutPressure(after), hideoutPressure(bands(0, 1))]).toEqual([1.45, 1.15, 1.15]);
    let due = [0, 0], added = [0, 0];
    for (let day = 10; day < 70; day++) {
      expect(raidingBand(after, day)).not.toBe(G);
      for (let hour = 0; hour < 24; hour++) {
        due = [due[0] + +raidDue(day, hour, hideoutPressure(before)), due[1] + +raidDue(day, hour, hideoutPressure(after))];
        // a raid that comes and is one the bands' pressure adds
        const adds = (hs: typeof before) => +(raidDue(day, hour, hideoutPressure(hs)) && raidAdded(day, hour, hideoutPressure(hs)));
        added = [added[0] + adds(before), added[1] + adds(after)];
      }
    }
    expect(due[1]).toBeLessThan(due[0]);
    expect(added[1]).toBeLessThan(added[0]);
  });

  it('does not grow until its days of quiet are out, and says so on the map', () => {
    let hs = burnt();
    const wolf = () => hs.find((h) => h.destination === G)!;
    const grew: number[] = [];
    for (let day = 11; day <= 10 + BURNT_DAYS + 3; day++) {
      hs = grownHideouts(hs, day);
      if (wolf().strength > 0 && !grew.length) grew.push(day);
    }
    expect(grew[0]).toBeGreaterThanOrEqual(10 + BURNT_DAYS + 2); // counted from the day its quiet ends: two days at least
    expect([quietFor(burnt().find((h) => h.destination === G)!, 12), strengthWords(0, 3).strength]).toEqual([3, 'camp burned down, quiet for 3 more days']);
    expect(strengthWords(0, 1).strength).toBe('camp burned down, quiet for 1 more day');
    expect(strengthWords(0, 0).strength).toBe('beaten');
  });
});

describe('an assault and the other major events', () => {
  const raidWarned = () => {
    useGameStore.setState({
      buildings: [0, 1, 2, 3].map((i) => ({ id: 'w' + i, type: 'wall' as const, x: 30 + i * 4, z: 40, rot: 0, built: 1 })),
      unlocks: [...game().unlocks, 'mining'],
    } as never);
    raidForce.current = true;
    raidDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, raidCooldown, raidActive, raidLost);
  };

  it('a home raid waits on the assault, and sounds once it is over; and no assault begins over a raid on', () => {
    vi.spyOn(Math, 'random').mockImplementation(() => 0.999);
    stormAt(2);
    expect(majorEventOn()).toBe('assault');
    raidWarned();
    expect(raidPlan.incoming).toBe(0);
    Object.assign(playerState, { x: FIRE.x + STORM_RADIUS + 1 });
    run(0.1);
    raidWarned();
    expect(raidPlan.incoming).toBe(30);
    // the horn sounding at home, the player at the camp's fire: no assault until it is over
    stand(5);
    run(1);
    expect([assaultPhase(), majorEventOn()]).toEqual([null, 'raid']);
  });

  it('holds the band\'s director: no man made up while it runs, however long', () => {
    stormAt(2);
    fell([standing()[0]]);
    const t = { current: 0 };
    for (let s = 0; s < 60; s++) hideoutGuardDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, t, hideoutGuardAt);
    expect(standing()).toHaveLength(1);
  });

  it('holds the band\'s growth: a dawn mid-assault raises no stronghold round the fight, and it grows at the next', () => {
    stormAt(2);
    // its growth (and the Broken Lances', at nothing) long due
    useGameStore.setState({ hideouts: game().hideouts.map((h) => ({ ...h, lastGrowthDay: 0 })) });
    game().turnHideouts(10);
    const fort = () => game().sites.some((s) => s.world === G);
    expect([wolves().strength, fort(), hideoutOf(game().hideouts, 'template-06')!.strength, assaultPhase()]).toEqual([2, false, 1, 'sentries']);
    stand(STORM_RADIUS + 1);
    run(0.1);
    expect(assaultPhase()).toBeNull();
    game().turnHideouts(11);
    expect([wolves().strength, fort()]).toEqual([3, true]);
  });

  it('is not saved: a load mid-assault finds the camp as it was', () => {
    stormAt(2);
    fell();
    run(0.1);
    beatWaves();
    setAlight('tent_e');
    run(BURN_SECONDS + 0.1);
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    game().loadFromSave(save);
    expect([assaultState.on, assaultPhase(), campBurn.parts, campBurn.site, majorEventOn()]).toEqual([null, null, {}, null, null]);
    expect(wolves().strength).toBe(2);
  });
});
