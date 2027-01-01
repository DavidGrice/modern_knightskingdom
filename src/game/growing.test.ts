// How a settlement grows: what is built for each phase and where, what it takes, and that it has grown.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { isBed } from './beds';
import { BUILDABLE_BY_ID, crossing, footprintsMeet, sizeFor } from './data/buildables';
import { INTERIORS } from './data/interiors';
import { CASTLE_HILL, FORTIFIED, GONE, GOODS, grows, ON_THE_HILL, madeIn, PHASES, planFor, PLANS, phaseOf, STORED } from './data/phases';
import { RAVENS } from './data/ravens';
import { SETTLEMENT_FOUNDING, SETTLEMENT_NODES } from './data/settlements';
import { placesIn } from './data/worlds';
import { rollDay } from './dayRollover';
import { worldEnv } from './env';
import { standingIn } from './claims';
import { canGrow, clearedOf, gateSide, lotsFor, nextPhase, type Lot, type Site } from './growing';
import { ownToWorld } from '@/lib/math';
import { NavGrid } from './nav/grid';
import { useGameStore } from './store/gameStore';
import type { Settlement, Villager } from './types';
import { RIDDLES } from './wilds/field/riddles';

const RUINS = 'template-08', WORLDS = Object.keys(SETTLEMENT_FOUNDING);
const folk = (n: number, world = RUINS): Villager[] => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, name: `Wat ${i}`, job: 'farmer', world }));
/** a settlement on level ground, with all that stands there in the game */
const site = (world: string, more: Partial<Site> = {}): Site => {
  const at = placesIn(world), claim = { x: at.plot.x, z: at.plot.z, groundY: 2 } as Site['claim'];
  begin({ destination: world });
  expect(game().nodes.filter((n) => n.world === world), 'its trees and rocks').toHaveLength(SETTLEMENT_NODES[world]?.length ?? 0);
  return { world, claim, gate: gateSide(claim, at.arrival), pieces: [], standing: standingIn(world, game().nodes), heightAt: () => 2, holds: () => true, ...more };
};
/** ...in which a tree in the way of the walls is moved, once there are any */
const fortified = (world: string, tier: number, pieces: readonly Lot[]): Site => {
  const it = site(world, { pieces });
  if (tier < FORTIFIED) return it;
  useGameStore.setState({ nodes: clearedOf(game().nodes.filter((n) => n.world === world), it, tier) });
  return { ...it, standing: standingIn(world, game().nodes) };
};
/** all that a settlement has, phase by phase, the later ones in between the earlier */
const grown = (world: string, to: number, more: Partial<Site> = {}): Lot[] => {
  let lots: Lot[] = [];
  for (let tier = 0; tier <= to; tier++) {
    lots = lots.filter(({ type }) => !GONE[tier]?.includes(type));
    lots.push(...lotsFor(tier, { ...fortified(world, tier, lots), ...more }));
  }
  return lots;
};
const tally = (lots: readonly { type: string }[]) => lots.reduce<Record<string, number>>((all, { type }) => ({ ...all, [type]: (all[type] ?? 0) + 1 }), {});
const beds = (lots: readonly Lot[]) => lots.filter(isBed).length;

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin();
  Object.assign(worldEnv, { time: 0.5, dayCount: 9 });
  return () => { vi.restoreAllMocks(); Object.assign(worldEnv, { time: 0.5, dayCount: 0 }); };
});

describe('the phases', () => {
  it('each have a plan of pieces that there are, a use for everything that grows, and more of everything than the one before', () => {
    expect(PLANS).toHaveLength(PHASES.length);
    for (const { type } of PLANS.flat()) expect(BUILDABLE_BY_ID[type], type).toBeDefined();
    expect(Object.keys(GOODS).sort()).toEqual([...WORLDS].sort());
    for (const key of ['folk', 'guards', 'makes', 'holds', 'walls'] as const) {
      const all = PHASES.map((p) => p[key]);
      expect(all, key).toEqual([...all].sort((a, b) => a - b));
    }
  });

  it('are for the places that somebody founded, and for no other', () => {
    expect([grows(RUINS), grows('template-05'), phaseOf('template-05', 3)]).toEqual([true, false, PHASES[0]]);
  });

  it('ask for no more people than can live there before', () => {
    PHASES.slice(1).forEach((p, i) => expect(p.needs.folk, p.name).toBeLessThanOrEqual(PHASES[i].folk));
  });

  it('put a day of its own goods aside, and no more than its stores hold', () => {
    const s = { growthTier: 2, fetched: 3 };
    expect([madeIn(RUINS, s, 3), madeIn(RUINS, s, 5), madeIn(RUINS, s, 90), madeIn(RUINS, { growthTier: 2 }, 90)]).toEqual([0, 4, 2 * STORED, 0]);
  });
});

/** the lengths of a wall, and the ways through it */
const WALLS = ['palisade', 'mc003', 'mc004', 'mc005', 'mc006', 'mc008'], GATES = ['stake_gate', 'lion_gate'];
const VILLAGE = 3, houses = (lots: readonly Lot[]) => lots.filter(({ type }) => INTERIORS[type]?.door);

describe.each(WORLDS.flatMap((world) => [VILLAGE, PLANS.length - 1].map((tier) => ({ world, tier, name: PHASES[tier].name }))))('$name in $world', ({ world, tier }) => {
  const all = grown(world, tier), at = placesIn(world), { x, z } = at.plot;
  const gone = new Set(Object.entries(GONE).flatMap(([from, types]) => (Number(from) <= tier ? types : [])));

  it('has room for all but the lengths of the wall where a tree or a rock is', () => {
    const planned = tally(PLANS.slice(0, tier + 1).flatMap((_, i) => planFor(world, i)).filter(({ type }) => !gone.has(type))), has = tally(all), lengths = (of: Record<string, number>) => WALLS.reduce((n, type) => n + (of[type] ?? 0), 0);
    const others = (of: Record<string, number>) => Object.fromEntries(Object.entries(of).filter(([type]) => !WALLS.includes(type)).sort());
    expect(others(has)).toEqual(others(planned));
    expect(lengths(has)).toBeGreaterThanOrEqual(lengths(planned) - (tier < FORTIFIED ? (SETTLEMENT_NODES[world]?.length ?? 0) + 2 : 0));
  });

  it('stands clear of each other, of whoever is there and of the trees', () => {
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
      // (the towers beside the back gate take in the ends of its wall)
      if (WALLS.includes(a.type) && WALLS.includes(b.type) && tier > VILLAGE) return;
      // (and the towers of a castle lean on its keep, on top of its hill)
      if ([a, b].every(({ type }) => type === CASTLE_HILL || ON_THE_HILL.has(type))) return;
      expect(crossing(a, b) || !footprintsMeet(a, sizeFor(a.type, a.rot), b, sizeFor(b.type, b.rot)), `${a.type} at ${a.x}, ${a.z} and ${b.type}`).toBe(true);
    }));
    for (const s of fortified(world, tier, all).standing) {
      for (const a of all.filter(({ type }) => ![...WALLS, ...GATES, 'gate'].includes(type))) {
        const [w, d] = sizeFor(a.type, a.rot);
        expect(Math.hypot(Math.max(Math.abs(s.x - a.x) - w / 2, 0), Math.max(Math.abs(s.z - a.z) - d / 2, 0)), a.type).toBeGreaterThanOrEqual(s.r - 1e-6);
      }
    }
  });

  it('opens its gate to where a traveler comes from, and nothing stands in the way', () => {
    const door = all.find(({ type }) => GATES.includes(type))!;
    const out = { x: door.x - x, z: door.z - z }, way = { x: at.arrival.x - x, z: at.arrival.z - z };
    expect(out.x * way.x + out.z * way.z).toBeGreaterThan(0);
    for (let t = 0; t <= 0.95; t += 0.05) {
      const p = { x: x + out.x * t, z: z + out.z * t };
      for (const a of all) if (a !== door) expect(footprintsMeet(a, sizeFor(a.type, a.rot), p, [1, 1]), a.type).toBe(false);
    }
  });

  it('lets whoever lives there walk from the middle to every house, every field and out', () => {
    fortified(world, tier, all);
    useGameStore.setState({ buildings: all.map((l, i) => ({ id: `b${i}`, ...l, world, built: 1 })) });
    const grid = new NavGrid({ region: world, originX: x, originZ: z, halfExtent: 44, cellSize: 1, mode: 'fixed' });
    grid.rebuild();
    const from = { x: x + 2, z: z + 2 };
    for (const a of all.filter(({ type }) => type === 'farmplot')) expect(grid.reachable(from.x, from.z, a.x, a.z), 'a field').toBe(true);
    for (const a of houses(all)) {
      // (a step before its door)
      const { door } = INTERIORS[a.type], yaw = (a.rot * Math.PI) / 2, p = ownToWorld({ x: a.x, z: a.z, turn: yaw }, door!.x, door!.z + 0.9);
      expect(grid.reachable(from.x, from.z, p.x, p.z), `${a.type} at ${a.x - x}, ${a.z - z}`).toBe(true);
    }
    expect(grid.reachable(from.x, from.z, at.arrival.x, at.arrival.z), 'the way out').toBe(true);
    // (and by the back gate: with the front one shut there is still a way)
    useGameStore.setState({ gateOpen: { [`b${all.findIndex(({ type }) => GATES.includes(type))}`]: false } });
    grid.rebuild();
    if (tier > VILLAGE) expect(grid.reachable(from.x, from.z, at.arrival.x, at.arrival.z), 'the way out at the back').toBe(true);
  });
});

it.each(WORLDS)('has beds in %s for everybody whom each phase has room for', (world) => {
  PHASES.forEach((p, tier) => expect(beds(grown(world, tier)), p.name).toBeGreaterThanOrEqual(tier ? p.folk : SETTLEMENT_FOUNDING[world].residents.length));
});

describe('where it goes', () => {
  it('leaves out what the player has there already, and keeps clear of it', () => {
    const { claim } = site(RUINS), own = { type: 'well', x: claim.x - 9, z: claim.z + 2, rot: 0 as const };
    const lots = lotsFor(1, site(RUINS, { pieces: [own] }));
    expect(tally(lots)).toEqual({ hut: 4, stockpile: 1, farmplot: 6, paddock: 1 });
    for (const l of lots) expect(footprintsMeet(own, sizeFor('well', 0), l, sizeFor(l.type, l.rot))).toBe(false);
  });

  it('looks for level ground out before the wall, and does without where there is none', () => {
    const { claim } = site(RUINS), steep = (x: number, z: number) => 2 + Math.max(0, Math.hypot(x - claim.x, z - claim.z) - 14);
    expect(tally(lotsFor(1, site(RUINS, { heightAt: steep })))).toEqual({ hut: 4, well: 1, stockpile: 1 });
    const terrace = (x: number, z: number) => (Math.max(Math.abs(x - claim.x), Math.abs(z - claim.z)) > 14 ? 3 : 2);
    const plot = lotsFor(1, site(RUINS, { heightAt: terrace })).find(({ type }) => type === 'paddock')!;
    expect(plot.y).toBe(3);
  });

  it('is nowhere where nobody can get to', () => {
    for (const tier of PLANS.keys()) expect(lotsFor(tier, site(RUINS, { holds: () => false }))).toEqual([]);
  });
});

describe('growing', () => {
  const s: Settlement = { since: 0, lastCollectedAt: 0, raidedOn: 9, growthTier: 1, laid: 1 };
  const stands = (more: Partial<Settlement> = {}, st: object = {}) => useGameStore.setState({
    destination: RUINS, settlements: { [RUINS]: { ...s, ...more } }, villagers: folk(6), inventory: { plank: 50, stone: 25 }, buildings: [], chronicle: [], ravens: [], ...st,
  });
  const lots: Lot[] = [{ type: 'cottage', x: 0, z: 0, rot: 0, y: 2 }, { type: 'well', x: 8, z: 0, rot: 0, y: 2 }];
  const here = () => game().settlements[RUINS];

  it('begins with a farmstead, for a camp becomes one by an errand', () => {
    expect([nextPhase(RUINS, { growthTier: 0 }), nextPhase(RUINS, { growthTier: 1 })?.tier, nextPhase(RUINS, { growthTier: PHASES.length - 1 }), nextPhase('template-05', { growthTier: 2 })]).toEqual([null, 2, null, null]);
  });

  it('takes people, goods and a level, and no raiders', () => {
    stands();
    expect(canGrow(RUINS, game())).toBe(true);
    stands({}, { villagers: folk(5) });
    expect(canGrow(RUINS, game())).toBe(false);
    stands({}, { inventory: { plank: 39, stone: 20 } });
    expect(canGrow(RUINS, game())).toBe(false);
    stands({ siege: { day: 9, at: 0, house: 'leo', band: null } });
    expect(canGrow(RUINS, game())).toBe(false);
    stands({ growthTier: 2 }, { villagers: folk(8), inventory: { plank: 60, stone: 60 } });
    expect(canGrow(RUINS, game())).toBe(false);
  });

  it('asks for a drawing where one has to know how it is built', () => {
    const { drawing, folk: many, goods } = PHASES[FORTIFIED].needs, { places } = game();
    stands({ growthTier: FORTIFIED - 1 }, { villagers: folk(many), inventory: goods });
    expect([drawing, canGrow(RUINS, game())]).toEqual(['fort', false]);
    useGameStore.setState({ places: { ...places, riddles: RIDDLES.map(({ id }) => id) } });
    expect(canGrow(RUINS, game())).toBe(true);
  });

  it('is paid once, sets out its sites, and is done when all of them stand', () => {
    stands();
    game().growSettlement(RUINS);
    game().growSettlement(RUINS);
    expect([game().inventory, here().growing, here().growthTier]).toEqual([{ plank: 10, stone: 5 }, { to: 2, day: 9 }, 1]);
    game().setOutTown(RUINS, lots, 2);
    const [a, b] = game().buildings;
    expect([a, b].map(({ built, gift, world }) => ({ built, gift, world }))).toEqual(Array(2).fill({ built: 0, gift: true, world: RUINS }));
    game().constructBuilding(a.id, 1);
    expect(here().growthTier).toBe(1);
    game().constructBuilding(b.id, 1);
    expect(here()).toMatchObject({ growthTier: 2, laid: 2, fetched: 9 });
    expect([here().growing, game().chronicle.map(({ kind, count }) => [kind, count])]).toEqual([undefined, [['grown', 2]]]);
  });

  it('is finished overnight, wherever the player is, but not among raiders', () => {
    stands();
    game().growSettlement(RUINS);
    game().setOutTown(RUINS, lots, 2);
    useGameStore.setState({ destination: null });
    const siege = { day: 9, at: 0, house: 'leo' as const, band: null };
    useGameStore.setState({ settlements: { [RUINS]: { ...here(), siege } } });
    rollDay();
    expect(here().growthTier).toBe(1);
    const { siege: _, ...free } = here();
    useGameStore.setState({ settlements: { [RUINS]: free } });
    rollDay();
    expect([here().growthTier, game().buildings.every((b) => b.built === 1), game().ravens.at(-1)]).toEqual([2, true, expect.objectContaining({ kind: 'grown', name: 'a hamlet' })]);
    expect(RAVENS.grown.words(game().ravens.at(-1)!)).toMatch(/a hamlet now\.$/);
  });

  it('has a camp stand at once, and takes its tents away once there are houses', () => {
    stands({ growthTier: 0, laid: undefined });
    game().setOutTown(RUINS, [{ type: 'tent', x: 0, z: 0, rot: 0, y: 2 }], 0);
    expect([game().buildings[0].built, here().growing, game().chronicle]).toEqual([1, undefined, []]);
    // (one that the player has put up stays)
    useGameStore.setState({ buildings: [...game().buildings, { id: 'own', type: 'tent', x: 20, z: 0, rot: 0, y: 2, world: RUINS, built: 1 }] });
    game().setOutTown(RUINS, lots, 3);
    expect(tally(game().buildings)).toEqual({ tent: 1, cottage: 1, well: 1 });
    expect(game().buildings.some(({ id }) => id === 'own')).toBe(true);
  });

  it('has grown even where there was no room for anything', () => {
    stands();
    game().growSettlement(RUINS);
    game().setOutTown(RUINS, [], 2);
    expect(here()).toMatchObject({ growthTier: 2, laid: 2 });
  });

  it('has walls breached when it is lost, and mended once it is free again', () => {
    const walls = Array.from({ length: 10 }, (_, i) => ({ id: `w${i}`, type: i % 2 ? 'mc006' : 'mc005', x: 8 * i, z: 0, rot: 0 as const, y: 2, world: RUINS, built: 1, ...(i < 9 && { gift: true as const }) }));
    stands({ growthTier: 7, laid: 7 }, { buildings: walls });
    game().breakTown(RUINS);
    const broken = () => game().buildings.filter((b) => ['mc009', 'mc010'].includes(b.type));
    expect([broken().length, game().buildings.find(({ id }) => id === 'w9')?.type]).toEqual([4, 'mc006']); // (one of the player's own stands)
    useGameStore.setState({ settlements: { [RUINS]: { ...here(), lost: { day: 9, at: 0, house: 'leo', band: null } } } });
    rollDay();
    expect(broken()).toHaveLength(4);
    game().resolveSettlementRaid(RUINS, true, 1);
    expect(game().buildings.map(({ type }) => type)).toEqual(walls.map(({ type }) => type));
    expect(game().buildings.filter((b) => b.built !== 1)).toHaveLength(4);
    rollDay();
    expect([game().buildings.every((b) => b.built === 1), here().broken]).toEqual([true, undefined]);
  });

  it('holds a tournament every seventh day once it has a castle, and pays twice as much then', () => {
    stands({ growthTier: 8, laid: 8 }, { inventory: {} });
    worldEnv.dayCount = 13;
    useGameStore.setState({ destination: null });
    rollDay();
    expect([game().ravens.at(-1)?.kind, game().chronicle.at(-1)?.kind]).toEqual(['tourney', 'tourney']);
    game().collectSettlementYield(RUINS);
    const then = game().inventory.gold!;
    stands({ growthTier: 8, laid: 8 }, { inventory: {} });
    worldEnv.dayCount = 15;
    game().collectSettlementYield(RUINS);
    expect(then).toBe(2 * game().inventory.gold!);
  });

  it('brings its goods with its gold', () => {
    stands({ growthTier: 2, fetched: 6 }, { inventory: {} });
    game().collectSettlementYield(RUINS);
    expect([game().inventory[GOODS[RUINS]], here().fetched]).toEqual([6, 9]);
  });
});
