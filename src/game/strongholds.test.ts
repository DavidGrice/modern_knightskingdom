import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { ownToWorld } from '@/lib/math';
import { combatState, fireBolt, playerAttack, stepBolt, useBoltStore, useEnemyStore, type EnemyData } from '@/game/combat';
import { cartState } from './carts';
import { collide } from './playerPhysics/collide';
import { WALK_HIGH, WALK_LOW } from './nav/grid';
import { findPathIn, getNavGrid, hasLineOfSight, inSight, GROUND_LOS_Y } from './navgrid';
import { makePathStep } from './enemyAi/movement';
import { stopAtEdge, stopAtSolids } from './walking';
import { stepEnemy } from './enemyAi/step';
import { walkwayStands } from './enemyAi/climb';
import { leapOn } from './combat/bite';
import { knockDown } from './combat/knockdown';
import { LEAPS } from './crafting/elements';
import { campGuardDirector, hideoutGuardDirector } from './directors/campGuards';
import { hideoutGuardAt } from './directors/state';
import { HIDEOUTS, HIDEOUT_AT, SITE_HALF, hideoutSpot } from './data/hideouts';
import { STRONGHOLD_GATE, STRONGHOLD_SOCKETS } from './data/stronghold';
import { TEMPLATE_ARRIVAL_SPAWN } from './data/worlds';
import { EYE_HEIGHT } from './data/world';
import { validateGameData } from './data/validate';
import { BUILDABLE_BY_ID } from './data/buildables';
import { pieceLock } from '@/components/hud/build/offers';
import { crossbowmenPosts, fortifiedSites, sentrySpots, strongholdSite } from './strongholds';
import { siteById, siteCovers, siteSocketGap, siteSocketOutside, siteSocketWorld, siteSockets, sitesIn, type SocketSite } from './sites/sites';
import { feetOf, standingY, unregisterHitbox } from './hitbox';
import { frameOf } from './playerPhysics/body';
import { roomFor } from './solidGeometry';
import { siteSolids, solidsIn } from './solids';
import { standFoe } from '@/testing/figure';
import { plate } from '@/testing/ground';
import { peopleHere } from '@/components/fps/aimReadout';
import { aimAt } from './targeting';
import { mountGround, unmountGround } from './ground';
import { playerState } from './playerState';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig, PlacedBuilding } from './types';

// G-15b · an outlaw band's camp and stronghold at its hideout: the stronghold's plan on the band's ground, raised as the
// band grows and left standing when it is beaten back, its sections solid to the player, the walkers and a sightline
// there, its sentries and crossbowmen (made up on their cooldown from a loss, and to what its strength calls for as the
// player comes), a crossbowman held to his post, a band's man hit where his figure stands; a destination's placed pieces
// solid to the player; the keep's foundation kept at home.

const H = vi.hoisted(() => ({ hits: [] as number[] }));
vi.mock('@/game/combat', async (original) => {
  const real = await original<typeof import('@/game/combat')>();
  return { ...real, damagePlayer: (n: number) => { H.hits.push(n); } };
});

const HERO: CharacterConfig = { name: 'Outlaw', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const WOLVES = HIDEOUT_AT['template-03'];
const G = WOLVES.destination;
const Y = WOLVES.groundY;
let notes: string[] = [];

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ notify: (m: string) => { notes.push(m); }, nodes: [] } as never);
  useEnemyStore.setState({ enemies: [] });
  notes = [];
  H.hits = [];
});
afterEach(() => {
  unmountGround();
  cartState.pushingId = null;
  cartState.hitchedId = null;
  vi.restoreAllMocks();
});

/** the bands at these strengths, with every other field a fresh game's */
const bands = (wolves: number, lances = 0) => game().hideouts.map((h) => ({ ...h, strength: h.destination === G ? wolves : lances }));
/** the Reed Wolves at `n`, and a day turned on it (the stronghold raised at its dawn) */
const grow = (n: number) => {
  useGameStore.setState({ hideouts: bands(n) });
  game().turnHideouts(game().hideouts[0].lastGrowthDay);
};
const fort = () => siteById(game(), WOLVES.id)!;
/** a spot at one of its sockets: `along` its piece, and `out` from the line it stands on, away from the bailey */
const spotAt = (socket: string, along: number, out: number) => {
  const { x, z, yaw } = siteSocketWorld(fort(), socket)!;
  return ownToWorld({ x, z, turn: yaw }, along, -out);
};
/** how far out from that line somebody is */
const farOut = (socket: string, p: { x: number; z: number }) => {
  const s = siteSocketWorld(fort(), socket)!;
  return -((p.x - s.x) * Math.sin(s.yaw) + (p.z - s.z) * Math.cos(s.yaw));
};
/** the outer face of a wall run's stone is as far out as that (metres), but where a buttress stands out of it: not so far
 *  along from its middle */
const FACE = 0.8, BARE = 1;
/** whether there is room there for somebody this broad, between its walls */
const free = (p: { x: number; z: number }, r: number) => roomFor(siteSolids(G), [], p.x, p.z, { r, low: Y + WALK_LOW, high: Y + WALK_HIGH });
const partsOf = (s: SocketSite) => Object.values(s.parts).sort().join(' ');
/** an enemy's frame at a destination, for stepEnemy */
const frame = (data: EnemyData) => {
  const f = {
    data, group: { current: new THREE.Group() }, rigRef: { current: null }, scatter: { current: null },
    path: { current: { pts: [], i: 0, t: 0, tx: 0, tz: 0 } }, clip: '', setClip: (clip: string) => { f.clip = clip; }, cue: { n: 0, held: false },
    setCue: () => {}, pace: { current: { x: 0, z: 0, v: 0 } }, setRidePace: () => {}, remove: () => {}, enemyAtHome: false, speed: 2.7,
  };
  return f;
};
const wasPlayer = { ...playerState };
afterEach(() => { Object.assign(playerState, wasPlayer); });
/** the enemy store's own spawn, as Enemies.tsx hands it to the directors */
const realSpawn = ((kind: string, x: number, z: number, raid: boolean) => useEnemyStore.getState().spawn(kind as never, x, z, raid)) as never;

describe("the stronghold's plan", () => {
  it('stands inside each band\'s 40 m square of walkable ground, raised to the full, and the data says so too', () => {
    expect(validateGameData().filter((l) => l.includes('stronghold'))).toEqual([]);
    for (const site of HIDEOUTS) {
      const s = strongholdSite(site, 5), at = hideoutSpot(site);
      expect(siteSockets(s)).toHaveLength(16);
      for (const sock of siteSockets(s)) {
        const p = siteSocketWorld(s, sock.id)!;
        expect(Math.abs(p.x - at.x) + p.hx).toBeLessThanOrEqual(SITE_HALF);
        expect(Math.abs(p.z - at.z) + p.hz).toBeLessThanOrEqual(SITE_HALF);
      }
    }
  });

  it('closes round its bailey: every piece meets the next, corner to run to run, with one gate', () => {
    const s = strongholdSite(WOLVES, 5);
    // walking the ring's middle line, every half metre is on some piece's ground
    for (let t = 0; t < 4 * 29.6; t += 0.5) {
      const side = Math.floor(t / 29.6), u = (t % 29.6) - 14.8;
      const [lx, lz] = [[u, -14.8], [14.8, u], [-u, 14.8], [-14.8, -u]][side];
      const c = Math.cos(s.rot!), sn = Math.sin(s.rot!);
      const x = s.x + lx * c + lz * sn, z = s.z - lx * sn + lz * c;
      expect(Math.min(...STRONGHOLD_SOCKETS.map((k) => siteSocketGap(s, k.id, x, z)))).toBeLessThan(1e-9);
    }
    expect(STRONGHOLD_SOCKETS.filter((k) => k.id === STRONGHOLD_GATE)).toHaveLength(1);
  });

  it('turns its gate to the side the arrival lies on', () => {
    for (const site of HIDEOUTS) {
      const s = strongholdSite(site, 5), arrival = TEMPLATE_ARRIVAL_SPAWN[site.destination];
      const d = (k: string) => { const p = siteSocketWorld(s, k)!; return Math.hypot(p.x - arrival.x, p.z - arrival.z); };
      expect(d(STRONGHOLD_GATE)).toBe(Math.min(...['n2', 'e2', STRONGHOLD_GATE, 'w2'].map(d)));
    }
  });
});

describe('the stronghold as the band grows', () => {
  it('none for a camp; at 3 bastions and low walls, the gate\'s gap open; from 4 turrets, crenellated runs and the gatehouse, shut', () => {
    grow(2);
    expect(game().sites).toEqual([]);
    grow(3);
    expect(partsOf(fort())).toBe(`${'corner_block '.repeat(4)}${'wall_low '.repeat(11)}`.trim());
    expect(fort().parts[STRONGHOLD_GATE]).toBeUndefined();
    expect([fort().world, fort().y, fort().layout]).toEqual([G, Y, 'stronghold']);
    grow(4);
    expect(partsOf(fort())).toBe(`${'corner_turret '.repeat(4)}gatehouse ${'wall_crenel '.repeat(11)}`.trim());
    expect(fort().gateOpen).toEqual({ [STRONGHOLD_GATE]: false });
    expect(Object.values(fort().built).every((b) => b === 1)).toBe(true);
    const at4 = game().sites;
    grow(5);
    expect(game().sites).toBe(at4); // nothing more to raise: the same list
  });

  it('is left standing when the band is beaten back, and mended only while it stands at 3 or more', () => {
    grow(4);
    game().damageSitePart(WOLVES.id, 'e2', 999, 'was battered');
    expect(fort().ruined).toEqual({ e2: true });
    expect(notes.at(-1)).toBe('The Crenellated Wall was battered and is a ruin now.'); // the band's to rebuild, not his
    grow(2);
    expect(partsOf(fort())).toContain('corner_turret'); // its walls stand, a fortress still
    expect(fort().ruined).toEqual({ e2: true }); // and its breach stays open
    grow(3);
    expect(fort().ruined ?? {}).toEqual({}); // mended at its dawn, the gatehouse shut
    expect(partsOf(fort())).toContain('gatehouse');
    grow(0);
    expect(game().sites).toHaveLength(1);
  });

  it('comes to a save from before the strongholds at its next dawn, and goes into the save and back', () => {
    useGameStore.setState({ hideouts: bands(5, 3), sites: [] });
    const old = JSON.parse(JSON.stringify(game().toSave()));
    delete old.sites;
    game().loadFromSave(old);
    expect(game().sites).toEqual([]);
    game().turnHideouts(game().hideouts[0].lastGrowthDay);
    expect(game().sites.map((s) => [s.id, s.world, s.parts[STRONGHOLD_GATE] ?? null])).toEqual([
      ['reed_wolves', 'template-03', 'gatehouse'], ['broken_lances', 'template-06', null],
    ]);
    const was = game().sites;
    game().loadFromSave(JSON.parse(JSON.stringify(game().toSave())));
    expect(game().sites).toEqual(was);
    expect(fortifiedSites(game().sites, game().hideouts)).toBe(game().sites);
  });

  it('is loaded where its hideout lies now, wherever that was when it was saved, its walls as battered as they were', () => {
    const now = strongholdSite(WOLVES, 4);
    const battered = { ...now, hp: { [STRONGHOLD_GATE]: 3 }, gateOpen: { [STRONGHOLD_GATE]: true } };
    const cellar = { ...now, id: 'cellar', x: 4, z: 5 }; // a site that is no band's
    useGameStore.setState({ sites: [{ ...battered, x: now.x + 112, z: now.z - 9, y: 0, rot: Math.PI / 2 }, cellar] });
    game().loadFromSave(JSON.parse(JSON.stringify(game().toSave())));
    expect(game().sites).toEqual([battered, cellar]);
  });

  it('is never the player\'s: nothing of it is in his keep, his sites at home, or his interaction', () => {
    grow(4);
    expect(sitesIn(game(), null)).toEqual([]);
    expect(sitesIn(game(), G).map((s) => s.id)).toEqual([WOLVES.id]);
    expect(game().keep).toBeNull();
  });
});

describe("the stronghold's sections are solid", () => {
  it('its finished sections are in its destination\'s solids on its ground, a ruin is not, and home\'s are not touched', () => {
    grow(3);
    expect(siteSolids(G)).toHaveLength(15);
    expect(solidsIn(G)).toEqual(expect.arrayContaining([...siteSolids(G)]));
    expect(siteSolids(G).every((s) => s.y === Y && s.shape.top > 3)).toBe(true);
    grow(4);
    expect(siteSolids(G)).toHaveLength(16);
    game().damageSitePart(WOLVES.id, 'e2', 999);
    expect(siteSolids(G)).toHaveLength(15);
    expect(siteSolids(null)).toEqual([]);
    expect(siteSolids('template-06')).toEqual([]);
  });

  it('its gate lets nobody through while it is shut, and when it is open whoever goes between its towers', () => {
    grow(4);
    const through = () => [-3, 0, 3].map((along) => free(spotAt(STRONGHOLD_GATE, along, 0), 0.5));
    expect(through()).toEqual([false, false, false]);
    game().toggleSiteGate(WOLVES.id, STRONGHOLD_GATE);
    expect(through()).toEqual([false, true, false]);
  });

  it('stops the player at a wall (collide at the destination), and lets him through the gate\'s gap and a breach', () => {
    useGameStore.setState({ destination: G });
    grow(3);
    const step = (p: { x: number; z: number }) => collide(game(), false, { x: p.x, y: Y, z: p.z }, p.x, p.z);
    const face = spotAt('e2', BARE, FACE + 0.1);
    const out = step(face);
    expect(farOut('e2', { x: out.nx, z: out.nz })).toBeCloseTo(FACE + frameOf(false).r, 6);
    const gap = siteSocketWorld(fort(), STRONGHOLD_GATE)!;
    expect(step(gap)).toEqual({ nx: gap.x, nz: gap.z });
    grow(4);
    expect(step(gap)).not.toEqual({ nx: gap.x, nz: gap.z });
    game().damageSitePart(WOLVES.id, 'e2', 999);
    expect(step(face)).toEqual({ nx: face.x, nz: face.z });
  });

  it('keeps the walkers out: its cells blocked on the destination\'s grid, a way round to the gap, an enemy put back out', () => {
    useGameStore.setState({ destination: G });
    grow(3);
    const grid = getNavGrid(G);
    grid.recentre(fort().x, fort().z);
    grid.rebuild();
    const wall = spotAt('n2', 0, FACE - 0.2), gap = siteSocketWorld(fort(), STRONGHOLD_GATE)!;
    expect([grid.isWalkable(wall.x, wall.z), grid.isWalkable(fort().x, fort().z)]).toEqual([false, true]);
    // from behind its back wall to its middle: round the ring, and in by the gate's gap
    const behind = siteSocketOutside(fort(), 'n2', 6)!;
    const way = findPathIn(G, behind.x, behind.z, fort().x, fort().z)!;
    expect(way).not.toBeNull();
    expect(Math.min(...way.map((p) => Math.hypot(p.x - gap.x, p.z - gap.z)))).toBeLessThan(4); // within the gap's 8 m
    // an enemy there pressed into a wall is put back out of it; one up on a walk is not
    const m = { ...spotAt('n2', BARE, FACE - 0.1), lift: Y } as EnemyData['mob']; // (its ground is not laid here: at the height it has)
    stopAtSolids(G, m, m, 0.5);
    expect(farOut('n2', m)).toBeCloseTo(FACE + 0.5, 6);
    const up = { x: wall.x, z: wall.z, elevated: true } as EnemyData['mob'];
    stopAtEdge(G, up, up, Y + 3.84);
    expect([up.x, up.z]).toEqual([wall.x, wall.z]);
    // at home, nothing of it
    const home = { x: wall.x, z: wall.z } as EnemyData['mob'];
    stopAtSolids(null, home, home, 0.5);
    expect([home.x, home.z]).toEqual([wall.x, wall.z]);
  });

  it('holds a bandit outside its shut ring, chasing the player in its bailey, to the wall\'s outer face (stepEnemy)', () => {
    useGameStore.setState({ destination: G });
    grow(4);
    mountGround(G, plate(fort().x, Y, fort().z, 100));
    const behind = siteSocketOutside(fort(), 'n2', 1.5)!;
    useEnemyStore.getState().spawn('bandit', behind.x, behind.z, false);
    const man = useEnemyStore.getState().enemies[0];
    Object.assign(playerState, { x: fort().x, z: fort().z, y: Y });
    const f = frame(man);
    for (let i = 0; i < 200; i++) stepEnemy(f as never, 0.05);
    // he made for the player (straight at the stone, with no way round to him), and is still outside it
    expect(Math.hypot(man.mob.x - behind.x, man.mob.z - behind.z)).toBeGreaterThan(0.9);
    expect(free(man.mob, 0.5 - 1e-6)).toBe(true);
    expect(Math.hypot(man.mob.x - fort().x, man.mob.z - fort().z)).toBeGreaterThan(15);
  });

  it('stops a sightline at its walls; from a wall-walk one passes over the parapet to a player out on the ground', () => {
    grow(4);
    const out = siteSocketOutside(fort(), 'e2', 6)!, inside = { x: fort().x, z: fort().z };
    expect(hasLineOfSight(out.x, Y + GROUND_LOS_Y, out.z, inside.x, Y + GROUND_LOS_Y, inside.z, G)).toBe(false);
    expect(hasLineOfSight(out.x, Y + GROUND_LOS_Y, out.z, inside.x, Y + GROUND_LOS_Y, inside.z, 'template-06')).toBe(true);
    const [post] = crossbowmenPosts(fort(), 4);
    const far = siteSocketOutside(fort(), post.socket, 9)!, foot = siteSocketOutside(fort(), post.socket, 0.6)!;
    expect(inSight(post, { ...far, y: Y }, G)).toBe(true);
    expect(inSight(post, { ...foot, y: Y }, G)).toBe(false);
  });
});

describe("a band's men at its hideout", () => {
  const spawned: [string, number, number, boolean][] = [];
  // the band's destination the player was at on the director's last tick: the directors' own cell (directors/state.ts),
  // cleared by each test's new game
  const run = (timer = 0) => {
    spawned.length = 0;
    const t = { current: timer };
    const spawn = ((kind: string, x: number, z: number, raid: boolean) => {
      spawned.push([kind, x, z, raid]);
      useEnemyStore.getState().spawn(kind as never, x, z, raid);
    }) as never;
    hideoutGuardDirector(game(), useEnemyStore.getState().enemies, spawn, t, hideoutGuardAt);
    return t.current;
  };
  const men = () => useEnemyStore.getState().enemies.map((e) => ({ kind: e.kind, ranged: !!e.ranged, elevated: !!e.mob.elevated, post: e.mob.postSocket ?? null }));

  it('a sentry a strength by its fire, two at most, plain bandits — none scattered, none away from it', () => {
    useGameStore.setState({ destination: G, hideouts: bands(0) });
    run();
    expect(spawned).toEqual([]);
    useGameStore.setState({ hideouts: bands(1) });
    expect(run()).toBeGreaterThan(19);
    expect(spawned).toEqual([['bandit', ...Object.values(sentrySpots(WOLVES, null)[0]), false]]);
    expect(run()).toBeGreaterThanOrEqual(20); // one is there: nothing to make up, the cooldown kept whole for a loss
    useGameStore.setState({ hideouts: bands(2) });
    run();
    expect(men().map((m) => m.kind)).toEqual(['bandit', 'bandit']);
    useGameStore.setState({ destination: 'template-06' });
    run();
    expect(spawned).toEqual([]);
    useGameStore.setState({ destination: G });
    run(5);
    expect(spawned).toEqual([]); // back, both his standing: nothing to make up
    useEnemyStore.getState().enemies[1].mob.state = 'dying';
    run(5);
    expect(spawned).toEqual([]); // one felled: on its cooldown
  });

  it('makes a man lost up on its cooldown, 20-30 s from his loss (not at the next tick after a quiet spell), and every man at once as the player comes — unless a probe holds it off', () => {
    const t = { current: 0 };
    const tick = () => hideoutGuardDirector(game(), useEnemyStore.getState().enemies, realSpawn, t, hideoutGuardAt);
    const s1 = () => useEnemyStore.getState().enemies.filter((e) => e.mob.postSocket === 's1' && e.mob.state !== 'dying');
    const fell = () => { s1()[0].mob.state = 'dying'; }; // shot off his post
    /** he goes home (the director ticking there) and comes back */
    const awayAndBack = () => {
      useGameStore.setState({ destination: null });
      tick();
      useGameStore.setState({ destination: G });
      tick();
    };
    useGameStore.setState({ destination: G });
    grow(4);
    // the cooldown at its shortest (20 s) and at its longest (just under 30)
    for (const r of [0, 0.999]) {
      vi.spyOn(Math, 'random').mockReturnValue(r);
      awayAndBack(); // as he comes, every man up at once
      expect(useEnemyStore.getState().enemies.filter((e) => e.mob.state !== 'dying')).toHaveLength(4);
      for (let s = 0; s < 60; s++) tick(); // a minute, every man up
      fell();
      for (let s = 0; s < 20; s++) tick();
      expect(s1()).toHaveLength(0); // 20 s on, his post is empty still
      for (let s = 0; s < 11; s++) tick();
      expect(s1()).toHaveLength(1); // made up by 31 s
    }
    // one felled and the player gone home and back within the cooldown: made up as he comes
    fell();
    tick();
    awayAndBack();
    expect(s1()).toHaveLength(1);
    // held off by a probe (a timer of 1e9): nobody made up, while he is there or as he comes
    t.current = 1e9;
    fell();
    for (let s = 0; s < 40; s++) tick();
    awayAndBack();
    expect(s1()).toHaveLength(0);
  });

  it('takes away as the player comes the men its strength no longer calls for: beaten back to 0, nobody; to 2 with its stronghold standing, the gate\'s two', () => {
    const tick = () => hideoutGuardDirector(game(), useEnemyStore.getState().enemies, realSpawn, { current: 0 }, hideoutGuardAt);
    /** he goes home (the director ticking there), the band is set to `n` meanwhile (and its dawn turned), and he comes back */
    const away = (n: number) => {
      useGameStore.setState({ destination: null });
      tick();
      grow(n);
      useGameStore.setState({ destination: G });
      tick();
    };
    const where = () => useEnemyStore.getState().enemies.map((e) => e.mob.postSocket ?? `${e.mob.homeX},${e.mob.homeZ}`);
    useGameStore.setState({ destination: G });
    grow(4);
    tick();
    const gate = sentrySpots(WOLVES, fort()).map((p) => `${p.x},${p.z}`);
    expect(where()).toEqual([...gate, 's1', 's3']);
    // beaten back while he is there: nobody goes before he comes again
    grow(2);
    tick();
    expect(where()).toEqual([...gate, 's1', 's3']);
    away(0);
    expect(useEnemyStore.getState().enemies).toEqual([]);
    away(4);
    expect(where()).toEqual([...gate, 's1', 's3']);
    away(2);
    // two sentries before the gate, no crossbowman on its walls, none in its bailey
    expect(where()).toEqual(gate);
    expect(useEnemyStore.getState().enemies.filter((e) => siteCovers(fort(), e.mob.x, e.mob.z))).toEqual([]);
  });

  it('meets a player sworn to Cedric too, and is never Gilbert, whom Cedric\'s camp still keeps', () => {
    useGameStore.setState({ destination: G, alliance: 'cedric', hideouts: bands(2) });
    run();
    expect(spawned.map((s) => s[0])).toEqual(['bandit', 'bandit']);
    // Cedric's camp: as it was (goldens), and no band's men there
    const calls: unknown[] = [];
    useGameStore.setState({ alliance: null, destination: 'template-05', completedQuests: ['knights_arms'] });
    campGuardDirector(game(), [], ((...a: unknown[]) => { calls.push(a[0]); }) as never, { current: 0 });
    expect(calls).toEqual(['gilbert', 'bandit']);
  });

  it('with a stronghold, its sentries before the gate, and crossbowmen on its wall-walks: two at 4, beside the gate, four at 5', () => {
    useGameStore.setState({ destination: G });
    grow(3);
    run();
    const gate = siteSocketOutside(fort(), STRONGHOLD_GATE, 4)!;
    expect(spawned.map((s) => Math.round(Math.hypot(s[1] - gate.x, s[2] - gate.z) * 10) / 10)).toEqual([2.5, 2.5]);
    expect(men().filter((m) => m.post)).toEqual([]);
    grow(4);
    run();
    expect(men().filter((m) => m.post)).toEqual([
      { kind: 'bandit', ranged: true, elevated: true, post: 's1' },
      { kind: 'bandit', ranged: true, elevated: true, post: 's3' },
    ]);
    const posted = useEnemyStore.getState().enemies.find((e) => e.mob.postSocket === 's1')!;
    // on the walk as it is drawn, 3.84 m up and close behind its parapet, his crossbow in the gap to his right
    const near = (p: { x: number; z: number }) => ({ x: expect.closeTo(p.x, 6), z: expect.closeTo(p.z, 6) });
    expect(posted.mob).toMatchObject({ ...near(spotAt('s1', -0.3, 0.4)), postY: Y + 3.84, postSite: WOLVES.id });
    // looking straight out over it, which is not the way from the plan's middle: s1 is off that
    const { x, z, yaw } = posted.mob;
    expect({ x: x - 1.5 * Math.sin(yaw), z: z - 1.5 * Math.cos(yaw) }).toEqual(near(spotAt('s1', -0.3, 1.9)));
    grow(5);
    run();
    expect(men().filter((m) => m.post).map((m) => m.post)).toEqual(['s1', 's3', 'e2', 'w2']);
    expect(men().filter((m) => !m.post)).toHaveLength(2);
  });

  it('mans its gate and walls and takes the camp\'s sentries away as the player comes, when its stronghold rose round the camp while he was away, and counts them wherever they wander', () => {
    useGameStore.setState({ destination: G, hideouts: bands(2) });
    run();
    // he leaves by Return home with both alive (they stay, as every enemy at a template does), the director ticking at
    // home; the band grows meanwhile
    useGameStore.setState({ destination: null });
    run();
    grow(4);
    useGameStore.setState({ destination: G });
    run();
    const gate = sentrySpots(WOLVES, fort());
    expect(spawned.slice(0, 2).map((s) => [s[1], s[2]])).toEqual(gate.map((p) => [p.x, p.z]));
    // the camp's two, walled in the bailey, gone: the gate's two stand, and the two crossbowmen on the walls
    expect(useEnemyStore.getState().enemies.map((e) => e.mob.postSocket ?? [e.mob.homeX, e.mob.homeZ])).toEqual([
      ...gate.map((p) => [p.x, p.z]), 's1', 's3',
    ]);
    // a gate sentry who has wandered off is his post's still: nobody comes in his place
    const one = useEnemyStore.getState().enemies.find((e) => e.mob.homeX === gate[0].x)!;
    one.mob.x += 12;
    run();
    expect(spawned).toEqual([]);
  });
});

describe('a crossbowman on his post', () => {
  it('shoots the player within range over the parapet, stands still on his post when he is out of range or sight, and falls with his wall', () => {
    useGameStore.setState({ destination: G });
    grow(4);
    const [post] = crossbowmenPosts(fort(), 4);
    useEnemyStore.getState().spawn('bandit', post.x, post.z, false); // on his post, as the director spawns him
    const man = useEnemyStore.getState().enemies[0];
    man.ranged = true;
    Object.assign(man.mob, { elevated: true, postY: post.y, postSite: WOLVES.id, postSocket: post.socket, attackCd: 0 });
    const f = frame(man);
    const frames = (n: number) => { for (let i = 0; i < n; i++) stepEnemy(f as never, 0.05); };
    // out on the ground 9 m from the wall: shot at, from where he stands
    const far = siteSocketOutside(fort(), post.socket, 9)!;
    Object.assign(playerState, { x: far.x, z: far.z, y: Y });
    frames(80);
    expect(H.hits.length).toBeGreaterThan(0);
    expect([man.mob.x, man.mob.z, man.mob.state, f.clip]).toEqual([post.x, post.z, 'attack', 'anim_g_crossbowshot']);
    // out of range: he holds his post
    H.hits = [];
    const away = siteSocketOutside(fort(), post.socket, 30)!;
    Object.assign(playerState, { x: away.x, z: away.z });
    frames(80);
    expect([H.hits.length, man.mob.x, man.mob.z, man.mob.state, f.clip]).toEqual([0, post.x, post.z, 'wander', 'anim_r_restpose']);
    // within range, but round the corner past the turret beside him (11 m off, along his wall): out of his sight, none
    const s = fort(), c = Math.cos(s.rot!), sn = Math.sin(s.rot!), [lx, lz] = [-19, 13.5];
    Object.assign(playerState, { x: s.x + lx * c + lz * sn, z: s.z - lx * sn + lz * c });
    expect(Math.hypot(playerState.x - post.x, playerState.z - post.z)).toBeLessThan(12);
    frames(80);
    expect([H.hits.length, man.mob.x, man.mob.z, f.clip]).toEqual([0, post.x, post.z, 'anim_r_restpose']);
    // his wall battered down: he falls with it
    expect(walkwayStands(game(), post.socket, WOLVES.id)).toBe(true);
    game().damageSitePart(WOLVES.id, post.socket, 999);
    expect(walkwayStands(game(), post.socket, WOLVES.id)).toBe(false);
    frames(1);
    expect(man.mob.state).toBe('dying');
  });

  /** the Reed Wolves at 4 and their men out (the director, with the store's own spawn): s1's crossbowman */
  const posted = () => {
    useGameStore.setState({ destination: G });
    grow(4);
    hideoutGuardDirector(game(), [], realSpawn, { current: 0 }, { current: null });
    return useEnemyStore.getState().enemies.find((e) => e.mob.postSocket === 's1')!;
  };

  it('is not reached by a blade from the foot of his wall, 3.84 m under him — from the walk beside him he is', () => {
    const man = posted();
    useEnemyStore.setState({ enemies: [man] });
    const swing = (at: { x: number; z: number }, y: number) => {
      Object.assign(playerState, { x: at.x, z: at.z, y, yaw: Math.atan2(-(man.mob.x - at.x), -(man.mob.z - at.z)) });
      Object.assign(combatState, { comboCount: 0, comboWindowUntil: 0, weapon: 'melee', meleeWeapon: 'sword', iframeUntil: 0, stamina: 100 });
      playerAttack();
    };
    const hp0 = man.hp, at0 = [man.mob.x, man.mob.z];
    // stopped at the foot of his wall from outside (collide holds him his radius off its face): within a sword's reach
    // of him across the ground, the stone between
    const foot = spotAt('s1', 0, FACE + frameOf(false).r);
    expect(Math.hypot(man.mob.x - foot.x, man.mob.z - foot.z)).toBeLessThan(2);
    swing(foot, Y);
    expect([man.hp, man.mob.x, man.mob.z]).toEqual([hp0, ...at0]);
    // up on the walk, 1.2 m along it from him: struck
    const w = siteSocketWorld(fort(), 's1')!;
    swing({ x: w.x + Math.cos(w.yaw) * 1.2, z: w.z - Math.sin(w.yaw) * 1.2 }, man.mob.postY!);
    expect(man.hp).toBeLessThan(hp0);
  });

  it('is not reached by lightning either that leaps on from whoever is struck under his wall, nor is anybody behind stone', () => {
    const man = posted(), foot = spotAt('s1', 0, FACE + 0.6), inside = spotAt('s1', BARE, -FACE - 0.6), before = spotAt('s1', BARE, FACE + 0.6);
    const leapsTo = (from: { x: number; z: number }, others: EnemyData[]) => {
      const struck = { ...man, id: 'struck', mob: { ...from, standY: Y } } as unknown as EnemyData;
      useEnemyStore.setState({ enemies: [struck, ...others] });
      leapOn({ struck, from: feetOf(struck.mob), harm: 0.01, cause: { by: 'melee' } });
      return others.filter((e) => e.leapt).length;
    };
    const stands = (at: { x: number; z: number }) => ({ ...man, id: 'other', mob: { ...at, standY: Y } }) as unknown as EnemyData;
    expect(Math.hypot(man.mob.x - foot.x, man.mob.z - foot.z)).toBeLessThan(LEAPS);
    expect(leapsTo(foot, [man])).toBe(0);
    expect(Math.hypot(inside.x - before.x, inside.z - before.z)).toBeLessThan(LEAPS);
    expect(leapsTo(before, [stands(inside)])).toBe(0);
    // (and to somebody on the same side of it)
    expect(leapsTo(before, [stands(foot)])).toBe(1);
  });

  it('is held to his post: knocked off it by a blow, or knocked flat and off it, the next frame has him back on it', () => {
    const man = posted();
    const post = crossbowmenPosts(fort(), 4).find((p) => p.socket === 's1')!;
    const f = frame(man);
    man.mob.x += 1.8; // a finisher's knock (melee.ts): off the walk, over the ground or the bailey
    stepEnemy(f as never, 0.05);
    expect([man.mob.x, man.mob.z, man.mob.elevated]).toEqual([post.x, post.z, true]);
    expect(knockDown(man, post.x + 1, post.z)).toBe(true);
    man.mob.z -= 1.8;
    stepEnemy(f as never, 0.05);
    expect([man.mob.x, man.mob.z, !!man.mob.knock]).toEqual([post.x, post.z, true]); // down, on his post
  });
});

describe("a band's man where his figure stands", () => {
  it('stood on his hideout\'s ground, 13-16 m up the bake: a bolt at his drawn torso lands, the aim readout names him, his bar is over his head', () => {
    // the bake's ground there, which his frame stands him on: a plane at the band's height
    const at = hideoutSpot(WOLVES);
    mountGround(G, plate(at.x, Y, at.z, 200));
    useGameStore.setState({ destination: G, hideouts: bands(2) });
    hideoutGuardDirector(game(), [], realSpawn, { current: 0 }, { current: null });
    const man = useEnemyStore.getState().enemies[0];
    try {
      expect([man.mob.standY, standingY(man.mob)]).toEqual([undefined, 0]); // before his first frame, as ever
      const f = frame(man);
      stepEnemy(f as never, 0.05);
      const drawn = f.group.current.position;
      expect(drawn.y).toBeCloseTo(Y, 6);
      // what his health bar is lifted from (HealthBillboard.tsx), and the hit test's and the readout's ground
      expect(standingY(man.mob)).toBe(drawn.y);
      standFoe(man); // (his torso 0.55-1.45 m up from his feet)
      // the player on the same ground 8 m from him: the crosshair on his torso from his eye — the readout names him, its
      // plate over his head
      const px = drawn.x, pz = drawn.z + 8;
      const eye = { x: px, y: Y + EYE_HEIGHT, z: pz };
      const to = { x: drawn.x - eye.x, y: drawn.y + 1.0 - eye.y, z: drawn.z - eye.z }, n = Math.hypot(to.x, to.y, to.z);
      const aim = aimAt(eye, { x: to.x / n, y: to.y / n, z: to.z / n }, peopleHere(game()));
      expect([aim?.key, aim?.height]).toEqual([`enemy:${man.id}`, drawn.y + 1.8]);
      // and a bolt loosed at his drawn torso lands in it
      Object.assign(playerState, { x: px, z: pz, y: Y, yaw: 0, pitch: Math.atan2(drawn.y + 1.0 - (Y + 1.45), 8) });
      useGameStore.setState({ inventory: { ...game().inventory, crossbow: 1, bolt: 1 } });
      useBoltStore.setState({ bolts: [] });
      const hp0 = man.hp;
      expect(fireBolt()).toBe(true);
      const bolt = useBoltStore.getState().bolts[0];
      for (let i = 0; i < 60 && !bolt.stuck; i++) if (stepBolt(bolt, 1 / 60)) break;
      expect([bolt.stuck?.mobId, man.hp < hp0]).toEqual([man.id, true]);
    } finally {
      unregisterHitbox(String(man.id));
    }
  });

  it('a ranged one sees and shoots from his eye there: not through a wall the player has built 1 m before him', () => {
    const at = hideoutSpot(WOLVES);
    const X = at.x + 60, Z = at.z;
    mountGround(G, plate(X, Y, Z, 200));
    /** a crossbow bandit on the ground there, the player 10 m off (in his 14 m range), 8 s of his frames: the blows, and
     *  how far he went */
    const shots = (walls: PlacedBuilding[]) => {
      useEnemyStore.setState({ enemies: [] });
      H.hits = [];
      useGameStore.setState({ destination: G, buildings: walls });
      const grid = getNavGrid(G);
      grid.recentre(X, Z);
      grid.rebuild();
      useEnemyStore.getState().spawn('bandit', X, Z, false, undefined, false, false, 1, false, G);
      const man = useEnemyStore.getState().enemies[0];
      man.ranged = true;
      Object.assign(man.mob, { attackCd: 0, yaw: Math.PI });
      Object.assign(playerState, { x: X, z: Z + 10, y: Y });
      const f = frame(man);
      for (let i = 0; i < 160; i++) stepEnemy(f as never, 0.05);
      return { blows: H.hits.length, went: Math.hypot(man.mob.x - X, man.mob.z - Z) };
    };
    const open = shots([]);
    expect(open.blows).toBeGreaterThan(0); // nothing between them: he stands and shoots
    expect(open.went).toBeLessThan(0.5);
    // a long wall (seven Castle Walls side by side) 1 m before the player, too long for him to come round its end within 8 s
    const wall = [-24, -16, -8, 0, 8, 16, 24].map((dx, i): PlacedBuilding => ({ id: `w${i}`, type: 'stonewall', x: X + dx, z: Z + 7.6, y: Y, rot: 0, built: 1, world: G }));
    // he does not shoot through it, nor stand aiming at it: he goes to find a way round to him
    const walled = shots(wall);
    expect(walled.blows).toBe(0);
    expect(walled.went).toBeGreaterThan(3);
  });
});

describe('a placed piece at a destination', () => {
  const piece = (id: string, type: string, x: number, z: number, o: Partial<PlacedBuilding> = {}): PlacedBuilding =>
    ({ id, type, x, z, y: Y, rot: 0, built: 1, world: G, ...o });
  const X = 1560, Z = 950;
  const step = (x: number, z: number) => collide(game(), false, { x, y: Y, z }, x, z);
  const free = (x: number, z: number) => { const r = step(x, z); return r.nx === x && r.nz === z; };

  it('stops the player as it would at home, and a ghost, an open gate and the cart he drives let him by', () => {
    useGameStore.setState({
      destination: G,
      buildings: [
        piece('w1', 'stonewall', X, Z), piece('w2', 'stonewall', X, Z + 10, { built: 0.4 }),
        piece('g1', 'gate', X + 10, Z), piece('g2', 'gate', X + 10, Z + 10), piece('c1', 'warcart', X + 20, Z),
        // home's piece at the same place stops nobody here
        piece('h1', 'stonewall', X, Z + 20, { world: null }),
      ],
      gateOpen: { g2: false },
    });
    expect(free(X + 0.2, Z + 0.1)).toBe(false);
    expect(free(X + 0.2, Z + 10.1)).toBe(true);
    expect(free(X + 10.1, Z + 0.05)).toBe(true);
    expect(free(X + 10.1, Z + 10.05)).toBe(false);
    expect(free(X + 20.1, Z + 0.2)).toBe(false);
    cartState.pushingId = 'c1';
    expect(free(X + 20.1, Z + 0.2)).toBe(true);
    expect(free(X + 0.2, Z + 20.1)).toBe(true);
  });

  it('is on the walkers\' grid there, standing on that ground: a way round it, not through; a ghost is not', () => {
    const wall = piece('w1', 'stonewall', X, Z), ghost = piece('w2', 'stonewall', X, Z + 10, { built: 0.4 });
    useGameStore.setState({ destination: G, buildings: [wall, ghost] });
    const grid = getNavGrid(G);
    grid.recentre(X, Z);
    grid.rebuild();
    expect([grid.isWalkable(X + 0.5, Z), grid.isWalkable(X + 0.5, Z + 10)]).toEqual([false, true]);
    // from 5 m before its middle to 5 m behind it: round one of its ends, 4 m off its middle
    const way = findPathIn(G, X + 0.5, Z - 5, X + 0.5, Z + 5)!;
    expect(Math.max(...way.map((p) => Math.abs(p.x - X)))).toBeGreaterThan(4);
    // and an enemy there works his way on it (movement.ts's makePathStep): his first step is for an end, not the stone
    const mob = { x: X + 0.5, z: Z - 5 } as EnemyData['mob'];
    const first = makePathStep({ pts: [], i: 0, t: 0, tx: 0, tz: 0 }, mob, 1, false, G)(X + 0.5, Z + 5);
    expect(Math.abs(first.nx)).toBeGreaterThan(0.3);
  });

  it('puts a player found standing inside it out by its nearer side, free to walk on', () => {
    useGameStore.setState({ destination: G, buildings: [piece('w1', 'stonewall', X, Z)] });
    const out = step(X + 0.3, Z + 0.2);
    expect(out).not.toEqual({ nx: X + 0.3, nz: Z + 0.2 });
    expect(free(out.nx, out.nz)).toBe(true);
  });
});

describe("the castle's foundation", () => {
  beforeEach(() => {
    game().addItems({ stone: 100, plank: 50 });
    useGameStore.setState({ unlocks: [...game().unlocks, 'keep'] });
  });

  it('is offered at a destination locked, with the word why, and at home as ever', () => {
    const keep = BUILDABLE_BY_ID.keep;
    expect([pieceLock(keep, ['keep'], [], G), pieceLock(keep, ['keep'], []), pieceLock(BUILDABLE_BY_ID.stonewall, ['mining'], [], G)])
      .toEqual(['A castle foundation can only be laid at your homestead.', null, null]);
  });

  it('is laid at home, and refused at a destination with a word to the player', () => {
    useGameStore.setState({ destination: G, claimedWorlds: { [G]: { x: 1560, z: 950, groundY: Y } } });
    expect(game().evalPlacement('keep', 1560, 950, 0).valid).toBe(false);
    expect(game().placeBuilding('keep', 1560, 950, 0)).toBe(false);
    expect([game().keep, notes.at(-1)]).toEqual([null, 'A castle foundation can only be laid at your homestead.']);
    useGameStore.setState({ destination: null });
    expect(game().placeBuilding('keep', 0, 0, 0)).toBe(true);
  });

  it('carried to a destination, cannot be set down there; set down at home, it is', () => {
    game().placeBuilding('keep', 0, 0, 0);
    game().pickupKeep();
    useGameStore.setState({ destination: G, claimedWorlds: { [G]: { x: 1560, z: 950, groundY: Y } } });
    expect(game().finishMove(1560, 950, 0)).toBe(false);
    expect(notes.at(-1)).toBe('A castle foundation can only be laid at your homestead.');
    expect(game().movingBuilding?.type).toBe('keep');
    useGameStore.setState({ destination: null });
    expect(game().finishMove(4, 0, 0)).toBe(true);
    expect([game().keep?.x, game().buildings.find((b) => b.type === 'keep')?.world]).toEqual([4, null]);
  });
});
