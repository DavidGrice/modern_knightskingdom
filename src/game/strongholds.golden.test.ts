import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { cartState } from './carts';
import { collide } from './playerPhysics/collide';
import { campGuardDirector } from './directors/campGuards';
import { keepSolids, drawnSolids } from './fixedSolids';
import { getNavGrid, rebuildNav } from './navgrid';
import { sitesIn } from './sites/sites';
import { CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD, VILLAGE_HUTS } from './data/world';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig, PlacedBuilding } from './types';

// G-15b · goldens, written and run on the unchanged base (wave 77.1's merge) before the camps and strongholds: what the
// player is stopped by at home and at a destination with nothing placed, Cedric's camp guards, the home keep as a site
// and its solids, the home grid round the keep, and a save's fields. None changed with the wave: each passes on the change
// as it did on the base. (The huts have since come to be as large as their model is beside a minifigure.)

const HERO: CharacterConfig = { name: 'Golden', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const r = (v: number) => Math.round(v * 1e6) / 1e6;
/** the player's step to (x, z) on foot, his feet at feetY, rounded to the micrometre */
const step = (x: number, z: number, feetY = 0) => {
  const { nx, nz } = collide(game(), false, { x, y: feetY, z }, x, z);
  return [r(nx), r(nz)];
};

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ notify: () => {}, nodes: [] } as never);
  game().addItems({ stone: 400, plank: 100, wood: 100, iron_bar: 10 });
  useGameStore.setState({ unlocks: [...game().unlocks, 'keep', 'mining'] });
});
afterEach(() => {
  cartState.pushingId = null;
  cartState.hitchedId = null;
  vi.restoreAllMocks();
});

/** the keep at (0, 0) with its ring whole: a turret, three bastions, the east and south runs crenellated, the west low,
 *  the north a gatehouse */
const ring = () => {
  expect(game().placeBuilding('keep', 0, 0, 0)).toBe(true);
  const stand = (s: string, p: string) => { game().raiseKeepPart(s, p); game().workKeepPart(s, 1); };
  for (const s of ['nw', 'ne', 'sw']) stand(s, 'corner_block');
  stand('se', 'corner_turret');
  stand('e', 'wall_crenel');
  stand('s', 'wall_crenel');
  stand('w', 'wall_low');
  stand('n', 'gatehouse');
};

const piece = (id: string, type: string, x: number, z: number, o: Partial<PlacedBuilding> = {}): PlacedBuilding =>
  ({ id, type, x, z, y: 0, rot: 0, built: 1, world: null, ...o });

describe('golden: the player at home (collide)', () => {
  it('a placed wall, a ghost, a gate open and shut, a cart taken up, the keep and the huts', () => {
    ring();
    useGameStore.setState({
      buildings: [
        ...game().buildings,
        piece('w1', 'stonewall', 30, 30),
        piece('w2', 'stonewall', 30, 40, { built: 0.5 }),
        piece('g1', 'gate', 40, 30),
        piece('g2', 'gate', 40, 40),
        piece('c1', 'warcart', 50, 30),
      ],
      gateOpen: { g2: false },
    });
    cartState.pushingId = null;
    const hut = VILLAGE_HUTS[0];
    expect({
      wall: step(30.2, 30.1),
      wallAbove: step(30.2, 30.1, 9),
      ghost: step(30.2, 40.1),
      gateOpen: step(40.1, 30.05),
      gateShut: step(40.1, 40.05),
      cart: step(50.1, 30.2),
      keepWall: step(0.5, 6.5),
      keepWalk: step(0.5, 6.5, 3.6),
      keepGate: step(0.5, -6.5),
      hut: step(hut.x + 0.3, hut.z + 0.2),
    }).toMatchInlineSnapshot(`
      {
        "cart": [
          50.1,
          31.8872,
        ],
        "gateOpen": [
          40.1,
          30.05,
        ],
        "gateShut": [
          40.1,
          40.53,
        ],
        "ghost": [
          30.2,
          40.1,
        ],
        "hut": [
          -40.31135,
          37.923121,
        ],
        "keepGate": [
          0.5,
          -6.5,
        ],
        "keepWalk": [
          0.5,
          6.5,
        ],
        "keepWall": [
          0.5,
          5.15,
        ],
        "wall": [
          30.2,
          31.85,
        ],
        "wallAbove": [
          30.2,
          30.1,
        ],
      }
    `);
    cartState.pushingId = 'c1';
    expect(step(50.1, 30.2)).toEqual([50.1, 30.2]);
  });
});

describe('golden: the player at a destination with nothing placed (collide)', () => {
  it('is not stopped anywhere — the bake unmounted, no walkable rects to clamp to', () => {
    ring();
    useGameStore.setState({ destination: 'template-03' });
    for (const [x, z] of [[1605, 1025], [1600.2, 1020.3], [0.5, 6.5], [30.2, 30.1]]) expect(step(x, z)).toEqual([x, z]);
  });
});

describe("golden: Cedric's camp guards", () => {
  const run = (patch: Record<string, unknown>, timer = 0) => {
    const calls: unknown[] = [];
    useGameStore.setState(patch as never);
    const t = { current: timer };
    campGuardDirector(game(), [], ((...a: unknown[]) => { calls.push(a); }) as never, t);
    return { calls, timer: t.current > 19 && t.current < 31 ? 'reset' : t.current };
  };
  it('Gilbert and a bandit at his camp, on its cooldown, while it is known, he is free and the player not his', () => {
    const at = { destination: CEDRIC_WORLD, completedQuests: [CEDRIC_REVEAL_QUEST] };
    expect(run(at).calls).toEqual([
      ['gilbert', CEDRIC_CAMP.x + 3, CEDRIC_CAMP.z + 2, false],
      ['bandit', CEDRIC_CAMP.x - 3, CEDRIC_CAMP.z - 2, false],
    ]);
    expect(run(at).timer).toBe('reset');
    expect(run(at, 5)).toEqual({ calls: [], timer: 4 });
    expect(run({ ...at, alliance: 'cedric' }).calls).toEqual([]);
    expect(run({ ...at, alliance: null, defeatedCedric: true }).calls).toEqual([]);
    expect(run({ ...at, defeatedCedric: false, completedQuests: [] }).calls).toEqual([]);
    expect(run({ destination: 'template-03', completedQuests: [CEDRIC_REVEAL_QUEST] }).calls).toEqual([]);
  });
});

describe('golden: the home keep as a site, and its solids', () => {
  it('sitesIn and keepSolids at home, and none of either at a destination', () => {
    ring();
    const site = sitesIn(game(), null);
    expect(site.map((s) => [s.id, s.world, s.layout, s.x, s.z, s.rot ?? 0])).toEqual([['keep', null, 'grandKeep', 0, 0, 0]]);
    expect(keepSolids(null).map((b) => [b.x, b.z, b.hx, b.hz, r(b.yaw), b.top, !!b.walk])).toMatchInlineSnapshot(`
      [
        [
          -6,
          -6,
          2,
          2,
          0,
          3.6,
          true,
        ],
        [
          6,
          -6,
          2,
          2,
          -1.570796,
          3.6,
          true,
        ],
        [
          6,
          6,
          2,
          2,
          3.141593,
          4.2,
          true,
        ],
        [
          -6,
          6,
          2,
          2,
          1.570796,
          3.6,
          true,
        ],
        [
          -2.8,
          -6.8,
          1.2,
          1.2,
          0,
          6.24,
          false,
        ],
        [
          2.8,
          -6.8,
          1.2,
          1.2,
          0,
          6.24,
          false,
        ],
        [
          6.8,
          0,
          4,
          1.2,
          -1.570796,
          3.6,
          true,
        ],
        [
          0,
          6.8,
          4,
          1.2,
          3.141593,
          3.6,
          true,
        ],
        [
          -6.8,
          0,
          4,
          1.2,
          1.570796,
          3.84,
          false,
        ],
      ]
    `);
    expect(sitesIn(game(), 'template-03')).toEqual([]);
    expect(keepSolids('template-03')).toEqual([]);
    expect(drawnSolids('template-03')).toEqual([]);
    expect(drawnSolids(null).length).toBe(VILLAGE_HUTS.length + 1 + keepSolids(null).length);
  });
});

describe('golden: the home grid round the keep', () => {
  it('its cells from (-12, -12) to (12, 12), a row a line', () => {
    ring();
    rebuildNav(game().buildings);
    const grid = getNavGrid(null);
    const rows: string[] = [];
    for (let z = -12; z <= 12; z++) {
      let row = '';
      for (let x = -12; x <= 12; x++) row += grid.isWalkable(x + 0.5, z + 0.5) ? '.' : '#';
      rows.push(row);
    }
    expect(rows).toMatchInlineSnapshot(`
      [
        ".........................",
        ".........................",
        ".........................",
        "...########..########....",
        "...########..########....",
        "...########..########....",
        "...########..########....",
        "...######......######....",
        "...######......######....",
        "...####..........####....",
        "...####..........####....",
        "...####..........####....",
        "...####..........####....",
        "...####..........####....",
        "...####..........####....",
        "...######......######....",
        "...######......######....",
        "...##################....",
        "...##################....",
        "...##################....",
        "...##################....",
        ".........................",
        ".........................",
        ".........................",
        ".........................",
      ]
    `);
  });
});

describe('golden: the save', () => {
  it('its fields, in their order', () => {
    expect(Object.keys(JSON.parse(JSON.stringify(game().toSave()))).join(' ')).toMatchInlineSnapshot(`"version character difficulty inventory xp unlocks completedQuests questProgress buildings timeOfDay dayCount sideQuest trackedQuest deeds bestiary challengeTiers plots gateOpen buildingHp reputation destination visitedWorlds discoveredPois loreSeen defeatedCedric cedricCaptures cedricCapturedAtDay alliance allegiance completedSideQuests landTier keep sites workshop builtSets falconTamed companionRecruited companion betrayedCedric betrayedLeo guild guildRanks skillTree attrSpent dyes durability marketState perks stats claimedWorlds settlements caravans cultivatedPlots waterworks customBlueprints lastTaxAt villagers armory treasureOpened dragonSeen dragonSieges dragonRouted blackDragonSieges blackDragonRouted cedricSieges cedricRouted plunder campaign jailPaint hideouts sizes stabled mounts savedAt"`);
  });
});
