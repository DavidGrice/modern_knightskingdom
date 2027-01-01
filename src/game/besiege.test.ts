import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { combatState, damagePlayer, useEnemyStore } from '@/game/combat';
import { worldEnv } from './env';
import { playerState } from './playerState';
import { useGameStore } from './store/gameStore';
import { useAppStore } from './store/appStore';
import { CAMP_FIRE, HIDEOUT_AT, type HideoutSite } from './data/hideouts';
import { STRONGHOLD_GATE, STRONGHOLD_HP_FACTOR } from './data/stronghold';
import { maxHpForPart, KEEP_PART_BY_ID } from './data/keep';
import { campPoint, strongholdSite } from './strongholds';
import { siteById, siteMaxHp, siteSocketWorld, type SocketSite } from './sites/sites';
import { getNavGrid } from './navgrid';
import { roomFor } from './solidGeometry';
import { siteSolids } from './solids';
import { hideoutGuardDirector } from './directors/campGuards';
import { hideoutGuardAt, raidActive, resetDirectors } from './directors/state';
import { majorEventOn } from './majorEvents';
import { assaultPhase, assaultState } from './assault';
import {
  STORM_RADIUS, assaultWords, campGround, setAlight, stormHideout, stormable, tickHideoutAssault, torchParts, waveSpot, wavesFor,
} from './hideoutAssault';
import { fireEngine, ramCheck, stepShots, useSiegeStore, type EngineShot } from './siege';
import { RELOAD_CREW, RELOAD_PLAYER, nextInTrain, siegeState, siegeTrain, strongholdWayIn, trainEngine } from './siegeCamp';
import {
  CAMP_OUT, RAM_OUT, SALLY_EVERY, SIEGE_HOLD, STORM_HANDOFF, endSiege, footprintOf, gateLine, landing, mannedCopies, manAt, sallySize, sallySpot,
  siegeAct, siegeCopies, siegeSpot, siegeTargets, siegeWords, tickSiege, type FloorAt,
} from './strongholdSiege';
import { leaveEngine, manEngine } from './crew';
import { BUILDABLES, standsAt } from './data/buildables';
import { engineOf } from './data/engines';
import { halvesOf, lookOf } from './data/fronts';
import { engineAt, newEngine } from './engines';
import { NORTH, SOUTH, yawTo } from './facing';
import { cartState } from './carts';
import { findTarget } from './interaction/findTarget';
import { holdToAct, type HoldCtx } from './interaction/holdToAct';
import { crewEngine } from './playerPhysics/locomotion';
import type { CharacterConfig, PlacedBuilding, SaveGame } from './types';
import { gameClock } from './clock';
import { comeDown } from '@/testing/siege';

// G-16b · besieging an outlaw band's stronghold: who is besieged and who stormed, the siege train, where its copies are
// laid (its shot flown to the gate), their aim and reload, the crews hired and their fire, a band's fortress taking a
// siege (and a ram at its gate), the breach and the storm it hands on to, the holds on the band's growth and its dawn
// mend, the sallies, how a siege ends, the arbiter, and the banner.

// The bakes come from public/assets at run time, which CI has not got: one mounted at will, its ground as each test lays
// it, and all of it walkable
const bake = vi.hoisted(() => ({ region: null as string | null, floor: ((): number => 0) as (x: number, z: number) => number }));
vi.mock('./ground', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ground')>()),
  getMountedRegion: () => bake.region,
  visitedGroundAt: (x: number, z: number) => bake.floor(x, z),
  sampleTemplateGroundY: (x: number, z: number) => bake.floor(x, z),
  destinationGroundY: (x: number, z: number) => bake.floor(x, z),
  visitedValley: (destination: string) => (destination === bake.region ? { holds: () => true } : null),
}));

const HERO: CharacterConfig = { name: 'Besieger', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const LANCES = HIDEOUT_AT['template-06'];
const WOLVES = HIDEOUT_AT['template-03'];
let notes: string[] = [];
let now = 2_000_000;

beforeEach(() => {
  vi.spyOn(gameClock, 'now').mockImplementation(() => now);
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  game().newGame(HERO);
  notes = [];
  useGameStore.setState({ notify: (m: string) => { notes.push(m); }, nodes: [] } as never);
  useEnemyStore.setState({ enemies: [] });
  useSiegeStore.setState({ shots: [] });
  resetDirectors();
  leaveEngine();
  combatState.lmbDown = false;
  combatState.iframeUntil = 0;
  worldEnv.dayCount = 10;
  worldEnv.time = 0.5;
  bake.region = null;
  now += 100_000;
});
const wasPlayer = { ...playerState };
afterEach(() => {
  vi.restoreAllMocks();
  Object.assign(playerState, wasPlayer);
  assaultState.on = null;
  siegeState.on = null;
  leaveEngine();
  cartState.pushingId = null;
  combatState.lmbDown = false;
  raidActive.current = false;
  resetDirectors();
});

/** a finished piece written straight into the store */
const put = (id: string, type: string, x = 0, z = 0, world: string | null = null): PlacedBuilding => ({ id, type, x, z, y: 0, rot: 0, built: 1, world });
const home = (...types: string[]) => useGameStore.setState({ buildings: [...game().buildings, ...types.map((t, i) => put(`h${game().buildings.length + i}`, t, i * 5, -20))] });
/** the band at `site` at `n`, found, its growth just counted, its stronghold standing as `n` raises it — the player there
 *  with its bake mounted, level at its measured ground */
function at(site: HideoutSite, n = 4) {
  useGameStore.setState({
    destination: site.destination,
    hideouts: game().hideouts.map((h) => ({ ...h, strength: h.destination === site.destination ? n : 0, scouted: true, lastGrowthDay: worldEnv.dayCount })),
    sites: [strongholdSite(site, n)],
    inventory: { ...game().inventory, stone: 50, gold: 200 },
  });
  bake.region = site.destination;
  bake.floor = () => site.groundY;
}
const walls = (site = LANCES) => siteById(game(), site.id)!;
const gate = (site = LANCES) => gateLine(walls(site)).gate;
const fire = (site = LANCES) => campPoint(site, CAMP_FIRE);
/** the player stood at the camp's marker */
const atCamp = (site = LANCES) => {
  const { gate: g, out } = gateLine(walls(site));
  Object.assign(playerState, { x: g.x + out.x * (CAMP_OUT + 2), z: g.z + out.z * (CAMP_OUT + 2) });
};
const copies = (site = LANCES) => siegeCopies(game(), site.destination);
const bandMen = (site = LANCES) => useEnemyStore.getState().enemies.filter((e) => e.world === site.destination && e.mob.state !== 'dying');
const shots = () => useSiegeStore.getState().shots;
/** how far from the gate's centre the last shot in the air comes down */
const missOf = (site = LANCES) => {
  const { pos } = shots().at(-1)!;
  comeDown(() => { now += 1000 / 60; });
  return Math.hypot(pos.x - gate(site).x, pos.z - gate(site).z);
};
const level = (y: number): FloorAt => () => y;

describe('who is besieged, and the way in', () => {
  it('strongholdWayIn: none behind a shut gatehouse and whole walls; a way in through a burst, ruined or missing gate, or any ruin', () => {
    const fort = strongholdSite(LANCES, 4);
    expect(strongholdWayIn(fort)).toBe(false);
    expect(strongholdWayIn({ ...fort, gateOpen: { gate: true } })).toBe(true); // burst open
    expect(strongholdWayIn({ ...fort, built: { ...fort.built, gate: 0 }, ruined: { gate: true } })).toBe(true); // in ruins
    expect(strongholdWayIn(strongholdSite(LANCES, 3))).toBe(true); // strength 3's gap
    // beaten back from 4 to 3, the band kept its gatehouse: besieged
    useGameStore.setState({ sites: [fort], hideouts: game().hideouts.map((h) => ({ ...h, strength: h.destination === LANCES.destination ? 3 : 0 })) });
    game().turnHideouts(11);
    expect(strongholdWayIn(walls())).toBe(false);
    expect(strongholdWayIn({ ...fort, built: { ...fort.built, s1: 0 }, ruined: { s1: true } })).toBe(true); // a ruined s1, the gate shut
  });

  it('a stronghold with a way in is stormed as a camp is, whatever its strength; one with none is not', () => {
    at(LANCES, 4);
    expect(stormable(game())).toBeNull();
    useGameStore.setState({ sites: [{ ...walls(), built: { ...walls().built, e2: 0 }, ruined: { e2: true } }] });
    expect(stormable(game())).toBe(LANCES);
    at(LANCES, 3);
    expect(stormable(game())).toBe(LANCES);
  });

  it('stormed at a stronghold: its sentries are its men on the ground, its waves come up in the bailey, never in a wall', () => {
    at(LANCES, 4);
    Object.assign(playerState, { x: fire().x + 5, z: fire().z });
    hideoutGuardDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, { current: 0 }, hideoutGuardAt);
    expect(bandMen().map((e) => !!e.mob.elevated).sort()).toEqual([false, false, true, true]);
    useGameStore.setState({ sites: [{ ...walls(), gateOpen: { gate: true } }] });
    expect(stormHideout(LANCES.destination)).toBe(true);
    expect(assaultPhase()).toBe('sentries');
    expect(assaultWords(LANCES.destination)?.words).toBe("The Broken Lances' stronghold: 2 guards left"); // the two at the gate: the walls' two are not his
    for (const e of bandMen()) if (!e.mob.elevated) e.mob.state = 'dying';
    tickHideoutAssault(0.1);
    expect(assaultPhase()).toBe('waves'); // the crossbowmen up on the walk were never his to cut down
    expect(notes.at(-1)).toBe("Attack the Broken Lances' stronghold!");
    // the grid round a player 55 m out from the fire: much of the bailey past its window
    const grid = getNavGrid(LANCES.destination);
    const { out } = gateLine(walls());
    grid.recentre(fire().x + out.x * 55, fire().z + out.z * 55);
    grid.rebuild();
    const stones = siteSolids(LANCES.destination), man = { r: 0.5, low: LANCES.groundY + 0.5, high: LANCES.groundY + 2 };
    let found = 0;
    for (let i = 0; i < 360; i++) {
      for (const r of [0, 0.5, 1]) {
        const p = waveSpot(LANCES, i / 360, r);
        if (!p) continue;
        found++;
        const d = Math.hypot(p.x - fire().x, p.z - fire().z);
        expect(d).toBeGreaterThanOrEqual(6 - 1e-9);
        expect(d).toBeLessThanOrEqual(11 + 1e-9);
        expect(roomFor(stones, [], p.x, p.z, man)).toBe(true);
      }
    }
    expect(found).toBeGreaterThan(360);
    // the band's ground is never in a wall, nor within half a metre of one, though the grid, its window 55 m off, says
    // nothing of most of them
    let asked = 0;
    for (const { x, z, cos, sin, shape } of stones) {
      for (const [x0, y0, z0, x1, y1, z1] of shape.blocks) {
        if (y0 > 1 || y1 < 1) continue; // (what he passes beneath, or steps over)
        const u = (x0 + x1) / 2;
        for (const v of [(z0 + z1) / 2, z1 + 0.45, z0 - 0.45]) expect(campGround(LANCES, x + u * cos + v * sin, z - u * sin + v * cos)).toBe(false);
        asked++;
      }
    }
    expect(asked).toBeGreaterThan(50);
    expect(stones.some((stone) => !grid.inBounds(stone.x, stone.z))).toBe(true);
    expect([3, 4, 5].map(wavesFor)).toEqual([[3, 3, 3], [3, 4, 4], [4, 4, 5]]);
  });
});

describe('the siege train', () => {
  it('goes out in the order of what each throws: powder, then stones, then bolts; and a ram last', () => {
    home('oc6096-1', 'oc4801', 'oc6096-4', 'signal_cannon', 'cannon');
    expect(siegeTrain(game().buildings, LANCES.destination).map((r) => r.type)).toEqual(['cannon', 'signal_cannon', 'oc6096-4', 'oc4801', 'oc6096-1']);
  });

  it('a copy for each engine finished at home, by type — cannons first, a ram last; the walls\' corners, a fixture and an unfinished one none', () => {
    home('oc6096-4', 'cannon', 'warcart', 'cannon', 'oc6098-3', 'c4_cannon');
    // …nor one unfinished, nor one finished away from home (Challenge IV's)
    useGameStore.setState({ buildings: [...game().buildings, { ...put('h9', 'cannon'), built: 0.5 }, put('a1', 'cannon', 0, 0, LANCES.destination)] });
    const train = siegeTrain(game().buildings, LANCES.destination);
    expect(train.map((r) => [r.type, r.home, r.out])).toEqual([['cannon', 2, 0], ['oc6096-4', 1, 0], ['warcart', 1, 0]]);
    expect(nextInTrain(train)).toEqual({ row: train[0], more: 3 });
    // two deployed: the next is the catapult; a cannon at home falls after, and its copy stands — only new deploys count
    const out = (id: string, type: string) => ({ ...put(id, type, 0, 0, LANCES.destination), siegeOf: LANCES.destination });
    useGameStore.setState({ buildings: [...game().buildings, out('c1', 'cannon'), out('c2', 'cannon')] });
    expect(nextInTrain(siegeTrain(game().buildings, LANCES.destination))!.row.type).toBe('oc6096-4');
    useGameStore.setState({ buildings: game().buildings.filter((b) => b.id !== 'h1') });
    expect(siegeTrain(game().buildings, LANCES.destination)[0]).toMatchObject({ type: 'cannon', home: 1, out: 2 });
    expect(copies().length).toBe(2);
    expect(nextInTrain(siegeTrain(game().buildings, 'template-03'))!.row.type).toBe('cannon'); // another band's siege: whole
  });
});

describe('where a copy is laid: its own shot flown to the gate', () => {
  it('a shot falls short on ground that rises, goes on over ground that falls, and is lost over none', () => {
    const lands = (floorAt: FloorAt) => landing('oc6096-4', { x: 0, y: 5, z: 0 }, SOUTH, floorAt)?.z;
    expect(lands(level(5))).toBeCloseTo(16.8, 0);
    expect(lands((_x, z) => (z > 4 ? 6 : 5))).toBeLessThan(16);
    expect(lands((_x, z) => (z > 4 ? 4 : 5))).toBeGreaterThan(17.5);
    const wall = lands((_x, z) => (z > 6 && z < 7 ? 12 : 5))!; // something 7 m high in its way
    expect(wall).toBeGreaterThan(6);
    expect(wall).toBeLessThan(7);
    expect(lands((_x, z) => (z > 10 ? undefined : 5))).toBeUndefined();
  });

  it('is laid by its front, whichever way what throws on it looks at rest', () => {
    for (const { id } of BUILDABLES) {
      if (!engineOf(id) || !trainEngine(id)) continue;
      const { x, z } = landing(id, { x: 0, y: 5, z: 0 }, SOUTH, level(5))!;
      expect([x, z], id).toEqual([expect.closeTo(0, 0), expect.closeTo(16.8, -0.5)]);
    }
  });

  it('takes the ground for the man at it too, on whichever side of it he is', () => {
    for (const { id } of BUILDABLES) {
      if (!engineOf(id)) continue;
      const { along, across } = halvesOf(id), { ahead, behind, left, right } = footprintOf(id, 0, 0, NORTH);
      const man = manAt(newEngine(id, { x: 0, y: 0, z: 0 }, NORTH)); // (north is -z, and left of that -x)
      expect(Math.min(ahead - along, behind - along, left - across, right - across), id).toBeGreaterThanOrEqual(0);
      expect(Math.min(ahead + man.z, behind - man.z, left + man.x, right - man.x), id).toBeGreaterThanOrEqual(0.4 - 1e-9);
    }
  });

  it('lays each copy on the next bearing, alternating sides, at its reach of the gate, outside the walls, clear of the rest', () => {
    at(LANCES, 4);
    const w = walls();
    const { gate: g, out } = gateLine(w);
    const camp = { x: g.x + out.x * CAMP_OUT, z: g.z + out.z * CAMP_OUT };
    const standing: ReturnType<typeof footprintOf>[] = [];
    const laid: number[] = [];
    for (const type of ['cannon', 'cannon', 'oc6096-3', 'oc6096-3']) {
      const s = siegeSpot({ walls: w, type, standing, camp, floorAt: level(LANCES.groundY), walkable: () => true })!;
      expect(s, type).not.toBeNull();
      laid.push(s.bearing);
      expect(Math.hypot(s.x - g.x, s.z - g.z)).toBeGreaterThan(14);
      expect(Math.hypot(s.x - g.x, s.z - g.z)).toBeLessThan(19);
      standing.push(footprintOf(type, s.x, s.z, s.look));
    }
    expect(laid).toEqual([17.5, -17.5, 32.5, -37.5]);
    // a fifth, a Stone Thrower, has no room left between them
    expect(siegeSpot({ walls: w, type: 'oc6096-3', standing, camp, floorAt: level(LANCES.groundY), walkable: () => true })).toBeNull();
    // a 1 m step up between the engines' ground and the gate's: the reach falls short, and a throwing arm is laid nearer;
    // a cannon shoots too flat to get over it
    const step: FloorAt = (x, z) => (Math.hypot(x - g.x, z - g.z) < 12 ? LANCES.groundY + 1 : LANCES.groundY);
    const overIt = (type: string) => siegeSpot({ walls: w, type, standing: [], camp, floorAt: step, walkable: () => true });
    const near = overIt('oc6096-4')!;
    expect(Math.hypot(near.x - g.x, near.z - g.z)).toBeLessThan(16);
    expect(overIt('cannon')).toBeNull();
    // ground walkable nowhere but on the axis: none stands
    expect(siegeSpot({ walls: w, type: 'cannon', standing: [], camp, floorAt: level(LANCES.groundY), walkable: () => false })).toBeNull();
  });

  it('leaves room between any two that stand, whichever way the front of each is on its model', () => {
    at(LANCES, 4);
    home('oc6096-3', 'oc6096-3', 'oc4801', 'oc4801');
    atCamp();
    siegeAct('raise');
    for (let i = 0; i < 4; i++) siegeAct('deploy');
    const grounds = copies().map((b) => { const { x, z, turn } = standsAt(b); return footprintOf(b.type, x, z, lookOf(b.type, turn)); });
    expect(grounds.length).toBe(4);
    for (const f of grounds) {
      const s = Math.sin(f.look), c = Math.cos(f.look);
      for (const g of grounds) {
        if (f === g) continue;
        // no spot of the one's ground is within a metre of the other's
        const t = Math.sin(g.look), k = Math.cos(g.look);
        for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
          const ahead = f.ahead - ((f.ahead + f.behind) * i) / 20, left = f.left - ((f.left + f.right) * j) / 20;
          const dx = f.x - s * ahead - c * left - g.x, dz = f.z - c * ahead + s * left - g.z, a = -dx * t - dz * k, l = -dx * k + dz * t;
          expect(Math.max(a - g.ahead, -g.behind - a, l - g.left, -g.right - l)).toBeGreaterThan(1);
        }
      }
    }
  });

  it('an unaimed shot from every spot laid at both bands bursts within 1.5 m of the gate\'s centre, whichever way it is turned', () => {
    // the Lances' as it is raised now, the Wolves' turned half round, as a save has it from before travellers arrived where they do
    for (const [site, rot] of [[LANCES, strongholdSite(LANCES, 4).rot], [WOLVES, Math.PI]] as const) {
      at(site, 4);
      useGameStore.setState({ sites: [{ ...strongholdSite(site, 4), rot }] });
      home('cannon', 'cannon', 'oc6096-4', 'oc6096-3', 'oc6096-3', 'oc6096-3');
      atCamp(site);
      siegeAct('raise');
      for (let i = 0; i < 6; i++) siegeAct('deploy');
      const laid = copies(site);
      // on level ground four of the six stand: the two cannons by the way up and two Stone Throwers outside them — no room
      // is left for the third, nor for the Catapult (its crew stands 5.2 m behind it)
      expect(laid.map((b) => b.type), site.id).toEqual(['cannon', 'cannon', 'oc6096-3', 'oc6096-3']);
      expect(notes.at(-1)).toBe('There is no place left from which the Stone Thrower could reach the gate.');
      for (const b of laid) {
        expect([b.gift, b.siegeOf, b.built, b.world], site.id).toEqual([true, site.destination, 1, site.destination]);
        expect(Math.max(Math.abs(b.x - walls(site).x), Math.abs(b.z - walls(site).z))).toBeGreaterThan(16);
        now += 10_000;
        expect(fireEngine(b, false)).toBe(true);
        expect(missOf(site), `${site.id} ${b.type}`).toBeLessThanOrEqual(1.5);
      }
      endSiege('abandoned');
      useGameStore.setState({ buildings: [] });
    }
  });
});

describe('what is asked at the marker', () => {
  /** what the camp's marker says once it has been worked out where the engines can go (some bearings at every frame) */
  const asked = (id: string) => {
    for (let i = 0; i < 200; i++) siegeTargets(game());
    const t = siegeTargets(game()).find((s) => s.t.id === id);
    return t && [t.t.label, t.t.actionable];
  };

  it('is what will be set up, and how many more there is a place for: not those that do not fit', () => {
    at(LANCES, 4);
    home('cannon', 'cannon', 'oc6096-4', 'oc6096-3', 'oc6096-3', 'oc6096-3', 'warcart');
    atCamp();
    siegeAct('raise');
    // (the Catapult finds no room beside two cannons: another engine is offered then, and that is what goes up)
    const all: [string, string][] = [];
    for (let label = asked('deploy')!; label[1] && all.length < 9; label = asked('deploy')!) {
      siegeAct('deploy');
      all.push([label[0] as string, BUILDABLES.find(({ id }) => id === copies().at(-1)!.type)!.name]);
    }
    expect(all).toEqual([
      ['Set up the Cannon (4 more after it)', 'Cannon'], ['Set up the Cannon (3 more after it)', 'Cannon'],
      ['Set up the Stone Thrower (2 more after it)', 'Stone Thrower'], ['Set up the Stone Thrower (1 more after it)', 'Stone Thrower'],
      ['Set up the Battering Cart (the last one there is room for)', 'Battering Cart'],
    ]);
    expect(asked('deploy')).toEqual(['There is no room left for another of your engines', false]);
    useGameStore.setState({ buildings: game().buildings.filter((b) => b.siegeOf || !['oc6096-4', 'oc6096-3'].includes(b.type)) });
    expect(asked('deploy')).toEqual(['All your engines are set up', false]);
  });

  it('is asked somewhere else once the player has built where the camp would stand, and says so where there is no room for one', () => {
    at(LANCES, 4);
    home('cannon');
    atCamp();
    const { gate: g, out } = gateLine(walls()), marker = () => { now += 1100; const { x, z } = siegeTargets(game()).find((s) => s.t.id === 'raise')!; return Math.round(Math.hypot(x - g.x, z - g.z)); };
    const inTheWay = (r: number) => put(`b${r}`, 'campfire', g.x + out.x * r, g.z + out.z * r, LANCES.destination);
    expect(marker()).toBe(CAMP_OUT);
    useGameStore.setState({ buildings: [...game().buildings, inTheWay(CAMP_OUT)] });
    expect(marker()).toBeGreaterThan(CAMP_OUT + 2);
    siegeAct('raise');
    expect(Math.hypot(siegeState.on!.camp.x - g.x, siegeState.on!.camp.z - g.z)).toBeGreaterThan(CAMP_OUT + 2);
    endSiege('abandoned');
    useGameStore.setState({ buildings: [...game().buildings, inTheWay(30), inTheWay(34)] });
    now += 1100;
    expect(asked('raise')).toEqual(["There is no room for a siege camp in front of the Broken Lances' gate", false]);
    expect(marker()).toBe(CAMP_OUT);
    notes = [];
    siegeAct('raise');
    expect(siegeState.on).toBeNull();
    // ...and nothing is said of it before there is any ground
    bake.region = null;
    now += 1100;
    expect(siegeTargets(game())).toEqual([]);
  });
});

describe('a deployed copy', () => {
  it('is free, finished, a gift and the siege\'s, aimed at the gate — and never saved, not even mid-move; it cannot be carried off', () => {
    at(LANCES, 4);
    home('cannon', 'warcart');
    const inv = { ...game().inventory };
    atCamp();
    siegeAct('raise');
    siegeAct('deploy');
    siegeAct('deploy');
    expect(game().inventory).toEqual(inv);
    const [cannon, ram] = copies();
    const laid = standsAt(cannon);
    expect(Math.cos(lookOf(cannon.type, laid.turn) - yawTo(laid, gate()))).toBeCloseTo(1, 9);
    const { gate: g, out } = gateLine(walls());
    expect([ram.type, ram.x, ram.z]).toEqual(['warcart', g.x + out.x * RAM_OUT, g.z + out.z * RAM_OUT]);
    expect(notes.at(-1)).toMatch(/Push it to the gatehouse/);
    // a blow it took (the player's own ball bursts within 3.2 m of a ram let go at the gate)
    useGameStore.setState({ buildingHp: { ...game().buildingHp, [ram.id]: 9 } });
    const saved = game().toSave() as SaveGame;
    expect(saved.buildings.some((b) => b.siegeOf)).toBe(false);
    expect(saved.buildings.length).toBe(2); // the two at home
    // nor the record of that blow: a load hands its id out again (seq.build is worked out from the pieces saved)
    expect(saved.buildingHp?.[ram.id]).toBeUndefined();
    // a save taken mid-move, at the band's destination, claimed, one of his own pieces in his hands
    game().claimWorld(LANCES.destination, playerState.x, playerState.z, LANCES.groundY);
    useGameStore.setState({ buildings: [...game().buildings, put('mine', 'campfire', playerState.x, playerState.z, LANCES.destination)] });
    game().pickupBuilding('mine');
    expect(game().movingBuilding?.id).toBe('mine');
    const mid = game().toSave() as SaveGame;
    expect(mid.buildings.map((b) => b.id).sort()).toEqual(['h0', 'h1', 'mine']);
    game().cancelMove();
    // not picked up, nor caught in a blueprint
    game().pickupBuilding(cannon.id);
    expect(game().movingBuilding).toBeNull();
    expect(game().captureBlueprint('near', cannon.x, cannon.z)).toBe(false);
    // a load: no siege, and the train whole again
    game().loadFromSave(JSON.parse(JSON.stringify(saved)));
    expect([siegeState.on, copies().length, nextInTrain(siegeTrain(game().buildings, LANCES.destination))!.more]).toEqual([null, 0, 1]);
  });
});

describe('the reload, whoever looses it', () => {
  it('a held E at a copy fired where it stands looses again only once it has reloaded, and reads "is reloading" meanwhile', () => {
    at(LANCES, 4);
    home('cannon');
    atCamp();
    siegeAct('raise');
    siegeAct('deploy');
    const [cannon] = copies(), looks = lookOf(cannon.type, cannon.yaw!);
    const p = holder(looks);
    // stood behind it, looking at it
    p.pos.current.set(cannon.x + Math.sin(looks) * 2.2, LANCES.groundY + 1.6, cannon.z + Math.cos(looks) * 2.2);
    p.look(cannon.x, LANCES.groundY + 1, cannon.z);
    p.setE(true);
    for (let i = 0; i < 300; i++) p.frame(); // 5 s
    expect(shots().length).toBe(3); // at 0, 2.4 and 4.8 s
    p.setE(false);
    expect(offeredAt(p)).toEqual(['cannon', 'The Cannon is reloading']);
    expect(RELOAD_PLAYER).toBe(2.4);
  });

  it('crewing a copy, the attack button looses it as it reloads; a crew\'s copy reloads RELOAD_CREW', () => {
    at(LANCES, 4);
    home('oc6096-4');
    atCamp();
    siegeAct('raise');
    siegeAct('deploy');
    const [cat] = copies();
    manEngine(cat.id, { x: 0, y: 0, z: 0, grounded: true });
    combatState.lmbDown = true;
    const cd = { current: 0 }, looks = { current: lookOf(cat.type, cat.yaw!) };
    for (let i = 0; i < 300; i++) {
      crewEngine(game(), { current: new THREE.Vector3() }, looks, { current: false }, { current: new THREE.Vector3() }, cd, 1 / 60);
      now += 1000 / 60;
    }
    expect(shots().length).toBe(3);
    expect(game().inventory.stone).toBe(50 - 3); // his shots cost his stone
    leaveEngine();
    now += 10_000;
    expect(fireEngine(cat, false)).toBe(true);
    now += (RELOAD_CREW - 0.1) * 1000;
    expect(fireEngine(cat, false)).toBe(false);
    now += 200;
    expect(fireEngine(cat, false)).toBe(true);
    expect(game().inventory.stone).toBe(47); // a crew's shot is its own
  });
});

describe('the crews', () => {
  it('a crew is hired at the camp\'s tent for 15 gold a strength — the lifetime gold untouched — onto the next firing copy, never a ram', () => {
    at(LANCES, 4);
    home('warcart', 'cannon', 'oc6096-4');
    atCamp();
    siegeAct('raise');
    const hire = () => siegeTargets(game()).find((t) => t.t.id === 'hire')!.t;
    expect([hire().label, hire().actionable]).toEqual(['Set up an engine first, then hire a crew for it', false]);
    for (let i = 0; i < 3; i++) siegeAct('deploy');
    const lifetime = game().stats.goldEarnedLifetime;
    expect([hire().label, hire().actionable]).toEqual(['Hire a crew for 60 gold', true]);
    siegeAct('hire');
    siegeAct('hire');
    const [cannon, cat] = copies().filter((b) => b.type !== 'warcart');
    expect(siegeState.on!.crews).toEqual([cannon.id, cat.id]);
    expect([game().inventory.gold, game().stats.goldEarnedLifetime]).toEqual([200 - 120, lifetime]);
    expect([hire().label, hire().actionable]).toEqual(['No engine here needs a crew', false]); // the ram takes none
    // at 5, 75; short of it, it says what he has
    siegeState.on!.crews = [];
    useGameStore.setState({ hideouts: game().hideouts.map((h) => ({ ...h, strength: h.destination === LANCES.destination ? 5 : 0 })), inventory: { ...game().inventory, gold: 70 } });
    expect([hire().label, hire().actionable]).toEqual(['A crew costs 75 gold (you have 70)', false]);
    siegeAct('hire');
    expect([siegeState.on!.crews, game().inventory.gold]).toEqual([[], 70]);
  });

  it('the player\'s way: the camp raised by E held at its marker; a crew hired by E at the tent — one a press, however long held', () => {
    at(LANCES, 4);
    home('cannon', 'cannon');
    atCamp();
    const p = holder(0);
    const { out } = gateLine(walls());
    const raise = siegeTargets(game())[0];
    p.pos.current.set(playerState.x, LANCES.groundY + 1.6, playerState.z);
    p.look(raise.x, raise.y, raise.z);
    p.frame();
    expect(offeredAt(p)).toEqual(['siege', "Set up a siege camp in front of the Broken Lances' gate"]);
    p.setE(true);
    for (let i = 0; i < 100; i++) p.frame();
    p.setE(false);
    p.frame();
    expect(siegeState.on?.stage).toBe('camp');
    siegeAct('deploy');
    siegeAct('deploy');
    const tent = siegeTargets(game()).find((t) => t.t.id === 'hire')!;
    p.pos.current.set(tent.x + out.x * 1.5, LANCES.groundY + 1.6, tent.z + out.z * 1.5);
    p.look(tent.x, tent.y, tent.z);
    p.frame();
    expect(offeredAt(p)).toEqual(['siege', 'Hire a crew for 60 gold']);
    p.setE(true);
    for (let i = 0; i < 180; i++) p.frame(); // three seconds held: one crew
    expect([siegeState.on!.crews.length, game().inventory.gold]).toEqual([1, 140]);
    p.setE(false);
    p.frame();
    p.setE(true);
    p.frame(); // pressed again: the next
    expect([siegeState.on!.crews.length, game().inventory.gold]).toEqual([2, 80]);
  });

  it('their fire: at the gate, free, each as it reloads — not the copy he crews, and only while he is there with its bake up', () => {
    at(LANCES, 4);
    home('cannon', 'cannon');
    atCamp();
    siegeAct('raise');
    siegeAct('deploy');
    siegeAct('deploy');
    siegeAct('hire');
    siegeAct('hire');
    const [a, b] = copies();
    /** the siege for so many seconds: all that is loosed meanwhile */
    const run = (secs: number): EngineShot[] => {
      const seen = new Map<number, EngineShot>();
      for (let i = 0; i < secs * 60; i++) {
        tickSiege(1 / 60);
        for (const shot of shots()) seen.set(shot.id, shot);
        now += 1000 / 60;
        stepShots();
      }
      return [...seen.values()];
    };
    expect(mannedCopies(LANCES.destination)).toEqual([a, b]);
    manEngine(b.id, { x: 0, y: 0, z: 0, grounded: true });
    expect(mannedCopies(LANCES.destination)).toEqual([a]); // his crew stands aside
    const theirs = run(10); // 0, 4.2, 8.4: three from the one he does not crew
    expect(theirs.map((x) => [x.byPlayer, x.world])).toEqual(Array(3).fill([false, LANCES.destination]));
    for (const { pos } of theirs) expect(Math.hypot(pos.x - gate().x, pos.z - gate().z)).toBeLessThanOrEqual(1.5);
    expect([walls().hp?.gate, game().inventory.stone]).toEqual([432 - 3 * 18, 50]);
    leaveEngine();
    bake.region = null;
    expect(run(10)).toEqual([]);
  });

  it("spare the player's ram that stands at the gate, one set up and one of his own; his own shots do not, nor do theirs spare anything else", () => {
    at(LANCES, 4);
    home('cannon', 'warcart');
    atCamp();
    for (const act of ['raise', 'deploy', 'deploy', 'hire']) siegeAct(act);
    const [cannon, ram] = copies(), { x, z } = gate(), near = (id: string, type: string) => put(id, type, x + 1, z + 1, LANCES.destination);
    useGameStore.setState({ buildings: [...game().buildings.map((b) => (b.id === ram.id ? { ...b, x: x + 1, z } : b)), near('mine', 'warcart'), near('fire', 'campfire')] });
    const hp = () => [ram.id, 'mine', 'fire'].map((id) => game().buildingHp[id] ?? null), whole = hp();
    const fly = () => { while (shots().length) { now += 1000 / 60; stepShots(); } };
    tickSiege(1 / 60);
    expect(shots().map((shot) => [shot.byPlayer, shot.byHire])).toEqual([[false, true]]);
    fly();
    expect(hp().slice(0, 2)).toEqual(whole.slice(0, 2));
    expect([hp()[2] !== whole[2] || !game().buildings.some((b) => b.id === 'fire'), walls().hp?.gate]).toEqual([true, 432 - 18]);
    now += 60_000;
    expect(fireEngine(cannon, true, { ...gate(), y: LANCES.groundY } as never)).toBe(true);
    fly();
    for (const id of [ram.id, 'mine']) expect(game().buildingHp[id] !== undefined || !game().buildings.some((b) => b.id === id), id).toBe(true);
  });

  it('bring an engine that the player has left turned another way back round to the gate before they loose it', () => {
    at(LANCES, 4);
    home('oc6096-4');
    atCamp();
    for (const act of ['raise', 'deploy', 'hire']) siegeAct(act);
    const [cat] = copies(), engine = engineAt(cat);
    engine.yaw = engine.stands + 2; // (as he looked last)
    let seconds = 0;
    for (; !shots().length && seconds < 5; seconds += 1 / 60) { now += 1000 / 60; tickSiege(1 / 60); }
    expect(seconds).toBeGreaterThan(0.3);
    expect(missOf()).toBeLessThanOrEqual(1.5);
  });
});

describe('a band\'s fortress takes a siege', () => {
  it('siteMaxHp: x12 on a band\'s stronghold, the keep\'s and a grand keep\'s site anywhere as they were', () => {
    const fort = strongholdSite(LANCES, 4);
    expect([siteMaxHp(fort, 'gate'), siteMaxHp(fort, 's1'), siteMaxHp(fort, 'nw')]).toEqual([36 * 12, 42 * 12, 60 * 12]);
    expect(STRONGHOLD_HP_FACTOR).toBe(12);
    const grand: SocketSite = { id: 'camp', world: 'template-02', x: 0, z: 0, layout: 'grandKeep', parts: { n: 'wall_crenel' }, built: { n: 1 } };
    expect(siteMaxHp(grand, 'n')).toBe(maxHpForPart(KEEP_PART_BY_ID.wall_crenel));
    expect(siteMaxHp({ parts: { n: 'gatehouse' }, layout: 'grandKeep' }, 'n')).toBe(36);
  });

  it('a ram at its shut gate batters it, and bursts it open once at or below a quarter of itself; the keep\'s bursts at once', () => {
    at(LANCES, 4);
    const g = gate();
    useGameStore.setState({ buildings: [put('ram', 'warcart', g.x, g.z, LANCES.destination)] });
    ramCheck('ram', { x: g.x, y: walls().y, z: g.z, yaw: 0, long: 1.2 });
    expect([walls().hp?.gate, walls().gateOpen?.gate]).toEqual([420, false]);
    useGameStore.setState({ sites: [{ ...walls(), hp: { gate: 120 } }] });
    now += 1000;
    ramCheck('ram', { x: g.x, y: walls().y, z: g.z, yaw: 0, long: 1.2 });
    expect([walls().hp?.gate, walls().gateOpen?.gate]).toEqual([108, false]);
    now += 1000;
    ramCheck('ram', { x: g.x, y: walls().y, z: g.z, yaw: 0, long: 1.2 });
    expect([walls().hp?.gate, walls().gateOpen?.gate, walls().ruined]).toEqual([108, true, undefined]);
    expect(notes.at(-1)).toBe('The ram breaks the Gatehouse open!');
    // the home keep's gatehouse, whole: burst open at the first blow, as ever
    useGameStore.setState({ keep: { x: 50, z: 50, y: 0, parts: { s: 'gatehouse' }, built: { s: 1 }, gateOpen: { s: false } }, buildings: [put('r2', 'warcart', 50, 57)] });
    const s = siteSocketWorld({ x: 50, z: 50, layout: 'grandKeep' }, 's')!;
    now += 1000;
    ramCheck('r2', { x: s.x, z: s.z, yaw: 0, long: 1.2 });
    expect(game().keep!.gateOpen).toEqual({ s: true });
  });
});

describe('the siege\'s course', () => {
  it('raised at the marker by E held, the prompt saying what it waits on — no train, or another major event', () => {
    at(LANCES, 4);
    atCamp();
    const raise = () => siegeTargets(game())[0].t;
    expect([raise().label, raise().actionable]).toEqual(['To besiege the Broken Lances, build a cannon or a catapult at home', false]);
    home('cannon');
    raidActive.current = true;
    expect([raise().label, raise().actionable]).toEqual(['You cannot begin a siege while raiders are after your homestead', false]);
    siegeAct('raise');
    expect(siegeState.on).toBeNull();
    raidActive.current = false;
    expect([raise().label, raise().duration]).toEqual(["Set up a siege camp in front of the Broken Lances' gate", SIEGE_HOLD]);
    siegeAct('raise');
    expect(majorEventOn()).toBe('siege'); // and no home raid starts while it stands (the raid director asks)
    const { gate: g, out } = gateLine(walls());
    expect(Math.hypot(siegeState.on!.camp.x - g.x, siegeState.on!.camp.z - g.z)).toBeCloseTo(CAMP_OUT);
    expect((siegeState.on!.camp.x - g.x) * out.x + (siegeState.on!.camp.z - g.z) * out.z).toBeCloseTo(CAMP_OUT);
    // a stronghold with a way in is never besieged
    endSiege('abandoned');
    expect(notes.at(-1)).toBe('You take down your siege camp.'); // (nothing said of walls that nothing struck)
    useGameStore.setState({ sites: [{ ...walls(), gateOpen: { gate: true } }] });
    expect(siegeTargets(game())).toEqual([]);
    // a band beaten back below 3 (two settlement raids fought: 4 to 2) behind the walls it kept, whole and shut: it
    // cannot be stormed, so it is besieged — nothing else takes it
    useGameStore.setState({
      sites: [strongholdSite(LANCES, 4)],
      hideouts: game().hideouts.map((h) => (h.destination === LANCES.destination ? { ...h, strength: 2 } : h)),
    });
    expect(stormable(game())).toBeNull();
    expect([raise().label, raise().actionable]).toEqual(["Set up a siege camp in front of the Broken Lances' gate", true]);
    expect(sallySize(2)).toBe(1);
    // struck, it is not told the band will mend its walls: below 3 it mends none at a dawn (fortifiedSites)
    siegeAct('raise');
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 100);
    siegeAct('strike');
    expect(notes.at(-1)).toBe('You take down your siege camp. The Broken Lances are too few now to repair their walls.');
    game().turnHideouts(worldEnv.dayCount + 1);
    expect(walls().hp?.gate).toBe(432 - 100);
  });

  it('the breach: the crews stand down and the storm waits on him — begun at once within 50 m of the fire, or as he comes', () => {
    at(LANCES, 4);
    home('cannon');
    atCamp();
    siegeAct('raise');
    siegeAct('deploy');
    siegeAct('hire');
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 9999, 'was blasted');
    expect(notes.at(-1)).toBe('The Gatehouse was blasted and is a ruin now.');
    const { out } = gateLine(walls());
    expect(STORM_HANDOFF).toBe(STORM_RADIUS - 10);
    // at 55 m: inside the storm's 60, but a step from losing it — it waits
    Object.assign(playerState, { x: fire().x + out.x * (STORM_HANDOFF + 5), z: fire().z + out.z * (STORM_HANDOFF + 5) });
    tickSiege(0.1);
    expect([siegeState.on!.stage, siegeState.on!.crews, assaultPhase()]).toEqual(['breached', [], null]);
    expect(notes.at(-1)).toBe('There is a way into the stronghold! Go in and attack!');
    expect(siegeWords(LANCES.destination)!.title).toBe('Go in and attack');
    // the storm's own start (the player near the fire, a man struck) waits on the siege's hand-off
    expect(majorEventOn()).toBe('siege');
    Object.assign(playerState, { x: fire().x + 5, z: fire().z });
    tickHideoutAssault(0.1);
    expect(assaultPhase()).toBeNull();
    tickSiege(0.1);
    expect([siegeState.on!.stage, assaultPhase(), majorEventOn()]).toEqual(['storming', 'waves', 'assault']);
    expect(siegeWords(LANCES.destination)).toBeNull();
  });

  it('won: the band burnt out, its men still at its ground gone, the train packed', () => {
    at(LANCES, 4);
    home('cannon');
    Object.assign(playerState, { x: fire().x + 5, z: fire().z });
    hideoutGuardDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, { current: 0 }, hideoutGuardAt);
    atCamp();
    siegeAct('raise');
    siegeAct('deploy');
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 9999);
    Object.assign(playerState, { x: fire().x + 5, z: fire().z });
    tickSiege(0.1);
    tickSiege(0.1);
    expect(assaultPhase()).toBe('waves');
    const waves = assaultState.on!.phases[1] as unknown as { run: { men: number[] } };
    for (let s = 0; s < 3000 && assaultPhase() === 'waves'; s++) {
      for (const e of useEnemyStore.getState().enemies) if (waves.run.men.includes(e.id)) e.mob.state = 'dying';
      tickHideoutAssault(0.1);
    }
    for (const p of torchParts(LANCES.destination)) setAlight(p.id);
    for (let i = 0; i < 100; i++) tickHideoutAssault(0.1);
    tickSiege(0.1);
    expect([siegeState.on, copies().length, bandMen().length]).toEqual([null, 0, 0]);
    expect(game().hideouts.find((h) => h.destination === LANCES.destination)!.strength).toBe(0);
  });

  it('lost by leaving: Return home is a held E mid-siege — a tap sends him nowhere — and ends it; the next dawn mends the walls', () => {
    at(LANCES, 4);
    home('cannon');
    atCamp();
    siegeAct('raise');
    game().damageSitePart(LANCES.id, 's1', 50);
    const p = holder(0);
    // out on the open ground, away from the camp: nothing in reach
    p.pos.current.set(playerState.x + 40, LANCES.groundY + 1.6, playerState.z + 40);
    p.frame();
    expect(game().prompt).toEqual({ words: 'Return home and give up the siege', key: 'E', held: true, aside: true });
    p.setE(true);
    for (let i = 0; i < 30; i++) p.frame(); // half a second: a tap
    p.setE(false);
    p.frame();
    expect(game().destination).toBe(LANCES.destination);
    p.setE(true);
    for (let i = 0; i < 100; i++) p.frame();
    expect(game().destination).toBeNull();
    tickSiege(0.1);
    expect([siegeState.on, copies().length]).toEqual([null, 0]);
    expect(notes.at(-1)).toMatch(/You give up the siege/);
    expect(walls().hp?.s1).toBe(42 * 12 - 50);
    game().turnHideouts(11);
    expect(walls().hp).toBeUndefined();
  });

  it('the way home says that it is the attack one gives up once their camp is stormed', () => {
    at(LANCES, 4);
    home('cannon');
    atCamp();
    siegeAct('raise');
    const p = holder(0), prompt = () => {
      p.pos.current.set(playerState.x + 40, LANCES.groundY + 1.6, playerState.z + 40);
      p.frame();
      return [game().prompt?.words, game().prompt?.held];
    };
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 9999);
    Object.assign(playerState, { x: fire().x + 90, z: fire().z });
    tickSiege(0.1);
    expect([siegeState.on!.stage, prompt()]).toEqual(['breached', ['Return home and give up the siege', true]]);
    Object.assign(playerState, { x: fire().x + 5, z: fire().z });
    tickSiege(0.1);
    tickSiege(0.1);
    expect([siegeState.on!.stage, prompt()]).toEqual(['storming', ['Return home and give up the attack', true]]);
    // ...and just so at a camp without walls, which nobody besieges
    siegeState.on = null;
    expect(prompt()).toEqual(['Return home and give up the attack', true]);
  });

  it('abandoned at the banner; lost by a knock-out, whose own dawn mends the walls and shuts the gate; not saved', () => {
    at(LANCES, 4);
    home('cannon');
    atCamp();
    siegeAct('raise');
    siegeAct('deploy');
    const hit = copies()[0].id;
    useGameStore.setState({ buildingHp: { ...game().buildingHp, [hit]: 20 } }); // a blow the copy took
    const strike = siegeTargets(game()).find((t) => t.t.id === 'strike')!;
    expect([strike.t.label, strike.t.duration]).toEqual(['Take down the siege camp and end the siege', SIEGE_HOLD]);
    siegeAct('strike');
    expect(notes.at(-1)).toBe('You take down your siege camp. Your engines are packed away.');
    // packed away with the record of the blow: the next piece given its id would start battered
    expect([siegeState.on, copies().length, game().buildingHp[hit]]).toEqual([null, 0, undefined]);
    // knocked out
    siegeAct('raise');
    siegeAct('deploy');
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 100);
    damagePlayer(9999);
    expect([siegeState.on, copies().length, game().destination]).toEqual([null, 0, null]);
    expect([walls().hp, walls().gateOpen]).toEqual([undefined, { gate: false }]);
    // a load mid-siege: no siege, the walls as battered until the next dawn
    at(LANCES, 4);
    atCamp();
    siegeAct('raise');
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 100);
    game().loadFromSave(JSON.parse(JSON.stringify(game().toSave())));
    expect([siegeState.on, majorEventOn(), walls().hp?.gate]).toEqual([null, null, 432 - 100]);
  });

  it('holds the band\'s growth and its dawn mend while besieged, and while stormed where he stands', () => {
    at(LANCES, 4);
    home('cannon');
    atCamp();
    siegeAct('raise');
    useGameStore.setState({ hideouts: game().hideouts.map((h) => ({ ...h, lastGrowthDay: 0 })) });
    game().damageSitePart(LANCES.id, 's1', 9999);
    game().turnHideouts(11);
    expect([game().hideouts.find((h) => h.destination === LANCES.destination)!.strength, walls().ruined]).toEqual([4, { s1: true }]);
    endSiege('abandoned');
    expect(notes.at(-1)).toBe('You take down your siege camp. The Broken Lances will repair their walls at dawn.');
    // stormed through the breach, the player there: held; gone home mid-storm, mended
    Object.assign(playerState, { x: fire().x + 5, z: fire().z });
    expect(stormHideout(LANCES.destination, 'waves')).toBe(true);
    game().turnHideouts(12);
    expect(walls().ruined).toEqual({ s1: true });
    useGameStore.setState({ destination: null });
    game().turnHideouts(13);
    expect(walls().ruined).toBeUndefined();
  });

  it('the band sallies at him from outside its walls on the camp\'s side, clear of him: one at 3, two at 4, three at 5', () => {
    expect([3, 4, 5].map(sallySize)).toEqual([1, 2, 3]);
    at(LANCES, 4);
    home('cannon');
    atCamp();
    siegeAct('raise');
    const w = walls();
    for (let i = 0; i < 50; i++) {
      const p = sallySpot(LANCES)!;
      const rot = w.rot ?? 0, dx = p.x - w.x, dz = p.z - w.z;
      const v = dx * Math.sin(rot) + dz * Math.cos(rot);
      expect(v).toBeGreaterThanOrEqual(16.5 - 1e-9);
      expect(v).toBeLessThanOrEqual(20 + 1e-9);
      expect(Math.hypot(p.x - playerState.x, p.z - playerState.z)).toBeGreaterThanOrEqual(12);
    }
    // the player at the gate's foot (a ram pushed up to it), in the strip himself: never one beside him
    const { gate: g, out } = gateLine(w);
    Object.assign(playerState, { x: g.x + out.x * 2, z: g.z + out.z * 2 });
    let near = 0;
    for (let i = 0; i < 50; i++) {
      const p = sallySpot(LANCES);
      if (!p) continue;
      near++;
      expect(Math.hypot(p.x - playerState.x, p.z - playerState.z)).toBeGreaterThanOrEqual(12);
    }
    expect(near).toBeGreaterThan(25);
    atCamp();
    for (let i = 0; i < SALLY_EVERY * 10 + 1; i++) tickSiege(0.1);
    expect(bandMen().length).toBe(2);
    expect(bandMen().every((e) => (e.mob.alertT ?? 0) > 0)).toBe(true);
  });

  it('the banner: the band, its task, and the gatehouse, the crews and the engines idle', () => {
    at(LANCES, 4);
    home('cannon', 'cannon');
    atCamp();
    siegeAct('raise');
    expect(siegeWords(LANCES.destination)).toEqual({ title: 'Set up your engines', words: "The Broken Lances' stronghold: gatehouse 432 of 432", share: 1 });
    siegeAct('deploy');
    siegeAct('deploy');
    siegeAct('hire');
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 132);
    expect(siegeWords(LANCES.destination)).toEqual({ title: 'Break down the gate', words: "The Broken Lances' stronghold: gatehouse 300 of 432, 1 crew firing, 1 engine without a crew", share: 300 / 432 });
    expect(siegeWords('template-03')).toBeNull();
  });

  it('and at its end the engines are packed away and the crews go home', () => {
    at(LANCES, 4);
    home('cannon');
    atCamp();
    siegeAct('raise');
    siegeAct('deploy');
    siegeAct('hire');
    siegeAct('strike');
    expect(notes.at(-1)).toBe('You take down your siege camp. Your engines are packed away, and your crews go home.');
  });

  it('a ram alone is an engine set up too, which takes no crew', () => {
    at(LANCES, 4);
    home('warcart');
    atCamp();
    siegeAct('raise');
    siegeAct('deploy');
    expect(siegeWords(LANCES.destination)).toEqual({ title: 'Break down the gate', words: "The Broken Lances' stronghold: gatehouse 432 of 432", share: 1 });
    expect(siegeTargets(game()).find((t) => t.t.id === 'hire')!.t.label).toBe('No engine here needs a crew');
  });
});

// ---- the player's hands, as campaign4.test.ts drives them ----

/** a player at the controls: E held or not, looking where he is set to, a frame of holdToAct at a time (now moving on) */
function holder(yaw: number) {
  const cam = new THREE.PerspectiveCamera();
  cam.rotation.order = 'YXZ';
  const yawRef = { current: yaw };
  let eHeld = false;
  const kb = useAppStore.getState().settings.keybinds;
  const ctx: HoldCtx = {
    camera: cam, pos: { current: new THREE.Vector3() }, kb, isDown: (code) => eHeld && code === kb.interact,
    pad: { current: {} }, talkCooldown: { current: 0 }, holdTarget: { current: null }, holdTime: { current: 0 },
    holdJustCompletedId: { current: null }, holdJustCompletedKind: { current: null }, pressable: { current: null },
    grounded: { current: true }, vel: { current: new THREE.Vector3() }, yaw: yawRef,
  };
  let lookAt: THREE.Vector3 | null = null;
  return {
    pos: ctx.pos,
    cam,
    setE: (v: boolean) => { eHeld = v; },
    look: (x: number, y: number, z: number) => { lookAt = new THREE.Vector3(x, y, z); },
    frame: (dt = 1 / 60) => {
      cam.position.copy(ctx.pos.current);
      if (lookAt) cam.lookAt(lookAt);
      else cam.rotation.set(0, yawRef.current, 0);
      cam.updateMatrixWorld(true);
      Object.assign(playerState, { x: ctx.pos.current.x, z: ctx.pos.current.z });
      holdToAct(ctx, game(), dt);
      now += dt * 1000;
    },
  };
}
const offeredAt = (p: ReturnType<typeof holder>) => {
  const t = findTarget({ camera: p.cam, pos: p.pos }, game());
  return t && [t.kind, t.label];
};
