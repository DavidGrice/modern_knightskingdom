// Everything solid in a world: that it is what is drawn there and where it is drawn, no more than that, and the very same list
// until something in it is different.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cartState, resetCarts } from './carts';
import { PLATE_UNITS } from './data/builds';
import { CEDRICS_CAMP, CEDRICS_TOWER, MADE, sizeOf } from './data/dressing';
import { CAMP_PARTS, HIDEOUTS } from './data/hideouts';
import { INTERIORS, pocketFor } from './data/interiors';
import { KEEP_PART_BY_ID } from './data/keep';
import { NPCS } from './data/npcs';
import { TERRAIN_REGIONS } from './data/terrainRegions';
import { CAMP_GUARD_RADIUS, MERCHANT_CAMP_WALLS, MERCHANT_SPOT } from './data/trade';
import {
  CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD, inCedricsCamp, FISHING_DOCK, HUT_PIECE, NPC_KING, SIGNPOST, SPRING_AT, STORM_WORLD, VILLAGE_HUTS, VILLAGE_HUT_HALF,
  VILLAGE_HUT_HEIGHT,
} from './data/world';
import { dungeonState, generateDungeonLayout, resetDungeon } from './dungeon';
import { useRoad } from './encounters/onTheRoad';
import type { Thing } from './encounters/types';
import { lookOf } from './data/fronts';
import { inFrontOf, yawTo } from './facing';
import { mountGround, unmountGround } from './ground';
import { hasLineOfSight, navBlocked, rebuildNav } from './navgrid';
import { collide } from './playerPhysics/collide';
import { firstMet, roomFor, topUnder, within, type Solid } from './solidGeometry';
import { siteSolids, solidsHere, solidsIn, standingSolids } from './solids';
import { useGameStore } from './store/gameStore';
import { campPoint, strongholdSite } from './strongholds';
import type { PlacedBuilding, ResourceNodeState } from './types';
import { plate } from '@/testing/ground';
import { wrapAngle } from '@/lib/math';
import { UNIT } from '@/lib/scale';

const game = () => useGameStore.getState();
const HOMES = solidsIn(null), WORLDS = ['template-01', 'template-02', CEDRIC_WORLD, STORM_WORLD];
const piece = (id: string, type: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x, z, rot: 0, built: 1, ...over });
const build = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings });
/** what there is at home that the homestead did not come with */
const added = (): readonly Solid[] => solidsIn(null).filter((s) => !HOMES.includes(s));
/** how many metres on the way from one spot to another somebody meets the first of `solids`, to the millimetre */
const metres = (solids: readonly Solid[], [ax, ay, az]: number[], [bx, by, bz]: number[]) => (
  +(firstMet(solids, ax, ay, az, bx - ax, by - ay, bz - az) * Math.hypot(bx - ax, by - ay, bz - az)).toFixed(3)
);

beforeEach(() => useGameStore.setState({
  buildings: [], gateOpen: {}, keep: null, sites: [], nodes: [], hideouts: [], completedQuests: [], defeatedCedric: false, interior: null, destination: null,
}));
afterEach(() => {
  resetCarts();
  resetDungeon();
  unmountGround();
});

describe('what is solid at home before anything is built', () => {
  it("is the village's huts, and the walls of the merchant's camp, each where its table has it", () => {
    const tables = [...VILLAGE_HUTS, ...MERCHANT_CAMP_WALLS].map(({ x, z, yaw }) => [x, 0, z, Math.atan2(Math.sin(yaw), Math.cos(yaw))].map((v) => expect.closeTo(v, 6)));
    expect(HOMES.slice(-tables.length).map(({ x, y, z, cos, sin }) => [x, y, z, Math.atan2(sin, cos)])).toEqual(tables);
    for (const world of WORLDS) expect(solidsIn(world).some((s) => HOMES.includes(s))).toBe(false);
  });

  it("has the villagers' huts with their doors to each other", () => {
    for (const [hut, other] of [VILLAGE_HUTS, [...VILLAGE_HUTS].reverse()]) {
      expect(Math.abs(wrapAngle(lookOf(HUT_PIECE, hut.yaw) - yawTo(hut, other)))).toBeLessThan(Math.PI / 4);
    }
  });

  it('is as large as it is drawn', () => {
    const [alric] = VILLAGE_HUTS;
    // (at the hut's middle, whichever way it is turned, and past its corner)
    const over = (x: number, z: number) => metres(HOMES, [x, 20, z], [x, 0, z]);
    expect(over(alric.x, alric.z)).toBeCloseTo(20 - VILLAGE_HUT_HEIGHT, 1);
    expect(over(alric.x + VILLAGE_HUT_HALF * 1.45, alric.z)).toBe(Infinity);
  });

  it('is what stands on the land as well: the signpost, the dock, the spring, and a cairn on every hill', () => {
    const under = (x: number, z: number) => 20 - metres(solidsIn(null), [x, 20, z], [x, 0, z]);
    expect(under(SIGNPOST.x, SIGNPOST.z)).toBeCloseTo(20 * PLATE_UNITS * UNIT, 3);
    expect(under((FISHING_DOCK.startX + FISHING_DOCK.endX) / 2, (FISHING_DOCK.startZ + FISHING_DOCK.endZ) / 2)).toBeCloseTo(2 * PLATE_UNITS * UNIT, 3);
    expect(under(SPRING_AT.x, SPRING_AT.z)).toBeGreaterThan(1);
    for (const hill of TERRAIN_REGIONS) expect(under(hill.x, hill.z)).toBeGreaterThan(1.5);
  });
});

describe('a piece that is placed', () => {
  it('is solid where its stone is drawn: a wall on the line it is built on, whichever way it is turned', () => {
    for (const type of ['stonewall', 'mc005', 'mc006', 'mc008']) {
      for (const rot of [0, 1, 2, 3] as const) {
        build(piece('w', type, 40, -30, { rot, y: 2 }));
        const [dx, dz] = rot % 2 ? [3, 0] : [0, 3], y = 2 + 1.2;
        // its shaft is 0.4 m thick (buttresses stand out of some of them on one side)
        const [one, other] = [1, -1].map((way) => metres(added(), [40 + dx * way, y, -30 + dz * way], [40, y, -30]));
        expect(Math.max(one, other), `${type} at ${rot}`).toBeCloseTo(2.8, 2);
        expect(Math.min(one, other), `${type} at ${rot}`).toBeGreaterThan(2.1);
        // and all of its length is there, and no more
        expect(metres(added(), [40 + dz * 3, y, -30 + dx * 3], [40, y, -30])).toBeCloseTo(5, 1);
      }
    }
  });

  it('goes by a turn and a size of its own, if it has them', () => {
    // (a brick of two studs by two, 0.7 m wide and 0.42 m high)
    build(piece('b', 'gen_26_l300300', 10, 10, { yaw: 0.7, scale: 2, y: 1 }));
    const [{ x, y, z, cos, sin }] = added();
    expect([x, y, z, Math.atan2(sin, cos)]).toEqual([10, 1, 10, expect.closeTo(0.7, 9)]);
    expect(topUnder(added(), 10, 10, 0, 9)).toBeCloseTo(1 + 2 * 0.42, 9);
    // along its own side it is met 0.7 m from its middle
    expect(metres(added(), [10 + 3 * cos, 1.4, 10 - 3 * sin], [10, 1.4, 10])).toBeCloseTo(3 - 0.7, 3);
    expect(within(added(), 12, 10, 0.1)).toEqual([]);
  });

  it("stands in nobody's way while it is being built, as the plate of a keep never does, nor a cart that somebody has along", () => {
    build(piece('site', 'barrel', 0, 0, { built: 0.9 }), piece('k', 'keep', 20, 0), piece('cart', 'warcart', 40, 0));
    expect(added()).toHaveLength(1);
    cartState.pushingId = 'cart';
    expect(added()).toEqual([]);
    cartState.pushingId = null;
    cartState.hitchedId = 'cart';
    expect(added()).toEqual([]);
    cartState.hitchedId = null;
    expect(added()).toHaveLength(1);
  });

  it('that opens is open for whoever goes through it: a gate for everybody, a door for the player alone', () => {
    build(piece('g', 'gate', 0, 0), piece('d', 'door', 20, 0));
    const through = (x: number, y: number) => metres(added(), [x, y, 5], [x, y, -5]);
    expect([through(0, 1.2), through(1.8, 1.2), through(20, 0.6)]).toEqual([Infinity, expect.closeTo(4.6, 2), Infinity]);
    expect(added().map((s) => !!s.narrow)).toEqual([false, true]); // (the walkers' grid leaves out what is narrow)
    game().toggleGate('g');
    game().toggleGate('d');
    expect(through(0, 1.2)).toBeLessThan(5);
    expect(added().map((s) => !!s.narrow)).toEqual([false, false]);
  });

  it('is in its own world', () => {
    build(piece('here', 'barrel', 0, 0), piece('there', 'barrel', 1300, 1000, { world: 'template-02' }));
    expect(added().map((s) => s.x)).toEqual([0]);
    expect(solidsIn('template-02').some((s) => s.x === 1300)).toBe(true);
  });
});

describe('a castle on its sockets', () => {
  const keep = (over = {}) => useGameStore.setState({ keep: { x: 0, z: 0, parts: { n: 'gatehouse', e: 'wall_crenel', nw: 'corner_block' }, built: { n: 1, e: 1, nw: 0.4 }, ...over } });

  it('has every piece that stands, and none that is still going up or was battered down', () => {
    keep();
    expect(siteSolids(null)).toHaveLength(2);
    expect(added()).toEqual(siteSolids(null));
    // the east run is turned a quarter: its stone is met from the east
    expect(metres(siteSolids(null), [12, 1.2, 0], [0, 1.2, 0])).toBeGreaterThan(3);
    keep({ built: { n: 1, e: 0, nw: 0.4 }, ruined: { e: true } });
    expect(metres(siteSolids(null), [12, 1.2, 0], [0, 1.2, 0])).toBe(Infinity);
  });

  it('is gone through at its gatehouse until that is shut', () => {
    keep();
    const through = () => metres(siteSolids(null), [0, 1.2, -12], [0, 1.2, 4]);
    expect(through()).toBe(Infinity);
    game().toggleSiteGate('keep', 'n');
    expect(through()).toBeLessThan(6);
  });

  it("of an outlaws' band is in their world, on their ground", () => {
    const [band] = HIDEOUTS, site = strongholdSite(band, 4);
    useGameStore.setState({ sites: [site] });
    expect(siteSolids(band.destination)).toHaveLength(Object.keys(site.parts).length);
    for (const s of siteSolids(band.destination)) expect(s.y).toBe(band.groundY);
    expect(siteSolids(null)).toEqual([]);
    expect(Object.values(site.parts).every((id) => KEEP_PART_BY_ID[id])).toBe(true);
  });
});

describe("Cedric's camp", () => {
  const found = (over = {}) => useGameStore.setState({ completedQuests: [CEDRIC_REVEAL_QUEST], ...over });

  it('is solid once there is one, on the ground there, however late that is laid', () => {
    const camp = () => solidsIn(CEDRIC_WORLD).filter((s) => Math.hypot(s.x - CEDRIC_CAMP.x, s.z - CEDRIC_CAMP.z) < 15);
    expect(camp()).toEqual([]);
    found();
    const many = camp().length;
    expect(many).toBeGreaterThan(CEDRICS_CAMP.length);
    expect(camp().every((s) => s.y === 0)).toBe(true);
    mountGround(CEDRIC_WORLD, plate(CEDRIC_CAMP.x, 7, CEDRIC_CAMP.z, 60));
    expect(camp().map((s) => s.y)).toEqual(Array(many).fill(expect.closeTo(7, 6)));
  });

  it('has his siege tower, which stops whoever walks up to it, and leaves him room', () => {
    found({ destination: CEDRIC_WORLD });
    const tower = inCedricsCamp(CEDRICS_TOWER.x, CEDRICS_TOWER.z);
    for (const [ax, az] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let x = tower.x + ax * 7, z = tower.z + az * 7;
      for (let i = 0; i < 80; i++) ({ nx: x, nz: z } = collide(game(), false, { x, y: 0, z }, x - ax * 0.1, z - az * 0.1));
      expect(Math.hypot(x - tower.x, z - tower.z), `from ${ax}, ${az}`).toBeGreaterThan(1.8);
    }
    expect(within(solidsIn(CEDRIC_WORLD), CEDRIC_CAMP.x, CEDRIC_CAMP.z, 0.5)).toEqual([]);
  });

  it('has bars before him when he is beaten', () => {
    found();
    const before = solidsIn(CEDRIC_WORLD).length;
    found({ defeatedCedric: true });
    expect(solidsIn(CEDRIC_WORLD).length).toBeGreaterThan(before);
    const [ahead, behind] = [inCedricsCamp(0.02, -3), inCedricsCamp(0.02, 2.4)];
    expect(metres(solidsIn(CEDRIC_WORLD), [ahead.x, 1.2, ahead.z], [behind.x, 1.2, behind.z])).toBeLessThan(5.2);
  });
});

describe('the Sealed Crypt', () => {
  it('has its walls on the edges of its rooms, whichever stone they are of', () => {
    const layout = generateDungeonLayout();
    for (const wallStyle of ['stonewall', 'mc006'] as const) {
      dungeonState.layout = { ...layout, wallStyle };
      expect(solidsIn('dungeon')).toHaveLength(layout.walls.length);
      for (const { x, z, rot } of layout.walls) {
        const [dx, dz] = rot ? [1.5, 0] : [0, 1.5];
        const [one, other] = [1, -1].map((way) => metres(solidsIn('dungeon'), [x + dx * way, 1.2, z + dz * way], [x, 1.2, z]));
        expect(Math.max(one, other), `${wallStyle} at ${x}, ${z}`).toBeCloseTo(1.3, 2);
        expect(Math.min(one, other), `${wallStyle} at ${x}, ${z}`).toBeGreaterThan(0.5);
      }
    }
    resetDungeon();
    expect(solidsIn('dungeon')).toEqual([]);
  });
});

describe('where the player is', () => {
  it('is, in a room, what stands about in it and nothing else', () => {
    const tower = piece('t1', 'tower', 30, 30);
    build(tower, piece('b', 'barrel', 0, 0));
    useGameStore.setState({ interior: 't1' });
    const here = solidsHere(game()), pocket = pocketFor('tower', 't1');
    expect(here).toHaveLength(INTERIORS.tower.furniture.length);
    for (const s of here) expect(Math.hypot(s.x - pocket.x, s.z - pocket.z)).toBeLessThan(4);
    expect(solidsHere(game())).toBe(here);
    useGameStore.setState({ interior: 'gone' });
    expect(solidsHere(game())).toEqual([]);
    useGameStore.setState({ interior: null });
    expect(solidsHere(game())).toBe(solidsIn(null));
  });
});

describe('the list', () => {
  it('is the very same one until something solid is any different', () => {
    build(piece('w', 'stonewall', 0, -20), piece('site', 'stonewall', 0, 20, { built: 0.2 }));
    useGameStore.setState({ keep: { x: 40, z: 0, parts: { e: 'wall_crenel' }, built: { e: 1 } } });
    const list = solidsIn(null);
    // a stroke of the hammer at what is still being built; a blow at a wall and at the keep's; a gate that is not there
    build(piece('w', 'stonewall', 0, -20), piece('site', 'stonewall', 0, 20, { built: 0.4 }));
    game().damageBuilding('w', 3);
    game().damageKeepPart('e', 3, 'was battered');
    useGameStore.setState({ gateOpen: { gone: true } });
    expect(solidsIn(null)).toBe(list);
    // it is finished; taken down
    build(piece('w', 'stonewall', 0, -20), piece('site', 'stonewall', 0, 20));
    const more = solidsIn(null);
    expect(more).toHaveLength(list.length + 1);
    build(piece('w', 'stonewall', 0, -20));
    expect(solidsIn(null)).toEqual(list);
  });

  it('is not a new one because something was built in another world', () => {
    build(piece('here', 'barrel', 0, 0));
    const list = solidsIn(null);
    build(...game().buildings, piece('there', 'barrel', 1300, 1000, { world: 'template-02' }));
    expect(solidsIn(null)).toBe(list);
  });
});

describe('the trees and the rocks', () => {
  const node = (id: string, x: number, z: number, over: Partial<ResourceNodeState> = {}): ResourceNodeState => (
    { id, kind: 'tree', x, z, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null, ...over }
  );
  const grow = (...nodes: ResourceNodeState[]) => useGameStore.setState({ nodes });

  it('are those that stand there now, as thick as they are large; and none of what grows about their feet', () => {
    grow(node('t', 1, 2, { scale: 2 }), node('r', 3, 4, { kind: 'rock' }), node('felled', 5, 6, { respawnAt: 9 }),
      node('away', 7, 8, { world: 'template-02' }), node('h', 9, 10, { kind: 'herb' }), node('f', 11, 12, { kind: 'fishing' }));
    expect(standingSolids(null)).toEqual([{ x: 1, z: 2, r: 1.1 }, { x: 3, z: 4, r: 1.1 }]);
    expect(standingSolids('template-02')).toEqual([{ x: 7, z: 8, r: 0.55 }]);
    expect(standingSolids('dungeon')).toEqual([]);
  });

  it('are the same list until one of them falls, comes back, or is another', () => {
    grow(node('t', 1, 2), node('h', 3, 4, { kind: 'herb' }));
    const all = standingSolids(null);
    // a blow at the tree, and the herb is picked
    grow(node('t', 1, 2, { hitsLeft: 2 }), node('h', 3, 4, { kind: 'herb', respawnAt: 5 }));
    expect(standingSolids(null)).toBe(all);
    grow(node('t', 1, 2, { respawnAt: 9 }));
    expect(standingSolids(null)).toEqual([]);
    grow(node('t', 1, 2));
    expect(standingSolids(null)).toEqual(all);
    grow(node('t', 1, 2, { scale: 1.5 }));
    expect(standingSolids(null)).not.toEqual(all);
  });

  it('and what a traveler has set down beside the road, for as long as it is there', () => {
    grow(node('t', 1, 2));
    const thing = { id: 'a', region: null, x: 10, z: 20, yaw: Math.PI / 2, of: [{ what: 'barrel', x: 0, z: 0 }, { what: 'bench', x: 2, z: 0 }] } satisfies Thing;
    const step = () => [solidsIn(null), standingSolids(null)] as const;
    const [walls, trees] = step();
    useRoad.setState({ things: [thing] });
    const [, barrel, ...bench] = step()[1];
    expect(step()[0]).toBe(walls); // (the walkers' grid is not made anew for it)
    expect([barrel.x, barrel.z]).toEqual([10, 20]);
    // the whole of it is turned: the bench beside the barrel is a row of rounds from its one end to its other
    const [, , long] = sizeOf('bench'), ends = bench.flatMap(({ x, r }) => [x - r, x + r]);
    expect(bench.length).toBeGreaterThan(1);
    expect(new Set(bench.map(({ z }) => z.toFixed(3)))).toEqual(new Set(['18.000']));
    expect([Math.min(...ends), Math.max(...ends)]).toEqual([expect.closeTo(10 - long / 2), expect.closeTo(10 + long / 2)]);
    expect(standingSolids('template-02')).toEqual([]);
    useRoad.setState({ things: [] });
    expect(standingSolids(null)).toEqual(trees);
  });
});

describe('whoever lives in a world', () => {
  it('stands in nothing solid, nor on it, and nor does whoever comes to talk to them', () => {
    useGameStore.setState({ completedQuests: [CEDRIC_REVEAL_QUEST] });
    for (const who of NPCS.filter(({ world }) => world)) {
      for (const { x, z } of [who, inFrontOf(who)]) {
        expect(roomFor(solidsIn(who.world!), standingSolids(who.world!), x, z, { r: 0.38, low: 0.01, high: 1.8 }), `${who.name} at ${x}, ${z}`).toBe(true);
      }
    }
  });
});

describe("the merchant's camp", () => {
  it('stops whoever finds their way at its walls, and leaves the yard and the way in free', () => {
    rebuildNav();
    for (const [x, z] of [[-76.8, 11.2], [-83.4, 18], [-70.2, 18]]) expect(navBlocked(x, z), `${x}, ${z}`).toBe(true);
    for (const { x, z } of [MERCHANT_SPOT, { x: -76.8, z: 24 }]) expect(navBlocked(x, z), `${x}, ${z}`).toBe(false);
  });

  it('is not seen through at the back, but out of its front, and along the wall under its walk', () => {
    expect(hasLineOfSight(-76.8, 1.2, 16, -76.8, 1.2, 6)).toBe(false);
    expect(hasLineOfSight(-76.8, 1.2, 16, -76.8, 1.2, 28)).toBe(true);
    expect(hasLineOfSight(-79, 1.2, 12.6, -74.6, 1.2, 12.6)).toBe(true);
  });

  it('has room for the rounds of its guard, clear of the stone', () => {
    // (half of his body to either side of his middle)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, x = MERCHANT_SPOT.x + Math.cos(a) * CAMP_GUARD_RADIUS, z = MERCHANT_SPOT.z + Math.sin(a) * CAMP_GUARD_RADIUS;
      for (const [dx, dz] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) expect(metres(HOMES, [x, 1.2, z], [x + dx, 1.2, z + dz])).toBe(Infinity);
    }
  });
});

describe('what the game makes itself', () => {
  it('is as large as it is made: a banner hangs over whoever goes under it, a tent is lower the farther one is from its ridge', () => {
    const [cx, , cz] = [NPC_KING.x, 0, NPC_KING.z], court = solidsIn('template-01');
    // the King's dais, with the throne on it; and between his banners' pegs one goes through, though not over them
    expect(topUnder(court, cx - 3, cz + 3.2, 0, 1)).toBeCloseTo(MADE.dais[1], 9);
    expect(topUnder(court, cx, cz + 3.5, 0, 3)).toBeGreaterThan(MADE.dais[1] + 0.1);
    expect(metres(court, [cx - 2.25, 1.6, cz + 6], [cx - 2.25, 1.6, cz + 3.8])).toBe(Infinity);
    const [band] = HIDEOUTS, tent = CAMP_PARTS.find(({ id }) => id === 'tent_n')!, { x, z } = campPoint(band, tent.at);
    useGameStore.setState({ hideouts: [{ destination: band.destination, strength: 1, scouted: true, burntUntil: 0, lastGrowthDay: 0 }] });
    const camp = solidsIn(band.destination), [width, height] = MADE.tent;
    const side = campPoint(band, [tent.at[0] + width * 0.4, tent.at[1]]);
    expect(topUnder(camp, x, z, 0, 99)).toBeCloseTo(band.groundY + height, 6);
    expect(topUnder(camp, side.x, side.z, 0, 99)).toBeCloseTo(band.groundY + height / 3, 6);
  });
});
