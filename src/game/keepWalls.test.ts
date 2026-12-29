import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { findPath, hasLineOfSight, inSight, navBlocked, navReachable, rebuildNav } from './navgrid';
import { frameOf } from './playerPhysics/body';
import { collide } from './playerPhysics/collide';
import { keepFloorTrack, photoReturn } from './playerPhysics/locomotion';
import { newFloorTrack } from './playerPhysics/vertical';
import { keepInReach, siegeWay, SIEGE_RETARGETS } from './enemyAi/targeting';
import { makePathStep } from './enemyAi/movement';
import { stopAtEdge, stopAtSolids } from './walking';
import { stepEnemy } from './enemyAi/step';
import type { Route } from './enemyAi/frame';
import { ramCheck } from './siege';
import { raiderRamGate } from './raiderRam';
import { fortState, refreshFort } from './fort';
import { findTarget } from './interaction/findTarget';
import { performAction } from './interaction/performAction';
import { siteSolids } from './solids';
import { playerState } from './playerState';
import { useGameStore } from './store/gameStore';
import type { EnemyData } from './combat';
import type { CharacterConfig, PlacedBuilding } from './types';
import { gameClock } from './clock';

// Wave 69 (G-02) · the keep's walls stop people. Each finished piece of a Grand Keep is solid as it is drawn (solids.ts) to
// the player, the grid, line of sight and the raiders, but a ruin (a breach) and the way through a gatehouse that stands
// open; the gatehouse opens and shuts, and a ram bursts it; a raider with no way to his mark inside the ring makes for the
// shut gatehouse, else the nearest piece. And Photo Mode, whose flight goes through any wall, puts the player back where
// it found them.
//
// The keep is laid at (0, 0) in each test: corners at (±6, ±6), whose stone is 3.2 m square; the runs 8 m long, the north
// one's middle at (0, -6.8). A run's stone is 0.4 m thick and stands on the outer side of that: the south run's from
// z = 7.4 to 7.8, with buttresses out to 8.2 at its ends and 1.2 to 2 m to either side of its middle. Its walk is 3.84 m up
// and reaches 2 m in from there, over the heads of whoever walks along the wall.

// how many ways the home grid is asked for, and (H.noWay) none found
const H = vi.hoisted(() => ({ noWay: false, ways: 0 }));
vi.mock('@/game/navgrid', async (original) => {
  const real = await original<typeof import('@/game/navgrid')>();
  return {
    ...real,
    findPath: (...a: Parameters<typeof real.findPath>) => { H.ways++; return H.noWay ? null : real.findPath(...a); },
  };
});

const HERO: CharacterConfig = { name: 'Walls', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
let sounds: string[] = [];
let notes: string[] = [];
let now = 2_000_000;

beforeEach(() => {
  vi.spyOn(gameClock, 'now').mockImplementation(() => now);
  vi.spyOn(audio, 'play').mockImplementation(((name: string) => { sounds.push(name); return null; }) as never);
  game().newGame(HERO);
  useGameStore.setState({ notify: (m: string) => { notes.push(m); }, nodes: [] } as never);
  game().addItems({ stone: 400, plank: 100, wood: 100, iron_bar: 10 });
  useGameStore.setState({ unlocks: [...game().unlocks, 'keep', 'mining'] });
  sounds = [];
  notes = [];
  H.noWay = false;
  H.ways = 0;
  now += 10_000; // past any ram cooldown
});
afterEach(() => { vi.restoreAllMocks(); });

/** raise and finish a piece on a socket */
const stand = (socketId: string, partId: string) => {
  game().raiseKeepPart(socketId, partId);
  game().workKeepPart(socketId, 1);
};
/** the keep at (0, 0) with its ring whole: four corners (the south-east a turret), the east and south runs crenellated, the
 *  west a low run, and on the north `north`: the gatehouse, or a crenellated run */
const ring = (north: 'gatehouse' | 'wall_crenel' = 'gatehouse') => {
  expect(game().placeBuilding('keep', 0, 0, 0)).toBe(true);
  for (const s of ['nw', 'ne', 'sw']) stand(s, 'corner_block');
  stand('se', 'corner_turret');
  stand('e', 'wall_crenel');
  stand('s', 'wall_crenel');
  stand('w', 'wall_low');
  stand('n', north);
  sounds = [];
  notes = [];
};
const gateOpen = () => game().keep!.gateOpen?.n ?? 'absent';
const shut = () => game().toggleSiteGate('keep', 'n');
/** where the player is put who stands at (x, z) on foot, their feet at feetY */
const step = (x: number, z: number, feetY = 0) => collide(game(), false, { x, y: feetY, z }, x, z);
/** how close to a wall they come */
const R = frameOf(false).r;
/** how high the walk of a run is, and the platform of a corner turret */
const WALK = 3.84, PLATFORM = 2.88;
const grid = () => rebuildNav();

type Mob = EnemyData['mob'];
const raider = (x: number, z: number, o: Partial<EnemyData> = {}, m: Partial<Mob> = {}): EnemyData =>
  ({ id: 7, kind: 'bandit', hp: 8, scale: 1, raid: true, world: null, ...o,
    mob: { x, z, yaw: 0, state: 'chase', attackCd: 1, wanderT: 1, ...m } } as EnemyData);

describe('a finished keep stops walkers (the home grid)', () => {
  it('blocks the cells of its standing stone and leaves the bailey open; a shut gatehouse seals the ring', () => {
    ring();
    shut();
    grid();
    expect([navBlocked(0, 7.6), navBlocked(6, 6), navBlocked(-7.4, 0), navBlocked(0, -6.8)]).toEqual([true, true, true, true]);
    expect(navBlocked(2, 2)).toBe(false); // the bailey (the hall's socket is bare)
    expect(findPath(0, 20, 2, 2)).toBeNull();
  });

  it('walks through the gatehouse standing open, and through a ruin — a breach — with it shut', () => {
    ring();
    grid();
    expect(gateOpen()).toBe('absent'); // a gatehouse is open until it is shut: no old keep is shut
    expect(navBlocked(0, -6.8)).toBe(false);
    expect([navBlocked(-2.8, -6.8), navBlocked(2.8, -6.8)]).toEqual([true, true]); // its towers stand for all that
    expect(findPath(0, 20, 2, 2)).not.toBeNull();
    shut();
    game().damageKeepPart('e', 999, 'was battered');
    expect(game().keep!.ruined).toEqual({ e: true });
    grid();
    expect([navBlocked(0, -6.8), navBlocked(7.6, 0)]).toEqual([true, false]);
    expect(findPath(0, 20, 2, 2)).not.toBeNull();
  });

  it('leaves a piece still going up open, and stamps it once it is finished', () => {
    expect(game().placeBuilding('keep', 0, 0, 0)).toBe(true);
    game().raiseKeepPart('s', 'wall_crenel');
    grid();
    expect(navBlocked(0, 7.6)).toBe(false);
    game().workKeepPart('s', 1);
    grid();
    expect(navBlocked(0, 7.6)).toBe(true);
  });

  it('is another list of solids when its gatehouse shuts, and the very same one as long as nothing changes', () => {
    ring();
    const open = siteSolids(null);
    expect(open).toHaveLength(8);
    shut();
    const closed = siteSolids(null);
    expect(closed).not.toBe(open);
    expect(closed).toHaveLength(8);
    expect(siteSolids(null)).toBe(closed);
  });
});

describe('the player at the keep\'s walls (collide)', () => {
  it('is put back out of a wall at its face, from either side', () => {
    ring();
    const out = step(0, 7.9); // too near the south run's outer face
    expect(out.nx).toBeCloseTo(0, 9);
    expect(out.nz).toBeCloseTo(7.8 + R, 9);
    expect(step(0, 7.3).nz).toBeCloseTo(7.4 - R, 9); // and its inner one, from the bailey
    expect(step(-6.4, -7.9).nz).toBeCloseTo(-7.6 - R, 9); // a corner's
  });

  it('comes in from the bailey under the walk of a wall, right up to its stone', () => {
    ring();
    expect(step(0, 5.7)).toEqual({ nx: 0, nz: 5.7 });
    expect(step(0, 7)).toEqual({ nx: 0, nz: 7 });
  });

  it('walks the wall walks, behind their battlements, and the platform of a turret; never through a low run', () => {
    ring();
    expect(step(0, 6.8, WALK)).toEqual({ nx: 0, nz: 6.8 });
    expect(step(0, 7.3, WALK).nz).toBeCloseTo(7.4 - R, 9); // the battlements stand on the stone of the wall
    expect(step(4.3, 6.8, WALK)).toEqual({ nx: 4.3, nz: 6.8 }); // off the walk's end, over the rim of the turret
    const inIt = step(4.3, 6.8, PLATFORM); // and once down in it, inside its rim
    expect(inIt.nx).toBeCloseTo(4.4 + R, 9);
    expect(inIt.nz).toBeCloseTo(6.8, 9);
    expect(step(-6.5, 0.5, 2.5)).not.toEqual({ nx: -6.5, nz: 0.5 }); // into the walk of the low run, which is over them
  });

  it('passes the gatehouse standing open, is stopped by its towers and by it shut, and passes a ruin', () => {
    ring();
    expect(step(0, -7.9)).toEqual({ nx: 0, nz: -7.9 });
    expect(step(1.1, -6.8)).toEqual({ nx: 1.1, nz: -6.8 }); // the way through is as wide as the gate's: 3.2 m
    expect(step(1.3, -6.8).nx).toBeCloseTo(1.6 - R, 9);
    expect(step(-1.3, -6.8).nx).toBeCloseTo(-1.6 + R, 9);
    expect(step(3, -7.9).nz).toBeCloseTo(-7.6 - R, 9);
    shut();
    expect(step(0, -7.1).nz).toBeCloseTo(-7 - R, 9); // its portcullis, 0.4 m thick on the line of the wall
    expect(step(0, -6.5).nz).toBeCloseTo(-6.6 + R, 9);
    game().damageKeepPart('n', 999, 'was battered');
    expect(step(0, -6.8)).toEqual({ nx: 0, nz: -6.8 });
  });

  it('passes one in a side of the ring as well, between towers that stand to either side of the way', () => {
    expect(game().placeBuilding('keep', 0, 0, 0)).toBe(true);
    stand('e', 'gatehouse');
    expect(step(7.9, 0)).toEqual({ nx: 7.9, nz: 0 });
    expect([step(6.8, 1.3).nz, step(6.8, -1.3).nz]).toEqual([1.6 - R, -1.6 + R].map((z) => expect.closeTo(z, 9)));
    for (const z of [2.8, -2.8]) expect(step(7.9, z).nx).toBeCloseTo(7.6 + R, 9);
  });
});

describe('a sightline at the keep\'s walls', () => {
  it('is stopped by a wall, passes over it from its walk, and through the gatehouse only while it stands open', () => {
    ring();
    expect(hasLineOfSight(0, 1.2, 15, 0, 1.2, 2)).toBe(false);
    // a guard on the south run's walk leans out between its merlons, and is seen from down there as far as they show
    expect(inSight({ x: 0, y: WALK, z: 6.8 }, { x: 0, y: 0, z: 20 })).toBe(true);
    expect(inSight({ x: 0, y: 0, z: 12 }, { x: 0, y: WALK, z: 6.8 })).toBe(false);
    expect(hasLineOfSight(0, 1.2, -15, 0, 1.2, 0)).toBe(true);
    expect(hasLineOfSight(2.8, 1.2, -15, 2.8, 1.2, 0)).toBe(false); // one of its towers
    shut();
    expect(hasLineOfSight(0, 1.2, -15, 0, 1.2, 0)).toBe(false);
  });
});

describe('a raider at the keep\'s walls', () => {
  it('is put back out of a wall, half a metre off its stone — but not up on its walk', () => {
    ring();
    const m = raider(0, 7.9).mob;
    stopAtSolids(null, m, m, 0.5);
    expect(m.z).toBeCloseTo(7.8 + 0.5, 9);
    const up = raider(0, 6.6, {}, { elevated: true }).mob;
    stopAtEdge(null, up, up, WALK);
    expect(up.z).toBe(6.6);
  });

  it('batters the piece he is up against anywhere along it — never a gatehouse standing open', () => {
    ring();
    // 0.4 m off the south run's footprint, 3.5 m along it: 3.8 m from its middle; and not a metre off, on a way past it
    expect(keepInReach(raider(3.5, 8.4), game(), true).target?.socketId).toBe('s');
    expect(keepInReach(raider(0, 9.1), game(), true).target).toBeNull();
    expect(keepInReach(raider(0, -8.4), game(), true).target).toBeNull();
    shut();
    expect(keepInReach(raider(0, -8.4), game(), true).target?.socketId).toBe('n');
    expect(keepInReach(raider(0, -8.4, { raid: false, kind: 'skeleton' }), game(), true).target).toBeNull();
  });

  it('with no way to his mark inside the ring, makes for the shut gatehouse — round the walls, to its face', () => {
    ring();
    shut();
    grid();
    const way = siegeWay(game(), 0, 20, 2, 2)!;
    expect(way.at(-1)!.x).toBeCloseTo(0, 9);
    expect(way.at(-1)!.z).toBeCloseTo(-8.6, 9);
    expect(way.length).toBeGreaterThan(2); // a way round, not a beeline through the south run
    // and so does his chase of the player: makePathStep falls back to it (a raider at home), and notes him shut out —
    // what lets him batter the piece he comes up against (step.ts)
    const route: Route = { pts: [], i: 0, t: 0, tx: 0, tz: 0 };
    makePathStep(route, raider(0, 20).mob, 0.1, true)(2, 2);
    expect([route.pts.at(-1), route.siege]).toEqual([way.at(-1), true]);
    const straight: Route = { pts: [], i: 0, t: 0, tx: 0, tz: 0 };
    makePathStep(straight, raider(0, 20).mob, 0.1)(2, 2);
    expect([straight.pts, straight.siege]).toEqual([[], false]);
    // the gatehouse opened: his way in, through it, and no longer shut out
    shut();
    grid();
    makePathStep(route, raider(0, 20).mob, 2, true)(2, 2); // past its timer
    expect(route.siege).toBe(false);
    expect(route.pts.at(-1)).toEqual({ x: 2.5, z: 2.5 });
  });

  it('far off with the gatehouse open is not shut out — the search gives up at its cap, the way is there — and gets it', () => {
    ring();
    grid();
    // 60 m south of a ring whose gate is on the north: the way round is past the search's cap, which is not no way
    expect(findPath(0, 60, 2, 2)).toBeNull();
    expect(navReachable(0, 60, 2, 2)).toBe(true);
    const route: Route = { pts: [], i: 0, t: 0, tx: 0, tz: 0 };
    makePathStep(route, raider(0, 60).mob, 0.1, true)(2, 2);
    expect(route.siege).toBe(false);
    expect(route.pts.at(-1)).toEqual({ x: 2.5, z: 2.5 });
    // shut, there is none — from far off or from beside it — and he is shut out
    shut();
    grid();
    expect([navReachable(0, 60, 2, 2), navReachable(0, 20, 2, 2), navReachable(0, 60, 30, 30)]).toEqual([false, false, true]);
    makePathStep(route, raider(0, 60).mob, 2, true)(2, 2); // past its timer
    expect(route.siege).toBe(true);
    // and a breach is a way in again
    game().damageKeepPart('e', 999, 'was battered');
    grid();
    expect(navReachable(0, 60, 2, 2)).toBe(true);
  });

  it.each(['the gatehouse opened', 'the east run ruined'])('battering a piece, works out his way again on its timer — %s, he leaves off', (opening) => {
    const was = { x: playerState.x, z: playerState.z };
    playerState.x = 2;
    playerState.z = 2; // the player in the bailey
    try {
      ring();
      shut();
      grid();
      // shut out, he has come up against the south run and swings at it
      const data = raider(0, 8.4);
      const path = { current: { pts: [], i: 0, t: 0.5, tx: 2, tz: 2, siege: true } as Route };
      const f = { data, group: { current: new THREE.Group() }, rigRef: { current: null }, scatter: { current: null }, path,
        clip: '', setClip: () => {}, cue: { n: 0, held: false }, setCue: () => {}, pace: { current: { x: 0, z: 0, v: 0 } }, setRidePace: () => {}, remove: () => {},
        enemyAtHome: true, speed: 2.7 };
      const frames = (n: number) => { for (let i = 0; i < n; i++) stepEnemy(f, 0.05); };
      frames(30); // past his route's timer: still shut out, so still at it
      expect([data.mob.state, path.current.siege]).toEqual(['attack', true]);
      expect(game().keep!.hp?.s).toBeDefined();
      if (opening === 'the gatehouse opened') shut();
      else game().damageKeepPart('e', 999, 'was battered');
      grid();
      const hp = game().keep!.hp?.s;
      frames(30);
      expect([data.mob.state, path.current.siege, game().keep!.hp?.s]).toEqual(['chase', false, hp]);
    } finally {
      Object.assign(playerState, was);
    }
  });

  it('with no gatehouse, makes for the nearest piece; with no mark inside, or nothing standing, keeps his own way', () => {
    ring('wall_crenel');
    grid();
    const way = siegeWay(game(), 0, 20, 2, 2)!;
    expect(way.at(-1)!.z).toBeCloseTo(8.6, 9); // outside the south run, the nearest
    expect(siegeWay(game(), 0, 20, 30, 30)).toBeNull();
    useGameStore.setState({ keep: { ...game().keep!, parts: {}, built: {} } });
    expect(siegeWay(game(), 0, 20, 2, 2)).toBeNull();
  });

  it('tries a way to at most SIEGE_RETARGETS pieces, the gatehouse first; with none, goes straight at the nearest', () => {
    ring();
    shut();
    H.noWay = true;
    H.ways = 0;
    const way = siegeWay(game(), 3, 20, 2, 2)!;
    expect(H.ways).toBe(SIEGE_RETARGETS);
    expect(way).toHaveLength(1);
    expect(way[0].x).toBeCloseTo(0, 9);
    expect(way[0].z).toBeCloseTo(8.6, 9); // the south run, nearest him
  });
});

describe('the gatehouse opens and shuts', () => {
  it('shuts and opens on its own action, a standing gatehouse only', () => {
    ring();
    shut();
    expect(gateOpen()).toBe(false);
    expect(notes).toEqual(['You close the Gatehouse.']);
    expect(sounds).toEqual(['portcullis']);
    shut();
    expect(gateOpen()).toBe(true);
    game().toggleSiteGate('keep', 's'); // a wall run is no gate
    expect(game().keep!.gateOpen).toEqual({ n: true });
    game().damageKeepPart('n', 999, 'was battered');
    shut(); // nor is a ruin
    expect(gateOpen()).toBe(true);
  });

  it('is burst open by a ram when shut, and passed by when open', () => {
    ring();
    shut();
    notes = [];
    sounds = [];
    ramCheck('raider_ram', 0, -8.5);
    expect(gateOpen()).toBe(true);
    expect(game().keep!.hp).toBeUndefined();
    expect(notes).toEqual(['The ram breaks the Gatehouse open!']); // (and not that the player opened it)
    expect(sounds).toContain('ram');
    now += 1000;
    sounds = [];
    ramCheck('raider_ram', 0, -8.5);
    expect(sounds).toEqual([]);
    expect(game().keep!.hp).toBeUndefined();
  });

  it('is what the raiders\' ram makes for when shut, after any shut gate of the player\'s own', () => {
    ring();
    expect(raiderRamGate(game().buildings, game().gateOpen, game().keep)).toBeUndefined();
    shut();
    const at = raiderRamGate(game().buildings, game().gateOpen, game().keep)!;
    expect(at.id).toBe('keep:n');
    expect(at.x).toBeCloseTo(0, 9);
    expect(at.z).toBeCloseTo(-6.8, 9);
    const gate: PlacedBuilding = { id: 'g1', type: 'gate', x: 20, z: 20, y: 0, rot: 0, built: 1, world: null };
    expect(raiderRamGate([gate], { g1: false }, game().keep)?.id).toBe('g1');
  });

  it('offers its Open / Close at its own height, and a battered one\'s repair beside it, at its foot', () => {
    ring();
    const camera = new THREE.PerspectiveCamera();
    const aimed = (lx: number, ly: number, lz: number) => {
      camera.position.set(0, 1.6, -9.6);
      camera.lookAt(lx, ly, lz);
      camera.updateMatrixWorld(true);
      return findTarget({ camera, pos: { current: camera.position.clone() } }, game());
    };
    const offered = (lx: number, ly: number, lz: number) => {
      const t = aimed(lx, ly, lz);
      return t && [t.kind, t.site, t.label];
    };
    expect(offered(0, 1.6, -6.8)).toEqual(['gate', 'keep', 'Close the Gatehouse']);
    // taken up, it shuts the gatehouse (performAction's gate branch, by the target's site)
    const ctx = { grounded: { current: true }, pos: { current: new THREE.Vector3() }, talkCooldown: { current: 0 },
      vel: { current: new THREE.Vector3() }, yaw: { current: 0 } };
    performAction(ctx, aimed(0, 1.6, -6.8)!, game());
    expect(gateOpen()).toBe(false);
    game().damageKeepPart('n', 10, 'was battered');
    expect(offered(0, 1.6, -6.8)).toEqual(['gate', 'keep', 'Open the Gatehouse']);
    expect(offered(0, 0, -6.8)).toEqual(['repair', 'keep', expect.stringMatching(/^Repair the Gatehouse \(26\/36\)/)]);
  });

  it('is a hole in the fort\'s seal standing open, as a raised gate is, and closes it shut', () => {
    ring();
    useGameStore.setState({ buildings: [...game().buildings, { id: 'w9', type: 'stonewall', x: 20, z: -20, rot: 0, built: 1, world: null }] });
    refreshFort(true);
    expect(fortState.enclosed).toBe(false);
    shut();
    refreshFort(true);
    expect(fortState.enclosed).toBe(true);
  });
});

describe('Photo Mode puts the player back', () => {
  const at = (x: number, y: number, z: number) => ({ current: new THREE.Vector3(x, y, z) });

  it('where it found them, on the ground or not, wherever its flight took them', () => {
    const pos = at(1, 1.6, 2), grounded = { current: true }, vel = { current: new THREE.Vector3(0, -3, 0) };
    photoReturn(true, false, pos, grounded, vel);
    pos.current.set(1, 5, -10); // flown over the wall, into the bailey
    grounded.current = false;
    photoReturn(true, false, pos, grounded, vel);
    photoReturn(false, false, pos, grounded, vel);
    expect([pos.current.toArray(), grounded.current, vel.current.toArray()]).toEqual([[1, 1.6, 2], true, [0, 0, 0]]);
    expect(playerState.photoFrom).toBeNull();
    pos.current.set(4, 1.6, 4);
    photoReturn(false, false, pos, grounded, vel); // and leaves them be after
    expect(pos.current.toArray()).toEqual([4, 1.6, 4]);
  });

  it('keeps a relocation made while it is on (knocked out, carried to camp)', () => {
    const pos = at(1, 1.6, 2), grounded = { current: true }, vel = { current: new THREE.Vector3() };
    photoReturn(true, false, pos, grounded, vel);
    pos.current.set(30, 1.6, 30);
    photoReturn(true, true, pos, grounded, vel);
    pos.current.set(31, 4, 30);
    photoReturn(false, false, pos, grounded, vel);
    expect(pos.current.toArray()).toEqual([30, 1.6, 30]);
  });

  it('and walk\'s floor track is begun afresh after a frame walk did not run (Photo Mode, an engine), kept otherwise', () => {
    const track = { current: { ...newFloorTrack(), x: 5, z: 5, y: 0.4, grade: 0.2 } };
    const walked = { current: true };
    const held = track.current;
    keepFloorTrack(true, walked, track);
    expect(track.current).toBe(held);
    keepFloorTrack(false, walked, track); // a frame of flight
    expect([track.current, walked.current]).toEqual([held, false]);
    keepFloorTrack(true, walked, track);
    expect(track.current).toEqual(newFloorTrack());
    expect(walked.current).toBe(true);
  });
});
