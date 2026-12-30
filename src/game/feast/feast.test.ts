// A feast: when one can be called, what is set out and where, who comes, how it goes, and that nothing is left of it.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { worldToOwn } from '@/lib/math';
import { mulberry32 } from '@/lib/rng';
import { slope } from '@/testing/ground';
import { answer, goTo, talk } from '@/testing/road';
import { begin, game } from '@/testing/session';
import { nightSkeletonDirector } from '../directors/nightSkeletons';
import { raidActive } from '../directors/state';
import { sizeFor } from '../data/buildables';
import { sizeOf } from '../data/dressing';
import { DISHES, feastFare } from '../data/feast';
import { FAREWELLS } from '../data/feastWords';
import { OF_THE_LISTS, TO_THE_LISTS } from '../data/listsWords';
import { ROAD_HALF_WIDTH, roadEntry } from '../data/road';
import { rollDay, wakeAtDawn } from '../dayRollover';
import { stepRoads } from '../encounters/director';
import { useRoad } from '../encounters/folk';
import { away, unseen } from '../encounters/spots';
import { fromAnyWay } from '../encounters/ways';
import type { Folk } from '../encounters/types';
import { worldEnv } from '../env';
import { yawTo } from '../facing';
import { groundYIn, layHomeGround } from '../ground';
import { runKnockOutHooks } from '../knockOutHooks';
import { navReachable, rebuildNav } from '../navgrid';
import { offerOf } from '../offers';
import { playerState, resetPlayerState } from '../playerState';
import { sceneryIn, type Setting } from '../scenery';
import { STEP_UP } from '../playerPhysics/body';
import { topUnder } from '../solidGeometry';
import { solidsIn } from '../solids';
import { useGameStore } from '../store/gameStore';
import { runSessionResetHooks } from '../store/sessionHooks';
import { useSubtitle } from '../subtitles';
import type { PlacedBuilding, ResourceNodeState, Villager, WaterFeature } from '../types';
import { registerVillagerMob, villagerMobs } from '../villagerMobs';
import { setWaterworks, waterAt } from '../waterworks';
import { feastCalls, feastNow, feastSet, hasPlace, placeFor, strike } from './now';
import { callFeast, stepFeast } from './feast';

/** a slab that one steps up on (2.8 by 5.6 m) */
const SLAB = 'gen_50_l420400';
const FIRE: PlacedBuilding = { id: 'f1', type: 'campfire', x: 10, z: 8, rot: 0, built: 1 };
const piece = (id: string, type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ ...FIRE, id, type, x, z, ...more });
const WAT: Villager = { id: 'v1', name: 'Wat', job: 'miner' }, EDDA: Villager = { id: 'v2', name: 'Edda', job: 'builder' };
const ADA: Villager = { id: 'g1', name: 'Ada', job: 'defender' }, TILDA: Villager = { id: 's1', name: 'Tilda', job: 'miner', world: 'template-04' };
const offer = () => offerOf(game());
const folk = () => useRoad.getState().folk.filter((f) => /feast|minstrel/.test(f.what));
const goesOn = (seconds: number, each: () => void = () => {}) => { for (let t = 0; t < seconds; t += 0.05) { stepRoads(0.05); stepFeast(0.05); each(); } };
/** what is set out, each by its first thing */
const what = () => feastSet().map(({ of }) => of[0].what);
const build = (...buildings: PlacedBuilding[]) => { useGameStore.setState({ buildings }); rebuildNav(); };
/** a yard round (x, z) with walls on all sides and an open gate in the middle of one */
const yard = (half: number, gate: 'n' | 's' | 'e' | 'w', { x, z } = { x: 10, z: 8 }): PlacedBuilding[] => {
  const walls: PlacedBuilding[] = [];
  for (let at = -half + 2; at < half; at += 4) {
    for (const side of ['n', 's', 'e', 'w'] as const) {
      const [wx, wz] = { n: [at, -half], s: [at, half], e: [half, at], w: [-half, at] }[side], isGate = side === gate && Math.abs(at) < 2.1;
      if (!isGate) walls.push(piece(`${side}${at}`, 'palisade', x + wx, z + wz, { rot: side === 'n' || side === 's' ? 0 : 1 }));
    }
  }
  return walls;
};
/** on until everybody eats */
const untilAllEat = () => { for (let i = 0; i < 60 && feastNow()?.part === 'comes'; i++) goesOn(1); expect(feastNow()?.part).toBe('eats'); };

beforeEach(() => {
  runSessionResetHooks();
  const rnd = mulberry32(5);
  vi.spyOn(Math, 'random').mockImplementation(rnd);
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], villagers: [WAT, EDDA, ADA, TILDA], inventory: { bread: 6, cooked_fish: 3, pottage: 9 }, notifications: [], chronicle: [] });
  build(FIRE);
  goTo({ x: 10, z: 11 }, FIRE);
  Object.assign(worldEnv, { time: 0.5, dayCount: 9, rain: 0, night: 0 });
  useSubtitle.setState({ line: null });
  const { dayLength } = worldEnv;
  return () => { runSessionResetHooks(); vi.restoreAllMocks(); resetPlayerState(); Object.assign(worldEnv, { time: 0.5, dayCount: 0, rain: 0, night: 0, dayLength }); };
});

describe('a feast is offered', () => {
  it('by the fire at home, for ten dishes: bread first, then cooked fish, then pottage', () => {
    expect(feastFare({ bread: 6, cooked_fish: 3, pottage: 9 })).toEqual({ bread: 6, cooked_fish: 3, pottage: 1 });
    expect([feastFare({ bread: 4, cooked_fish: 5 }), feastFare({ fish_stew: 20 }), feastFare({ pottage: DISHES })]).toEqual([null, null, { pottage: DISHES }]);
    expect(offer()).toMatchObject({ mark: 'horn', words: 'Call a feast', more: '6 Fresh Bread, 3 Cooked Fish and 1 Herb Pottage from your stores, and everybody is in good spirits for 3 days' });
  });

  it.each<[string, () => void]>([
    ['too little is in the stores', () => useGameStore.setState({ inventory: { bread: 9 } })],
    ['the fire is not built yet', () => build({ ...FIRE, built: 0.5 })],
    ['it is a settlement\'s', () => build({ ...FIRE, world: 'template-04' })],
    ['the player is not by it', () => goTo({ x: 10, z: 20 })],
    ['he is in a house', () => useGameStore.setState({ interior: 'h1' } as never)],
    ['it rains', () => { worldEnv.rain = 0.3; }],
    ['it is too early', () => { worldEnv.time = 7 / 24; }],
    ['it is too late', () => { worldEnv.time = 18 / 24; }],
    ['there is a raid', () => { raidActive.current = true; }],
    ['there was one the day before yesterday', () => useGameStore.setState({ chronicle: [{ kind: 'feast', day: 7 }] })],
    ['somebody of the road wants to talk', () => useRoad.setState({ folk: [{ id: 'r', x: 11, z: 12, region: null, offers: { label: 'Talk to Hob', take: () => {} } } as never] })],
  ])('but not when %s', (_, change) => {
    expect(offer()).not.toBeNull();
    change();
    const now = offer();
    raidActive.current = false;
    useRoad.setState({ folk: [] });
    expect(now).toBeNull();
  });

  it('no later than that it is over by bedtime, however short the days are', () => {
    const latest = (length: number) => {
      worldEnv.dayLength = length;
      for (let hour = 22; hour > 0; hour -= 0.25) { worldEnv.time = hour / 24; if (offer()) return hour; }
      return null;
    };
    expect([1800, 720, 480, 240].map(latest)).toEqual([17.5, 17.5, 15.25, 9]);
  });

  it('again on the third day after the last', () => {
    useGameStore.setState({ chronicle: [{ kind: 'feast', day: 6 }] });
    expect(offer()?.words).toBe('Call a feast');
  });

  it('and nothing is taken for it when no guest could come to the fire', () => {
    build(FIRE, ...[-1, 0, 1].flatMap((i) => [-1, 1].flatMap((side) => [
      piece(`a${i}${side}`, 'stonewall', 10 + i * 8, 8 + side * 12), piece(`b${i}${side}`, 'stonewall', 10 + side * 12, 8 + i * 8, { rot: 1 }),
    ])));
    callFeast();
    expect([feastNow(), game().chronicle, game().inventory.bread, game().notifications.at(-1)?.text]).toEqual([null, [], 6, 'No guest could come to this fire. Open a way to it from the road, and call them then.']);
  });
});

describe('it is called', () => {
  it('and the dishes leave the stores, everybody at home has had supper, and the Chronicle has it', () => {
    offer()!.accept();
    expect(game().inventory).toMatchObject({ bread: 0, cooked_fish: 0, pottage: 8 });
    expect(game().villagers.map((v) => v.ateOn)).toEqual([9, 9, undefined, undefined]);
    expect(game().chronicle).toEqual([{ kind: 'feast', day: 9 }]);
    expect([feastCalls(), offer(), game().notifications.at(-1)?.text]).toEqual([true, null, 'Your horn calls everybody to a feast. Guests are on their way.']);
    expect(vi.mocked(audio.play).mock.calls[0][0]).toBe('horn');
    callFeast(); // (not twice)
    expect(game().chronicle).toHaveLength(1);
  });

  it('and tables, tents, flags, torches and barrels stand round the fire, clear of each other, with a way all round them', () => {
    callFeast();
    expect(what().sort()).toEqual(['barrel', 'flagpole', 'flagpole', 'longTable', 'longTable', 'roundTent', 'tent', 'torch', 'torch']);
    expect(sceneryIn(null)).toEqual(expect.arrayContaining([...feastSet()]));
    expect(sceneryIn(null)).toBe(sceneryIn(null)); // (or all that is solid would be made anew on every frame)
    // the tables stand with a bench to the fire, the tents are open to it
    const sees = (thing: string) => feastSet().filter(({ of }) => of[0].what === thing).map((one) => { const { u, v } = worldToOwn({ x: one.x, z: one.z, turn: one.yaw }, FIRE.x, FIRE.z); return Math.abs(u) > 1 ? 'side' : v > 1 ? 'front' : 'back'; });
    expect([sees('longTable'), sees('tent'), sees('roundTent')]).toEqual([['side', 'side'], ['front'], ['front']]);
    rebuildNav();
    const { places } = feastNow()!, entry = roadEntry();
    expect(places.filter((p) => p.seat)).toHaveLength(8);
    for (const { at } of places) expect(navReachable(entry.x, entry.z, at.x, at.z)).toBe(true);
    // nobody climbs over the benches, as over those of the player's own tables
    expect(solidsIn(null).filter((s) => s.goneRound).map(({ x, z }) => [x, z])).toEqual(feastSet().filter(({ of }) => of[0].what === 'longTable').map(({ x, z }) => [x, z]));
    // the player is not shut in, and nothing stands on his toes
    expect(navReachable(playerState.x, playerState.z, entry.x, entry.z)).toBe(true);
    for (const one of feastSet()) expect(away(one)).toBeGreaterThan(1);
  });

  it.each<[string, PlacedBuilding[], ResourceNodeState[]]>([
    ['huts and a field', [piece('h1', 'hut', 3, 8), piece('h2', 'hut', 18, 9), piece('p1', 'farmplot', 10, 0)], []],
    ['a wood', [], Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, kind: 'tree', x: 10 + Math.cos(i * 2.4) * (3 + i * 0.25), z: 8 + Math.sin(i * 2.4) * (3 + i * 0.25), scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null }) as ResourceNodeState)],
  ])('and where there are %s in the way, what has no room is left out, and nothing stands on them', (_, more, nodes) => {
    useGameStore.setState({ nodes });
    build(FIRE, ...more);
    const before = solidsIn(null).length;
    callFeast();
    expect(feastCalls()).toBe(true);
    for (const one of feastSet()) {
      for (const b of more) expect(Math.hypot(b.x - one.x, b.z - one.z)).toBeGreaterThan(Math.min(...sizeFor(b.type, b.rot)) / 2);
      for (const n of nodes) expect(Math.hypot(n.x - one.x, n.z - one.z)).toBeGreaterThan(1);
    }
    expect(solidsIn(null).length).toBeGreaterThanOrEqual(before);
    untilAllEat();
  });
});

describe('nothing is set down', () => {
  /** how far each thing reaches round its middle, at the least */
  const reach = (one: Setting) => { const [wide, , deep] = sizeOf(one.of[0].what); return Math.min(wide, deep) / 2; };
  const callBy = (x: number, z: number, from: { x: number; z: number }, ...more: PlacedBuilding[]) => {
    build({ ...FIRE, x, z }, ...more);
    goTo(from, { x, z });
    callFeast();
    expect(what()).toContain('longTable');
  };

  it('on the road', () => {
    for (const [x, z] of [[12, 18], [20, 18], [-24, 24]]) {
      runSessionResetHooks();
      useGameStore.setState({ inventory: { bread: 10 }, chronicle: [] });
      callBy(x, z, { x, z: z - 3 });
      for (const one of feastSet()) expect(fromAnyWay(null, one.x, one.z)).toBeGreaterThan(ROAD_HALF_WIDTH + reach(one));
    }
  });

  it('in water that the player has let in', () => {
    const pool: WaterFeature = { id: 'w', x: 17, z: 8, halfX: 3, halfZ: 6, paid: 0 };
    setWaterworks([pool]);
    callBy(10, 8, { x: 10, z: 11 });
    const wet = feastSet().filter((one) => waterAt(one.x, one.z, reach(one)));
    setWaterworks([]);
    expect(wet).toEqual([]);
  });

  it('on a slope, or half on a floor', () => {
    layHomeGround(new THREE.Group().add(slope(-60, 14, -60, 80, 0), slope(14, 40, -60, 80, 0, 6)));
    const slabs = [0, 1].flatMap((i) => [0, 1].map((j) => piece(`s${i}${j}`, SLAB, -4 + i * 2.8, 4 + j * 5.6)));
    build(...slabs);
    const laid = solidsIn(null), floor = (x: number, z: number) => topUnder(laid, x, z, 0, groundYIn(null, x, z) + STEP_UP);
    callBy(8, 8, { x: 8, z: 11 }, ...slabs);
    const off = feastSet().map((one) => [0, 1, 2, 3].map((n) => Math.max(0, floor(one.x + Math.sin(n * Math.PI / 2) * reach(one), one.z + Math.cos(n * Math.PI / 2) * reach(one))) - one.y!));
    layHomeGround(null);
    expect(off.flat().filter((by) => Math.abs(by) > 0.1)).toEqual([]);
  });

  it('on people, or on a field and a site that are only marked out', () => {
    callFeast();
    const [table] = feastSet(), at = { x: Math.round(table.x), z: Math.round(table.z) };
    const isOn = () => feastSet().some((one) => away(one, at) < reach(one));
    expect(isOn()).toBe(true);
    for (const there of [
      () => { registerVillagerMob('v1', at.x, at.z); },
      () => build(FIRE, piece('p', 'farmplot', at.x, at.z)),
      () => build(FIRE, piece('p', 'hut', at.x, at.z, { built: 0.1 })),
    ]) {
      runSessionResetHooks();
      useGameStore.setState({ inventory: { bread: 10 }, chronicle: [] });
      build(FIRE);
      there();
      callFeast();
      expect([what().includes('longTable'), isOn()]).toEqual([true, false]);
      delete villagerMobs.v1;
    }
  });
});

describe('whoever comes gets there', () => {
  it('from whichever side the player calls: nothing that is set out shuts a place away', () => {
    const entry = roadEntry();
    for (const { x, z } of [{ x: 10, z: 8 }, { x: 6, z: 4 }, { x: 12, z: 10 }]) {
      for (let turn = 0; turn < 12; turn++) {
        runSessionResetHooks();
        useGameStore.setState({ inventory: { bread: 10 }, chronicle: [] });
        build({ ...FIRE, x, z });
        goTo({ x: x + 3 * Math.sin(turn * Math.PI / 6), z: z + 3 * Math.cos(turn * Math.PI / 6) }, { x, z });
        callFeast();
        const { places } = feastNow()!;
        expect(places.filter((p) => p.seat)).toHaveLength(8);
        expect(places.length).toBeGreaterThan(12);
        expect(places.filter(({ at }) => !navReachable(entry.x, entry.z, at.x, at.z))).toEqual([]);
      }
    }
  });

  it.each([[14, 'n'], [14, 's'], [20, 'n'], [20, 'e'], [20, 'w']] as const)('through the gate of a yard that reaches %s metres every way, on its side %s, and out by it', (half, side) => {
    build(FIRE, ...yard(half, side));
    callFeast();
    const was = new Map<string, boolean>(), through: string[] = [];
    const look = () => {
      for (const f of folk()) {
        const dx = f.x - FIRE.x, dz = f.z - FIRE.z, isIn = Math.max(Math.abs(dx), Math.abs(dz)) < half, inGate = side === 'n' || side === 's' ? Math.abs(dx) < 3 && dz < 0 === (side === 'n') : Math.abs(dz) < 3 && dx < 0 === (side === 'w');
        if (was.get(f.id) === !isIn && !inGate) through.push(`${f.name} at ${dx.toFixed(1)},${dz.toFixed(1)}`);
        was.set(f.id, isIn);
      }
    };
    goesOn(75, look);
    expect([folk().length, [...was.values()].every(Boolean), through]).toEqual([5, true, []]);
    raidActive.current = true; // (they run for it)
    goesOn(30, look);
    raidActive.current = false;
    expect([[...was.values()].some(Boolean), through]).toEqual([false, []]);
  });

  it('and is sent to nothing that stands beyond a wall', () => {
    // (a palisade 3 m west of the fire, with the way round it far off)
    const wall = [-20, -16, -12, -8, -4, 0, 4, 8, 12, 16, 20].map((at) => piece(`w${at}`, 'palisade', 7, 8 + at, { rot: 1 }));
    build(FIRE, ...wall);
    callFeast();
    const { places } = feastNow()!;
    expect(places.length).toBeGreaterThan(8);
    expect([...feastSet(), ...places.map((p) => p.at)].filter((one) => one.x < 7)).toEqual([]);
  });

  it('and a place that somebody could not get to is nobody\'s any more', () => {
    callFeast();
    const place = placeFor('v1')!, many = feastNow()!.places.length;
    strike(place);
    expect([feastNow()!.places.length, feastNow()!.places.includes(place), hasPlace('v1'), placeFor('v1') === place]).toEqual([many - 1, false, true, false]);
  });
});

describe('the guests', () => {
  it('come up the road one after the other, four and a minstrel, and nobody sees them turn up', () => {
    callFeast();
    expect(folk().map((f) => f.what)).toEqual([...Array(4).fill('a guest at your feast'), 'a minstrel']);
    expect(new Set(folk().map((f) => f.name)).size).toBe(5);
    for (const f of folk()) expect([away(f) > 24, unseen(null, f)]).toEqual([true, true]);
    goesOn(2);
    expect(folk().map((f) => f.doing.do)).toEqual(['go', 'go', 'stand', 'stand', 'stand']);
  });

  it('sit down at the tables, on no more than half of the seats, and leave the others to the player\'s own people', () => {
    callFeast();
    untilAllEat();
    expect(folk().map((f) => f.held)).toEqual(['seated', 'seated', 'seated', 'seated', undefined]);
    const seats = feastNow()!.places.filter((p) => p.seat);
    for (const f of folk().slice(0, 4)) expect(seats.some(({ seat }) => seat!.x === f.x && seat!.z === f.z && seat!.yaw === f.yaw)).toBe(true);
    const own = ['v1', 'v2', 'v3', 'v4', 'v5'].map((id) => placeFor(id)!);
    expect(own.map((p) => !!p.seat)).toEqual([true, true, true, true, false]);
    expect(new Set([...feastNow()!.taken.values()]).size).toBe(10);
    expect(placeFor('v1')).toBe(own[0]);
  });

  it('sit across from the player\'s own people, and look at the table, or at the fire if they stand', () => {
    callFeast();
    untilAllEat();
    const looksAt = (one: { x: number; z: number; yaw: number }, to: { x: number; z: number }) => Math.cos(one.yaw - yawTo(one, to));
    const tables = feastSet().filter(({ of }) => of[0].what === 'longTable');
    const sideOf = (t: Setting, { x, z }: { x: number; z: number }) => Math.sign(worldToOwn({ x: t.x, z: t.z, turn: t.yaw! }, x, z).u);
    const own = ['v1', 'v2', 'v3', 'v4'].map((id) => placeFor(id)!);
    for (const t of tables) {
      const guests = folk().filter((f) => f.held && away(f, t) < 2), hosts = own.filter((p) => p.by === t);
      const theirs = sideOf(t, guests[0]);
      expect([guests.map((g) => sideOf(t, g)), hosts.map((h) => sideOf(t, h.seat!))]).toEqual([[theirs, theirs], [-theirs, -theirs]]);
      for (const g of guests) expect(looksAt(g, t)).toBeGreaterThan(0.6);
    }
    expect(looksAt(folk()[4], FIRE)).toBeGreaterThan(0.99);
    // (each of them holds a cup, and the minstrel does not)
    goesOn(1);
    expect(folk().map((f) => !!f.cup)).toEqual([true, true, true, true, false]);
  });

  it('leave the places by the fire to the player\'s own people where there is no table, and no more of them come than find one', () => {
    // (trees all round it: nothing finds room there but people)
    const nodes = Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, kind: 'tree', x: 10 + Math.cos(i * Math.PI / 20) * (i % 2 ? 6 : 4.4), z: 8 + Math.sin(i * Math.PI / 20) * (i % 2 ? 6 : 4.4), scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null })) as unknown as ResourceNodeState[];
    const own = Array.from({ length: 13 }, (_, i): Villager => ({ id: `o${i}`, name: `O${i}`, job: 'miner' }));
    useGameStore.setState({ nodes: nodes.filter((_, i) => i > 3), villagers: own });
    build(FIRE);
    callFeast();
    const { places, taken } = feastNow()!;
    expect([places.some((p) => p.seat), places.length > 12]).toEqual([false, true]);
    const come = folk().length;
    expect(come).toBe(Math.min(5, Math.max(2, places.length - own.length)));
    expect(new Set([...taken.values()].map((p) => places.indexOf(p)))).toEqual(new Set(Array.from({ length: come }, (_, i) => places.length - 1 - i)));
    expect(own.filter((v) => placeFor(v.id)).length).toBe(Math.min(own.length, places.length - come));
  });

  it('eat, drink and call a toast, the minstrel sings a song, and one can talk to them', () => {
    callFeast();
    const said: string[] = [], clips = new Set<string>();
    untilAllEat();
    goesOn(3.5);
    expect(folk().map((f) => f.gesture?.clip)).toEqual([...Array(4).fill('anim_r_regalwave'), undefined]);
    goesOn(45, () => {
      const line = useSubtitle.getState().line;
      if (line && said.at(-1) !== `${line.speaker}: ${line.text}`) said.push(`${line.speaker}: ${line.text}`);
      for (const f of folk()) if (f.doing.do === 'stand' && f.doing.clip) clips.add(f.doing.clip);
    });
    const [first, , , , minstrel] = folk();
    expect(said.filter((s) => s.startsWith(first.name)).join()).toContain('Rowan');
    expect(said.filter((s) => s.startsWith(minstrel.name))).toHaveLength(4);
    expect(said[0]).toMatch(/Rowan/); // (the toast goes before the song)
    expect([...clips].sort()).toEqual(['anim_g_drinkgoblet', 'anim_r_announce', 'anim_r_restpose']);
    first.offers!.take();
    expect(talk()).toMatchObject({ where: 'At the feast', who: { name: first.name } });
    expect(talk()!.words).toMatch(/^To your health, Rowan! /);
    answer('Enjoy');
    expect(talk()).toBeNull();
  });

  it('call out nothing while the player talks to one of them, but when he is done', () => {
    callFeast();
    untilAllEat();
    useSubtitle.setState({ line: null });
    folk()[1].offers!.take();
    goesOn(20);
    expect([!!talk(), useSubtitle.getState().line]).toEqual([true, null]);
    answer('Enjoy');
    goesOn(1);
    expect(useSubtitle.getState().line?.speaker).toBe(folk()[4].name);
  });

  it('are not heard by a player who has gone away', () => {
    callFeast();
    untilAllEat();
    goTo({ x: -40, z: -40 });
    goesOn(45);
    expect(useSubtitle.getState().line).toBeNull();
  });

  it('call out as they go, and all the way home are not held up with a talk', () => {
    callFeast();
    untilAllEat();
    goesOn(70);
    folk()[1].offers!.take();
    useSubtitle.setState({ line: null });
    goesOn(11);
    expect([talk(), FAREWELLS.includes(useSubtitle.getState().line!.text)]).toEqual([null, true]);
  });

  it('know of the lists that are dressed at the Tourney Grounds, once Richard is there: one tells of it, and it is the last thing they say', () => {
    /** all that somebody has to say */
    const all = (f: Folk) => {
      f.offers!.take();
      const words = [talk()!.words];
      for (let next; (next = talk()!.choices.find((c) => /else/.test(c.words))); words.push(talk()!.words)) next.act();
      talk()!.leave();
      return words;
    };
    useGameStore.setState({ completedQuests: ['forge_ahead'] });
    callFeast();
    untilAllEat();
    expect(folk().map((f) => all(f).includes(OF_THE_LISTS.says))).toEqual([true, false, false, false, false]);
    goesOn(70);
    useSubtitle.setState({ line: null });
    goesOn(11);
    expect(useSubtitle.getState().line!.text).toBe(TO_THE_LISTS);
    // (before that none of them speaks of it)
    runSessionResetHooks();
    useGameStore.setState({ completedQuests: [], chronicle: [], inventory: { bread: 10 } });
    callFeast();
    untilAllEat();
    expect(folk().map((f) => all(f).includes(OF_THE_LISTS.says))).toEqual([false, false, false, false, false]);
  });

  it('go home when it is over, and when nobody looks any more, nothing is left of it', () => {
    callFeast();
    untilAllEat();
    goesOn(82);
    expect([feastNow()?.part, feastCalls(), folk().every((f) => !f.held && !f.offers && !f.cup)]).toEqual(['goes', false, true]);
    goesOn(61);
    expect([feastNow(), sceneryIn(null).some(({ of }) => of[0].what === 'longTable')]).toEqual([null, false]);
    for (let i = 0; i < 90 && folk().length; i++) { goTo(playerState, { x: 2 * playerState.x - folk()[0].x, z: 2 * playerState.z - folk()[0].z }); goesOn(1); }
    expect(folk()).toEqual([]);
  });
});

it('no skeleton rises while it is on', () => {
  const risen: string[] = [], timer = { current: 0 }, night = () => nightSkeletonDirector(game(), [], (kind) => { risen.push(kind); }, timer);
  worldEnv.night = 1;
  callFeast();
  for (let i = 0; i < 40; i++) night();
  expect(risen).toEqual([]);
  runSessionResetHooks(); // (it is over)
  night();
  expect(risen).toEqual(['skeleton']);
});

describe('it is broken off', () => {
  const isOver = () => feastNow()?.part === 'goes' && folk().length === 5 && folk().every((f) => f.doing.do === 'go' && f.doing.pace > 4 && !f.held && !f.offers);
  it.each<[string, () => void]>([
    ['a raid', () => { raidActive.current = true; }],
    ['the rain', () => { worldEnv.rain = 0.5; }],
    ['the night', () => { worldEnv.time = 22.5 / 24; }],
    ['the end of the fire', () => build()],
  ])('by %s: the guests run for it', (_, change) => {
    callFeast();
    untilAllEat();
    change();
    goesOn(0.4);
    const was = isOver(), line = useSubtitle.getState().line;
    raidActive.current = false;
    expect([was, line]).toEqual([true, null]);
    goesOn(3);
    expect(isOver()).toBe(true);
  });

  it('before all of them have come: the others do not even set out', () => {
    callFeast();
    goesOn(3);
    raidActive.current = true;
    goesOn(8);
    raidActive.current = false;
    expect([feastNow()?.part, folk().filter((f) => f.offers || f.held)]).toEqual(['goes', []]);
  });

  it.each<[string, () => void]>([
    ['he rides away to another world', () => useGameStore.setState({ destination: 'template-01' })],
    ['he sleeps until the morning', wakeAtDawn],
    ['he is knocked out', runKnockOutHooks],
    ['another game begins', runSessionResetHooks],
  ])('with nothing left of it when %s', (_, change) => {
    callFeast();
    untilAllEat();
    folk()[0].offers!.take();
    change();
    stepFeast(0.05);
    expect([feastNow(), folk(), talk(), feastSet()]).toEqual([null, [], null, []]);
  });

  it('but goes on while the player is in a house, and everybody is where they should be when he comes out', () => {
    callFeast();
    useGameStore.setState({ interior: 'h1' } as never);
    goesOn(52);
    useGameStore.setState({ interior: null } as never);
    expect([feastNow()?.part, folk().map((f) => f.held)]).toEqual(['eats', ['seated', 'seated', 'seated', 'seated', undefined]]);
  });

  it('and what the player builds in the middle of it takes the place of a table: whoever sat there stands', () => {
    callFeast();
    untilAllEat();
    const table = feastSet().find(({ of }) => of[0].what === 'longTable')!, mine = placeFor('v1');
    build(FIRE, piece('h9', 'hut', table.x, table.z));
    goesOn(0.4);
    expect([what().filter((w) => w === 'longTable').length, feastNow()!.places.filter((p) => p.seat).length]).toEqual([1, 4]);
    expect(folk().filter((f) => f.held === 'seated')).toHaveLength(2);
    expect(mine?.by === table ? placeFor('v1') : mine).not.toMatchObject({ by: table });
  });

  it('and nobody stands on in a house that he builds by the fire', () => {
    callFeast();
    untilAllEat();
    const minstrel = folk()[4], at = { x: Math.round(minstrel.x), z: Math.round(minstrel.z) };
    build(FIRE, piece('h9', 'hut', at.x, at.z));
    const [wide, deep] = sizeFor('hut', 0), isIn = ({ x, z }: { x: number; z: number }) => Math.abs(x - at.x) < wide / 2 && Math.abs(z - at.z) < deep / 2;
    expect(isIn(minstrel)).toBe(true);
    goesOn(12);
    expect(folk().filter(isIn)).toEqual([]);
    expect(feastNow()!.places.filter((p) => isIn(p.at))).toEqual([]);
    expect(folk().every((f) => f.doing.do === 'stand')).toBe(true);
  });
});

it('the good spirits of a feast are gone after three days, whatever becomes of the feast itself', () => {
  callFeast();
  const merry = () => offer() === null;
  runSessionResetHooks();
  expect(merry()).toBe(true);
  for (let i = 0; i < 2; i++) rollDay();
  useGameStore.setState({ inventory: { bread: 20 } });
  expect(merry()).toBe(true);
  rollDay();
  expect(merry()).toBe(false);
});
